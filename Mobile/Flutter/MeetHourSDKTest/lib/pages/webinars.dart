import 'package:flutter/material.dart';

import 'package:MeetHourSDKTest/pages/webinar_details.dart';
import 'package:MeetHourSDKTest/services/session.dart';
import 'package:MeetHourSDKTest/theme/app_theme.dart';
import 'package:MeetHourSDKTest/widgets/common.dart';

/// Webinar roles a join token can carry.

/// Webinars: list, schedule, role links, join with a role token, registrants. Needs the Webinar plan.
class WebinarsPage extends StatefulWidget {
  const WebinarsPage({super.key});

  @override
  State<WebinarsPage> createState() => _WebinarsPageState();
}

class _WebinarsPageState extends State<WebinarsPage> {
  final _session = MeetHourSession.instance;
  List<Map<String, dynamic>> _webinars = [];
  bool _loading = false;
  String? _error;
  bool _planMissing = false;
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
    if (_session.isConnected && !_wasConnected) _load();
    _wasConnected = _session.isConnected;
    if (mounted) setState(() {});
  }

  Future<void> _load() async {
    setState(() {
      _loading = true;
      _error = null;
      _planMissing = false;
    });
    try {
      final response = await _session.run('webinars.listWebinars', const {}, (c) => c.webinars.listWebinars());
      if (mounted) setState(() => _webinars = listFrom(response, const ['schedules', 'webinars', 'meetings', 'items']));
    } catch (e) {
      if (mounted) {
        setState(() {
          _planMissing = MeetHourSession.isPlanError(e);
          _error = MeetHourSession.describeError(e);
        });
      }
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  Future<void> _schedule() async {
    final created = await showDialog<bool>(context: context, builder: (_) => const _ScheduleWebinarDialog());
    if (created == true) _load();
  }

  Future<void> _open(Map<String, dynamic> webinar) async {
    await Navigator.of(context).push<void>(MaterialPageRoute(
      builder: (_) => WebinarDetailsPage(room: roomOf(webinar), title: textOf(webinar['topic'] ?? webinar['title'], '')),
    ));
    if (mounted) _load();
  }

  @override
  Widget build(BuildContext context) => AppPage(
        icon: Icons.podcasts_outlined,
        title: 'Webinars',
        subtitle: 'Webinars with registration, panelists and an audience.',
        sdkMethods: const ['webinars.listWebinars', 'webinars.scheduleWebinar'],
        onRefresh: _session.isConnected ? _load : null,
        actions: [
          if (_session.isConnected && !_planMissing)
            IconButton(
              tooltip: 'Schedule a webinar',
              onPressed: _schedule,
              icon: const Icon(Icons.add, color: AppColors.primary),
            ),
        ],
        children: [
          if (!_session.isConnected)
            const ConnectFirstCard()
          else ...[
            if (_planMissing)
              AppAlert(
                '${_error ?? 'Webinars need the Webinar plan.'} Upgrade to the Webinar plan in the Meet Hour dashboard '
                '(Subscription) to use webinars.',
                kind: AlertKind.warning,
              )
            else if (_error != null)
              AppAlert(_error!),
            if (!_planMissing)
              AppCard(
                padding: 0,
                child: Column(
                  children: [
                    if (_loading && _webinars.isEmpty) const LoadingBlock(),
                    if (!_loading && _webinars.isEmpty && _error == null)
                      const EmptyState('No webinars yet. Tap + to schedule one.', icon: Icons.podcasts_outlined),
                    for (final w in _webinars) ...[
                      ListTile(
                        leading: const Icon(Icons.podcasts_outlined, color: AppColors.primary),
                        title: Text(textOf(w['topic'] ?? w['title'], roomOf(w))),
                        subtitle: Text('${roomOf(w)} · ${_when(w['startAt'] ?? w['start_time'])}',
                            style: const TextStyle(color: AppColors.muted)),
                        trailing: const Icon(Icons.chevron_right),
                        onTap: () => _open(w),
                      ),
                      const Divider(height: 1),
                    ],
                  ],
                ),
              ),
          ],
        ],
      );
}

String roomOf(Map<String, dynamic> webinar) =>
    textOf(webinar['room'] ?? webinar['meeting_id'] ?? (webinar['schedule'] as Map?)?['room'], '');

String _when(dynamic value) {
  final ms = intOf(value);
  if (ms != null && ms > 100000000000) {
    return DateTime.fromMillisecondsSinceEpoch(ms).toLocal().toString().substring(0, 16);
  }
  return textOf(value);
}

class _ScheduleWebinarDialog extends StatefulWidget {
  const _ScheduleWebinarDialog();

  @override
  State<_ScheduleWebinarDialog> createState() => _ScheduleWebinarDialogState();
}

class _ScheduleWebinarDialogState extends State<_ScheduleWebinarDialog> {
  final _title = TextEditingController();
  final _timezone = TextEditingController(text: 'UTC');
  DateTime _start = DateTime.now().add(const Duration(hours: 1));
  int _minutes = 60;
  bool _visitors = true;
  String _registration = 'none';
  final _externalUrl = TextEditingController();
  final _capacity = TextEditingController();
  bool _notify = false;
  bool _saving = false;
  String? _error;

  static String _fmt(DateTime d) =>
      '${d.year}-${d.month.toString().padLeft(2, '0')}-${d.day.toString().padLeft(2, '0')} '
      '${d.hour.toString().padLeft(2, '0')}:${d.minute.toString().padLeft(2, '0')}';

  Future<void> _pickStart() async {
    final date = await showDatePicker(
      context: context,
      initialDate: _start,
      firstDate: DateTime.now(),
      lastDate: DateTime.now().add(const Duration(days: 730)),
    );
    if (date == null || !mounted) return;
    final time = await showTimePicker(context: context, initialTime: TimeOfDay.fromDateTime(_start));
    if (time == null) return;
    setState(() => _start = DateTime(date.year, date.month, date.day, time.hour, time.minute));
  }

  Future<void> _save() async {
    if (_title.text.trim().isEmpty) {
      setState(() => _error = 'Enter a title.');
      return;
    }
    setState(() {
      _saving = true;
      _error = null;
    });
    final params = <String, dynamic>{
      'topic': _title.text.trim(),
      'startAt': _fmt(_start),
      'endAt': _fmt(_start.add(Duration(minutes: _minutes))),
      'timezone': _timezone.text.trim(),
      'setup': {'visitors': _visitors},
      'people': [
        {'name': 'Audience link', 'role': 'visitor'},
      ],
      'registration': {
        'mode': _registration,
        if (_registration == 'external') 'external_url': _externalUrl.text.trim(),
        if (_registration != 'none' && int.tryParse(_capacity.text.trim()) != null)
          'capacity': int.parse(_capacity.text.trim()),
      },
      // E-mail the people above their role links.
      'notify': _notify,
    };
    try {
      await MeetHourSession.instance
          .run('webinars.scheduleWebinar', params, (c) => c.webinars.scheduleWebinar(params));
      if (mounted) Navigator.of(context).pop(true);
    } catch (e) {
      if (mounted) setState(() => _error = MeetHourSession.describeError(e));
    } finally {
      if (mounted) setState(() => _saving = false);
    }
  }

  @override
  Widget build(BuildContext context) => AlertDialog(
        title: const Text('Schedule a webinar'),
        content: SingleChildScrollView(
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              if (_error != null) AppAlert(_error!),
              TextField(controller: _title, decoration: const InputDecoration(labelText: 'Title')),
              const SizedBox(height: 12),
              OutlinedButton.icon(
                onPressed: _pickStart,
                icon: const Icon(Icons.event),
                label: Text('Starts ${_fmt(_start)}'),
              ),
              const SizedBox(height: 12),
              DropdownButtonFormField<int>(
                value: _minutes,
                decoration: const InputDecoration(labelText: 'Duration'),
                items: const [30, 60, 90, 120, 180]
                    .map((m) => DropdownMenuItem(value: m, child: Text('$m minutes')))
                    .toList(),
                onChanged: (m) => setState(() => _minutes = m ?? 60),
              ),
              const SizedBox(height: 12),
              TextField(
                controller: _timezone,
                decoration: const InputDecoration(labelText: 'Time zone', hintText: 'Europe/Berlin'),
              ),
              SwitchListTile(
                contentPadding: EdgeInsets.zero,
                value: _visitors,
                onChanged: (v) => setState(() => _visitors = v),
                title: const Text('Audience (visitors) mode'),
              ),
              const SizedBox(height: 4),
              DropdownButtonFormField<String>(
                value: _registration,
                decoration: const InputDecoration(labelText: 'Registration'),
                items: const [
                  DropdownMenuItem(value: 'none', child: Text('No registration')),
                  DropdownMenuItem(value: 'page', child: Text('Meet Hour landing page')),
                  DropdownMenuItem(value: 'external', child: Text('My own registration page')),
                ],
                onChanged: (v) => setState(() => _registration = v ?? 'none'),
              ),
              if (_registration == 'external') ...[
                const SizedBox(height: 12),
                TextField(
                  controller: _externalUrl,
                  keyboardType: TextInputType.url,
                  decoration: const InputDecoration(labelText: 'External registration URL'),
                ),
              ],
              if (_registration != 'none') ...[
                const SizedBox(height: 12),
                TextField(
                  controller: _capacity,
                  keyboardType: TextInputType.number,
                  decoration: const InputDecoration(labelText: 'Capacity (seats)', hintText: 'Empty for no limit'),
                ),
              ],
              CheckboxListTile(
                contentPadding: EdgeInsets.zero,
                value: _notify,
                onChanged: (v) => setState(() => _notify = v ?? false),
                title: const Text('Notify people'),
                subtitle: const Text('E-mail everyone with a role their link.'),
              ),
            ],
          ),
        ),
        actions: [
          TextButton(onPressed: () => Navigator.of(context).pop(false), child: const Text('Cancel')),
          TextButton(onPressed: _saving ? null : _save, child: Text(_saving ? 'Scheduling…' : 'Schedule')),
        ],
      );
}
