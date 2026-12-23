import 'dart:convert';

import 'package:flutter/material.dart';

import 'package:MeetHourSDKTest/services/session.dart';
import 'package:MeetHourSDKTest/theme/app_theme.dart';
import 'package:MeetHourSDKTest/widgets/common.dart';

/// Meeting details: what the meeting is, who is invited, its occurrences. Organizers archive or delete (and edit or
/// delete occurrences); invitees decline (meetings.cancelMeeting, which the API refuses for the organizer).
class MeetingDetailsPage extends StatefulWidget {
  const MeetingDetailsPage({super.key, required this.meetingId});

  final String meetingId;

  @override
  State<MeetingDetailsPage> createState() => _MeetingDetailsPageState();
}

class _MeetingDetailsPageState extends State<MeetingDetailsPage> {
  final _session = MeetHourSession.instance;
  Map<String, dynamic>? _response;
  String? _error;
  bool _loading = true;

  @override
  void initState() {
    super.initState();
    _load();
  }

  Map<String, dynamic> get _meeting =>
      _response?['meeting'] is Map ? Map<String, dynamic>.from(_response!['meeting']) : const {};

  Future<void> _load() async {
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      final params = {'meeting_id': widget.meetingId};
      final response = await _session.run('meetings.viewMeeting', params, (c) => c.meetings.viewMeeting(params));
      if (mounted) setState(() => _response = response);
    } catch (e) {
      if (mounted) setState(() => _error = MeetHourSession.describeError(e));
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  Future<void> _act(String method, Map<String, dynamic> params, String done,
      Future<Map<String, dynamic>> Function() call) async {
    try {
      await call();
      if (mounted) showMessage(context, done);
      await _load();
    } catch (e) {
      if (mounted) showMessage(context, MeetHourSession.describeError(e));
    }
  }

  Future<void> _decline({int? occurrenceId}) async {
    final ok = await confirmAction(context,
        title: occurrenceId == null ? 'Decline this meeting?' : 'Decline this occurrence?',
        message: occurrenceId == null
            ? 'Tells the organizer you won\'t attend ${widget.meetingId}.'
            : 'Tells the organizer you won\'t attend this occurrence.',
        confirmLabel: 'Decline');
    if (!ok) return;
    final params = <String, dynamic>{'meeting_id': widget.meetingId, if (occurrenceId != null) 'occurrence_id': occurrenceId};
    await _act('meetings.cancelMeeting', params, 'Declined.',
        () => _session.run('meetings.cancelMeeting', params, (c) => c.meetings.cancelMeeting(params)));
  }

  Future<void> _deleteOccurrence(int occurrenceId) async {
    final ok = await confirmAction(context,
        title: 'Delete this occurrence?',
        message: 'Removes this occurrence from the series. The other occurrences stay.',
        confirmLabel: 'Delete');
    if (!ok) return;
    final params = <String, dynamic>{'meeting_id': widget.meetingId, 'occurrence_id': occurrenceId};
    await _act('meetings.deleteOccurrence', params, 'Occurrence deleted.',
        () => _session.run('meetings.deleteOccurrence', params, (c) => c.meetings.deleteOccurrence(params)));
  }

  Future<void> _editOccurrence(Map<String, dynamic> occurrence) async {
    final current = DateTime.tryParse(textOf(occurrence['meeting_at'], '')) ?? DateTime.now();
    final date = await showDatePicker(
      context: context,
      initialDate: current.isBefore(DateTime.now()) ? DateTime.now() : current,
      firstDate: DateTime.now(),
      lastDate: DateTime.now().add(const Duration(days: 730)),
      helpText: 'New date for this occurrence',
    );
    if (date == null || !mounted) return;
    final time = await showTimePicker(context: context, initialTime: TimeOfDay.fromDateTime(current));
    if (time == null) return;
    final hour12 = time.hourOfPeriod == 0 ? 12 : time.hourOfPeriod;
    final params = <String, dynamic>{
      'meeting_id': widget.meetingId,
      'occurrence_id': intOf(occurrence['occurrence_id']),
      'meeting_date': '${_two(date.day)}-${_two(date.month)}-${date.year}',
      'meeting_time': '${_two(hour12)}:${_two(time.minute)}',
      'meeting_meridiem': time.period == DayPeriod.am ? 'AM' : 'PM',
      'timezone': textOf(_meeting['timezone'], 'UTC'),
    };
    await _act('meetings.updateOccurrence', params, 'Occurrence moved.',
        () => _session.run('meetings.updateOccurrence', params, (c) => c.meetings.updateOccurrence(params)));
  }

  static String _two(int n) => n.toString().padLeft(2, '0');

  /// Reads a meeting setting (1/0). A missing key means on, as in the meeting JWT.
  static String _onOff(dynamic settings, String key) {
    var map = settings;
    if (map is String && map.startsWith('{')) {
      try {
        map = jsonDecode(map);
      } catch (_) {}
    }
    final value = map is Map ? map[key] : null;
    return value == null || '$value' == '1' || value == true ? 'On' : 'Off';
  }

  Future<void> _archive() async {
    final ok = await confirmAction(context,
        title: 'Archive this meeting?', message: 'It moves to the Archived tab.', confirmLabel: 'Archive', destructive: false);
    if (!ok) return;
    final params = {'id': _meeting['id'], 'meeting_id': widget.meetingId};
    try {
      await _session.run('meetings.archiveMeeting', params, (c) => c.meetings.archiveMeeting(params));
      if (mounted) Navigator.of(context).pop();
    } catch (e) {
      if (mounted) showMessage(context, MeetHourSession.describeError(e));
    }
  }

  Future<void> _delete() async {
    final ok = await confirmAction(context,
        title: 'Delete meeting?',
        message: 'Deletes ${widget.meetingId} and all its occurrences. This cannot be undone.',
        confirmLabel: 'Delete');
    if (!ok) return;
    try {
      final params = {'meeting_id': widget.meetingId};
      await _session.run('meetings.deleteMeeting', params, (c) => c.meetings.deleteMeeting(params));
      if (mounted) Navigator.of(context).pop(true);
    } catch (e) {
      if (mounted) showMessage(context, MeetHourSession.describeError(e));
    }
  }

  void _join() {
    Navigator.of(context).pop();
    _session.requestJoin(JoinRequest(widget.meetingId, pcode: textOf(_meeting['pcode'], '')));
  }

  @override
  Widget build(BuildContext context) {
    final meeting = _meeting;
    final occurrences = listFrom(_response, const ['occurrences']);
    final attendees = listFrom(_response, const ['meeting_attendees']);
    final recurring = intOf(meeting['is_recurring']) == 1;
    final organizer = isOrganizer(meeting);
    return Scaffold(
        appBar: AppBar(title: Text(widget.meetingId)),
        body: AppPage(
          icon: Icons.event_outlined,
          title: textOf(meeting['topic'], 'Meeting details'),
          subtitle: 'Meeting details, invitees and occurrences.',
          sdkMethods: const [
            'meetings.viewMeeting',
            'meetings.archiveMeeting',
            'meetings.deleteMeeting',
            'meetings.cancelMeeting',
            'meetings.updateOccurrence',
            'meetings.deleteOccurrence',
          ],
          onRefresh: _load,
          children: [
            if (_loading && _response == null) const LoadingBlock(),
            if (_error != null) AppAlert(_error!),
            if (_response != null) ...[
              AppCard(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    Row(children: [
                      const Expanded(child: AppCardTitle('Details')),
                      if (recurring) StatusBadge('Recurring · ${textOf(meeting['recurrence_type'], '')}'),
                    ]),
                    const SizedBox(height: 8),
                    KeyValueList([
                      ('Meeting ID', textOf(meeting['meeting_id'])),
                      ('Passcode', textOf(meeting['passcode'])),
                      ('Starts', formatWhen(meeting['start_time'])),
                      ('Time zone', textOf(meeting['timezone'])),
                      ('Duration', formatDuration(meeting['duration'])),
                      ('Agenda', textOf(meeting['agenda'])),
                      ('Organizer', textOf((_response!['organizer'] as Map?)?['email'])),
                      for (final (label, key) in const [
                        ('Whiteboard', 'WHITE_BOARD'),
                        ('LivePad', 'LIVEPAD'),
                        ('Presentation mode', 'PRESENTATION_MODE'),
                        ('Share audio', 'SHARE_AUDIO'),
                        ('Share video', 'SHARE_VIDEO'),
                      ])
                        (label, _onOff(meeting['settings'], key)),
                    ]),
                    const SizedBox(height: 12),
                    ElevatedButton(onPressed: _join, child: const Text('Join')),
                    const SizedBox(height: 8),
                    if (organizer)
                      Row(children: [
                        Expanded(
                          child: OutlinedButton(onPressed: _archive, child: const Text('Archive')),
                        ),
                        const SizedBox(width: 8),
                        Expanded(
                          child: OutlinedButton(
                            onPressed: _delete,
                            style: OutlinedButton.styleFrom(foregroundColor: AppColors.danger),
                            child: const Text('Delete'),
                          ),
                        ),
                      ])
                    else
                      OutlinedButton(onPressed: () => _decline(), child: const Text('Decline')),
                  ],
                ),
              ),
              AppCard(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    const AppCardTitle('Invitees'),
                    const SizedBox(height: 8),
                    if (attendees.isEmpty)
                      const Text('No invitees.', style: TextStyle(color: AppColors.muted))
                    else
                      for (final a in attendees)
                        ListTile(
                          contentPadding: EdgeInsets.zero,
                          title: Text('${textOf(a['first_name'], '')} ${textOf(a['last_name'], '')}'.trim()),
                          subtitle: Text(textOf(a['email'])),
                          trailing: intOf(a['is_host']) == 1 ? const StatusBadge('Moderator') : null,
                        ),
                  ],
                ),
              ),
              if (recurring || occurrences.length > 1)
                AppCard(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.stretch,
                    children: [
                      const AppCardTitle('Occurrences'),
                      const SizedBox(height: 8),
                      if (occurrences.isEmpty)
                        const Text('No occurrences left.', style: TextStyle(color: AppColors.muted)),
                      for (final o in occurrences)
                        ListTile(
                          contentPadding: EdgeInsets.zero,
                          title: Text(formatWhen(o['meeting_at'])),
                          subtitle: Text('Occurrence ${textOf(o['occurrence'])}'),
                          trailing: PopupMenuButton<String>(
                            tooltip: 'Occurrence actions',
                            onSelected: (value) {
                              final id = intOf(o['occurrence_id']);
                              if (id == null) return;
                              if (value == 'edit') _editOccurrence(o);
                              if (value == 'decline') _decline(occurrenceId: id);
                              if (value == 'delete') _deleteOccurrence(id);
                            },
                            itemBuilder: (_) => organizer
                                ? const [
                                    PopupMenuItem(value: 'edit', child: Text('Edit this occurrence')),
                                    PopupMenuItem(
                                        value: 'delete',
                                        child: Text('Delete this occurrence', style: TextStyle(color: AppColors.danger))),
                                  ]
                                : const [PopupMenuItem(value: 'decline', child: Text('Decline this occurrence'))],
                          ),
                        ),
                    ],
                  ),
                ),
            ],
          ],
        ),
    );
  }
}
