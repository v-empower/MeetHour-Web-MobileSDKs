import 'package:flutter/material.dart';

import 'package:MeetHourSDKTest/pages/meeting_details.dart';
import 'package:MeetHourSDKTest/services/session.dart';
import 'package:MeetHourSDKTest/theme/app_theme.dart';
import 'package:MeetHourSDKTest/widgets/common.dart';

/// Meetings: upcoming, past, missed and archived lists, with paging.
class MeetingsPage extends StatefulWidget {
  const MeetingsPage({super.key, this.onSchedule});

  final VoidCallback? onSchedule;

  @override
  State<MeetingsPage> createState() => _MeetingsPageState();
}

enum MeetingList {
  upcoming('Upcoming', 'meetings.upcomingMeetings'),
  completed('Past', 'meetings.completedMeetings'),
  missed('Missed', 'meetings.missedMeetings'),
  archived('Archived', 'meetings.archivedMeetings');

  const MeetingList(this.label, this.method);

  final String label;
  final String method;
}

class _MeetingsPageState extends State<MeetingsPage> {
  static const _pageSize = 10;
  final _session = MeetHourSession.instance;
  MeetingList _list = MeetingList.upcoming;
  final List<Map<String, dynamic>> _meetings = [];
  int _page = 1;
  int _totalPages = 1;
  bool _loading = false;
  String? _error;
  bool _wasConnected = false;

  @override
  void initState() {
    super.initState();
    _session.addListener(_onSession);
    _onSession();
  }

  @override
  void dispose() {
    _session.removeListener(_onSession);
    super.dispose();
  }

  void _onSession() {
    if (_session.isConnected && !_wasConnected) _load(reset: true);
    _wasConnected = _session.isConnected;
    if (mounted) setState(() {});
  }

  Future<void> _load({bool reset = false}) async {
    if (!_session.isConnected) return;
    if (reset) {
      _page = 1;
      _meetings.clear();
    }
    setState(() {
      _loading = true;
      _error = null;
    });
    final params = <String, dynamic>{'limit': _pageSize, 'page': _page};
    try {
      final response = await _session.run(_list.method, params, (c) {
        switch (_list) {
          case MeetingList.upcoming:
            return c.meetings.upcomingMeetings(params);
          case MeetingList.completed:
            return c.meetings.completedMeetings(params);
          case MeetingList.missed:
            return c.meetings.missedMeetings(params);
          case MeetingList.archived:
            return c.meetings.archivedMeetings(params);
        }
      });
      if (!mounted) return;
      setState(() {
        _meetings.addAll(listFrom(response, const ['meetings', 'archived_meetings']));
        _totalPages = intOf(response['total_pages']) ?? 1;
      });
    } catch (e) {
      if (mounted) setState(() => _error = MeetHourSession.describeError(e));
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  Future<void> _openDetails(Map<String, dynamic> meeting) async {
    await Navigator.of(context).push<void>(
      MaterialPageRoute(builder: (_) => MeetingDetailsPage(meetingId: textOf(meeting['meeting_id'], ''))),
    );
    if (mounted) _load(reset: true);
  }

  Future<void> _delete(Map<String, dynamic> meeting) async {
    final meetingId = textOf(meeting['meeting_id'], '');
    final ok = await confirmAction(context,
        title: 'Delete meeting?',
        message: 'Deletes "${textOf(meeting['topic'])}" ($meetingId) and its occurrences. This cannot be undone.',
        confirmLabel: 'Delete');
    if (!ok) return;
    try {
      final params = {'meeting_id': meetingId};
      await _session.run('meetings.deleteMeeting', params, (c) => c.meetings.deleteMeeting(params));
      if (mounted) showMessage(context, 'Meeting deleted.');
      _load(reset: true);
    } catch (e) {
      if (mounted) showMessage(context, MeetHourSession.describeError(e));
    }
  }

  /// Invitees decline a meeting they were invited to (meetings.cancelMeeting). Organizers can't: they archive or
  /// delete instead.
  Future<void> _decline(Map<String, dynamic> meeting) async {
    final ok = await confirmAction(context,
        title: 'Decline this meeting?',
        message: 'Tells the organizer you won\'t attend "${textOf(meeting['topic'])}".',
        confirmLabel: 'Decline');
    if (!ok) return;
    final params = {'meeting_id': meeting['meeting_id']};
    try {
      await _session.run('meetings.cancelMeeting', params, (c) => c.meetings.cancelMeeting(params));
      if (mounted) showMessage(context, 'Meeting declined.');
      _load(reset: true);
    } catch (e) {
      if (mounted) showMessage(context, MeetHourSession.describeError(e));
    }
  }

  Future<void> _archive(Map<String, dynamic> meeting) async {
    final ok = await confirmAction(context,
        title: 'Archive this meeting?',
        message: 'It moves to the Archived tab.',
        confirmLabel: 'Archive',
        destructive: false);
    if (!ok) return;
    final params = {'id': meeting['id'], 'meeting_id': meeting['meeting_id']};
    try {
      await _session.run('meetings.archiveMeeting', params, (c) => c.meetings.archiveMeeting(params));
      if (mounted) showMessage(context, 'Meeting archived.');
      _load(reset: true);
    } catch (e) {
      if (mounted) showMessage(context, MeetHourSession.describeError(e));
    }
  }

  @override
  Widget build(BuildContext context) => AppPage(
        title: 'Meetings',
        subtitle: 'Upcoming, past, missed and archived meetings.',
        sdkMethods: const [
          'meetings.upcomingMeetings',
          'meetings.completedMeetings',
          'meetings.missedMeetings',
          'meetings.archivedMeetings',
          'meetings.archiveMeeting',
          'meetings.deleteMeeting',
          'meetings.cancelMeeting',
        ],
        onRefresh: _session.isConnected ? () => _load(reset: true) : null,
        actions: [
          if (widget.onSchedule != null)
            IconButton(
              tooltip: 'Schedule a meeting',
              onPressed: widget.onSchedule,
              icon: const Icon(Icons.add, color: AppColors.primary),
            ),
        ],
        children: [
          if (!_session.isConnected)
            const ConnectFirstCard()
          else ...[
            AppTabs(
              labels: [for (final l in MeetingList.values) l.label],
              selected: _list.index,
              onChanged: (i) {
                _list = MeetingList.values[i];
                _load(reset: true);
              },
            ),
            if (_error != null) AppAlert(_error!),
            AppCard(
              padding: 0,
              child: Column(
                children: [
                  if (_meetings.isEmpty && _loading) const LoadingBlock(),
                  if (_meetings.isEmpty && !_loading && _error == null)
                    EmptyState('No ${_list.label.toLowerCase()} meetings.', icon: Icons.event_busy_outlined),
                  for (final meeting in _meetings) ...[
                    _MeetingTile(
                      meeting: meeting,
                      onTap: () => _openDetails(meeting),
                      onJoin: () => _session.requestJoin(JoinRequest(textOf(meeting['meeting_id'], ''))),
                      // Organizers archive or delete; invitees decline.
                      onArchive: !isOrganizer(meeting) || _list == MeetingList.archived ? null : () => _archive(meeting),
                      onDelete: isOrganizer(meeting) ? () => _delete(meeting) : null,
                      onDecline: isOrganizer(meeting) ? null : () => _decline(meeting),
                    ),
                    const Divider(height: 1),
                  ],
                  if (_page < _totalPages)
                    Padding(
                      padding: const EdgeInsets.all(12),
                      child: OutlinedButton(
                        onPressed: _loading
                            ? null
                            : () {
                                _page++;
                                _load();
                              },
                        child: Text(_loading ? 'Loading…' : 'Load more (page ${_page + 1} of $_totalPages)'),
                      ),
                    ),
                ],
              ),
            ),
          ],
        ],
      );
}

class _MeetingTile extends StatelessWidget {
  const _MeetingTile({
    required this.meeting,
    required this.onTap,
    required this.onJoin,
    this.onDelete,
    this.onArchive,
    this.onDecline,
  });

  final Map<String, dynamic> meeting;
  final VoidCallback onTap;
  final VoidCallback onJoin;
  final VoidCallback? onDelete;
  final VoidCallback? onArchive;
  final VoidCallback? onDecline;

  @override
  Widget build(BuildContext context) {
    final recurring = intOf(meeting['is_recurring']) == 1;
    final when = textOf(meeting['meeting_at'] ?? meeting['start_time']);
    return ListTile(
      onTap: onTap,
      contentPadding: const EdgeInsets.symmetric(horizontal: 16, vertical: 4),
      title: Text(textOf(meeting['topic'], 'Untitled meeting'),
          style: const TextStyle(fontWeight: FontWeight.w600, color: AppColors.text)),
      subtitle: Padding(
        padding: const EdgeInsets.only(top: 4),
        child: Wrap(
          spacing: 8,
          runSpacing: 4,
          crossAxisAlignment: WrapCrossAlignment.center,
          children: [
            Text('$when · ${textOf(meeting['timezone'], '')}', style: const TextStyle(color: AppColors.muted)),
            Text('${textOf(meeting['duration'], '')} h', style: const TextStyle(color: AppColors.muted)),
            if (recurring) const StatusBadge('Recurring'),
          ],
        ),
      ),
      trailing: PopupMenuButton<String>(
        tooltip: 'Meeting actions',
        onSelected: (value) {
          switch (value) {
            case 'view':
              onTap();
            case 'join':
              onJoin();
            case 'archive':
              onArchive?.call();
            case 'delete':
              onDelete?.call();
            case 'decline':
              onDecline?.call();
          }
        },
        itemBuilder: (_) => [
          const PopupMenuItem(value: 'view', child: Text('View')),
          const PopupMenuItem(value: 'join', child: Text('Join')),
          if (onArchive != null) const PopupMenuItem(value: 'archive', child: Text('Archive')),
          if (onDecline != null) const PopupMenuItem(value: 'decline', child: Text('Decline')),
          if (onDelete != null)
            const PopupMenuItem(value: 'delete', child: Text('Delete', style: TextStyle(color: AppColors.danger))),
        ],
      ),
    );
  }
}
