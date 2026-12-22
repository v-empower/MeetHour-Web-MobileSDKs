import 'package:flutter/material.dart';

import 'package:MeetHourSDKTest/services/session.dart';
import 'package:MeetHourSDKTest/theme/app_theme.dart';
import 'package:MeetHourSDKTest/widgets/common.dart';

/// Webinar roles a join token can carry.
const webinarRoles = ['moderator', 'panelist', 'presenter', 'participant', 'visitor'];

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

/// One webinar: details, role links and registrants.
class WebinarDetailsPage extends StatefulWidget {
  const WebinarDetailsPage({super.key, required this.room, this.title = ''});

  final String room;
  final String title;

  @override
  State<WebinarDetailsPage> createState() => _WebinarDetailsPageState();
}

class _WebinarDetailsPageState extends State<WebinarDetailsPage> {
  final _session = MeetHourSession.instance;
  Map<String, dynamic>? _webinar;
  List<Map<String, dynamic>> _registrants = [];
  final Map<String, Map<String, dynamic>> _tokens = {};
  String? _error;
  bool _loading = true;

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    setState(() {
      _loading = true;
      _error = null;
    });
    final params = {'room': widget.room};
    try {
      final view = await _session.run('webinars.viewWebinar', params, (c) => c.webinars.viewWebinar(params));
      final registrants =
          await _session.run('webinars.listRegistrants', params, (c) => c.webinars.listRegistrants(params));
      if (!mounted) return;
      setState(() {
        _webinar = view;
        _registrants = listFrom(registrants, const ['registrants']);
      });
    } catch (e) {
      if (mounted) setState(() => _error = MeetHourSession.describeError(e));
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  Future<void> _token(String role) async {
    final params = {'room': widget.room, 'role': role, 'name': role == 'visitor' ? 'Audience' : 'Example $role'};
    try {
      final response = await _session.run('webinars.webinarToken', params, (c) => c.webinars.webinarToken(params));
      if (mounted) setState(() => _tokens[role] = response);
    } catch (e) {
      if (mounted) showMessage(context, MeetHourSession.describeError(e));
    }
  }

  void _joinAs(String role) {
    final token = _tokens[role];
    if (token == null) return;
    final link = Uri.tryParse(textOf(token['joinURL'] ?? token['joinUrl'], ''));
    Navigator.of(context).popUntil((route) => route.isFirst);
    _session.requestJoin(JoinRequest(
      widget.room,
      token: textOf(token['jwt'], ''),
      pcode: link?.queryParameters['pcode'],
      label: 'Webinar · $role',
    ));
  }

  Future<void> _addRegistrant() async {
    final first = TextEditingController();
    final last = TextEditingController();
    final email = TextEditingController();
    final ok = await showDialog<bool>(
      context: context,
      builder: (dialogContext) => AlertDialog(
        title: const Text('Add registrant'),
        content: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            TextField(controller: first, decoration: const InputDecoration(labelText: 'First name')),
            const SizedBox(height: 12),
            TextField(controller: last, decoration: const InputDecoration(labelText: 'Last name')),
            const SizedBox(height: 12),
            TextField(
              controller: email,
              keyboardType: TextInputType.emailAddress,
              decoration: const InputDecoration(labelText: 'Email'),
            ),
          ],
        ),
        actions: [
          TextButton(onPressed: () => Navigator.of(dialogContext).pop(false), child: const Text('Cancel')),
          TextButton(onPressed: () => Navigator.of(dialogContext).pop(true), child: const Text('Add')),
        ],
      ),
    );
    if (ok != true) return;
    final params = {
      'room': widget.room,
      'first_name': first.text.trim(),
      'last_name': last.text.trim(),
      'email': email.text.trim(),
    };
    try {
      await _session.run('webinars.createRegistrant', params, (c) => c.webinars.createRegistrant(params));
      if (mounted) showMessage(context, 'Registered. Meet Hour e-mails them their join link.');
      _load();
    } catch (e) {
      if (mounted) showMessage(context, MeetHourSession.describeError(e));
    }
  }

  Future<void> _delete() async {
    final ok = await confirmAction(context,
        title: 'Remove webinar?',
        message: 'Turns ${widget.room} back into a normal meeting. The meeting itself stays.',
        confirmLabel: 'Remove');
    if (!ok) return;
    final params = {'room': widget.room};
    try {
      await _session.run('webinars.deleteWebinar', params, (c) => c.webinars.deleteWebinar(params));
      if (mounted) Navigator.of(context).pop();
    } catch (e) {
      if (mounted) showMessage(context, MeetHourSession.describeError(e));
    }
  }

  @override
  Widget build(BuildContext context) {
    final w = _webinar ?? const <String, dynamic>{};
    final schedule = w['schedule'] is Map ? Map<String, dynamic>.from(w['schedule']) : w;
    final meeting = w['meeting'] is Map ? Map<String, dynamic>.from(w['meeting']) : const <String, dynamic>{};
    return Scaffold(
      appBar: AppBar(title: Text(widget.room)),
      body: AppPage(
        icon: Icons.podcasts_outlined,
        title: textOf(meeting['topic'] ?? schedule['topic'], widget.title.isEmpty ? 'Webinar' : widget.title),
        subtitle: 'Role links, registrants and joining with a role token.',
        sdkMethods: const [
          'webinars.viewWebinar',
          'webinars.webinarToken',
          'webinars.listRegistrants',
          'webinars.createRegistrant',
          'webinars.deleteWebinar',
        ],
        onRefresh: _load,
        children: [
          if (_loading && _webinar == null) const LoadingBlock(),
          if (_error != null) AppAlert(_error!),
          AppCard(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                const AppCardTitle('Details'),
                const SizedBox(height: 8),
                KeyValueList([
                  ('Room', widget.room),
                  ('Starts', _when(schedule['startAt'])),
                  ('Ends', _when(schedule['endAt'])),
                  ('Time zone', textOf(schedule['timezone'] ?? meeting['timezone'])),
                ]),
                const SizedBox(height: 8),
                OutlinedButton(
                  onPressed: _delete,
                  style: OutlinedButton.styleFrom(foregroundColor: AppColors.danger),
                  child: const Text('Remove webinar'),
                ),
              ],
            ),
          ),
          AppCard(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                const AppCardTitle('Role links'),
                const SizedBox(height: 4),
                const Text('Each link carries a join token for one role. Treat it like a password.',
                    style: TextStyle(color: AppColors.muted)),
                const SizedBox(height: 8),
                for (final role in webinarRoles)
                  Padding(
                    padding: const EdgeInsets.symmetric(vertical: 4),
                    child: Row(
                      children: [
                        SizedBox(width: 100, child: Text(role, style: const TextStyle(fontWeight: FontWeight.w600))),
                        Expanded(
                          child: _tokens[role] == null
                              ? Align(
                                  alignment: Alignment.centerLeft,
                                  child: TextButton(onPressed: () => _token(role), child: const Text('Get link')),
                                )
                              : Wrap(
                                  children: [
                                    CopyButton(textOf(_tokens[role]!['joinURL'] ?? _tokens[role]!['joinUrl'], ''),
                                        label: 'Copy link'),
                                    TextButton.icon(
                                      onPressed: () => _joinAs(role),
                                      icon: const Icon(Icons.video_call_outlined, size: 18),
                                      label: Text('Join as $role'),
                                    ),
                                  ],
                                ),
                        ),
                      ],
                    ),
                  ),
              ],
            ),
          ),
          AppCard(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                Row(children: [
                  const Expanded(child: AppCardTitle('Registrants')),
                  TextButton.icon(
                    onPressed: _addRegistrant,
                    icon: const Icon(Icons.person_add_alt, size: 18),
                    label: const Text('Add registrant'),
                  ),
                ]),
                if (_registrants.isEmpty) const Text('No registrants yet.', style: TextStyle(color: AppColors.muted)),
                for (final r in _registrants)
                  ListTile(
                    contentPadding: EdgeInsets.zero,
                    title: Text(textOf(r['name'], '${textOf(r['first_name'], '')} ${textOf(r['last_name'], '')}'.trim())),
                    subtitle: Text('${textOf(r['email'])} · ${textOf(r['registered_at'])}'),
                    trailing: StatusBadge(textOf(r['source'], 'api')),
                  ),
              ],
            ),
          ),
        ],
      ),
    );
  }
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
                // ignore: deprecated_member_use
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
            ],
          ),
        ),
        actions: [
          TextButton(onPressed: () => Navigator.of(context).pop(false), child: const Text('Cancel')),
          TextButton(onPressed: _saving ? null : _save, child: Text(_saving ? 'Scheduling…' : 'Schedule')),
        ],
      );
}
