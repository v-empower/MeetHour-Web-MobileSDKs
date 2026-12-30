import 'dart:convert';

import 'package:file_picker/file_picker.dart';
import 'package:flutter/material.dart';
import 'package:meet_hour/meet_hour_api.dart';

import 'package:MeetHourSDKTest/services/csv_download.dart';
import 'package:MeetHourSDKTest/services/session.dart';
import 'package:MeetHourSDKTest/theme/app_theme.dart';
import 'package:MeetHourSDKTest/widgets/common.dart';

/// Webinar roles a join token can carry.
const webinarRoles = ['moderator', 'panelist', 'presenter', 'participant', 'visitor'];

/// One webinar, in tabs as in Web/_shared/PAGES.md: Overview, Registration, Registrants, Payments and People.
class WebinarDetailsPage extends StatefulWidget {
  const WebinarDetailsPage({super.key, required this.room, this.title = ''});

  final String room;
  final String title;

  @override
  State<WebinarDetailsPage> createState() => _WebinarDetailsPageState();
}

class _WebinarDetailsPageState extends State<WebinarDetailsPage> {
  static const _tabs = ['Overview', 'Registration', 'Registrants', 'Payments', 'People'];
  int _tab = 0;

  @override
  Widget build(BuildContext context) {
    final Widget body;
    switch (_tab) {
      case 1:
        body = RegistrationTab(room: widget.room);
      case 2:
        body = RegistrantsTab(room: widget.room);
      case 3:
        body = PaymentsTab(room: widget.room);
      case 4:
        body = PeopleTab(room: widget.room);
      default:
        body = OverviewTab(room: widget.room);
    }
    return Scaffold(
      appBar: AppBar(title: Text(widget.room)),
      body: AppPage(
        icon: Icons.podcasts_outlined,
        title: widget.title.isEmpty ? 'Webinar' : widget.title,
        subtitle: 'Role links, registration, registrants, payments and people.',
        sdkMethods: const [
          'webinars.viewWebinar',
          'webinars.webinarToken',
          'webinars.deleteWebinar',
          'webinars.viewRegistration',
          'webinars.updateRegistration',
          'webinars.listRegistrants',
          'webinars.createRegistrant',
          'webinars.viewRegistrant',
          'webinars.resendRegistrantEmail',
          'webinars.deleteRegistrants',
          'webinars.importRegistrants',
          'webinars.exportRegistrants',
          'webinars.listWebinarPayments',
          'webinars.listParticipants',
          'webinars.addParticipant',
          'webinars.updateParticipant',
          'webinars.removeParticipant',
        ],
        children: [
          AppTabs(labels: _tabs, selected: _tab, onChanged: (i) => setState(() => _tab = i)),
          // A new key per tab so each tab loads its own data when opened.
          KeyedSubtree(key: ValueKey(_tab), child: body),
        ],
      ),
    );
  }
}

/// Runs [body], showing a spinner while it runs and the API's message if it fails.
mixin _Loader<T extends StatefulWidget> on State<T> {
  bool loading = true;
  String? error;

  Future<void> guard(Future<void> Function() body) async {
    setState(() {
      loading = true;
      error = null;
    });
    try {
      await body();
    } catch (e) {
      if (mounted) setState(() => error = MeetHourSession.describeError(e));
    } finally {
      if (mounted) setState(() => loading = false);
    }
  }

  Future<void> act(String done, Future<void> Function() body) async {
    try {
      await body();
      if (mounted) showMessage(context, done);
    } catch (e) {
      if (mounted) showMessage(context, MeetHourSession.describeError(e));
    }
  }
}

MeetHourSession get _s => MeetHourSession.instance;

// ---------------------------------------------------------------------------------------------------------------
// Overview: details and role links.

class OverviewTab extends StatefulWidget {
  const OverviewTab({super.key, required this.room});

  final String room;

  @override
  State<OverviewTab> createState() => _OverviewTabState();
}

class _OverviewTabState extends State<OverviewTab> with _Loader {
  Map<String, dynamic>? _webinar;
  final Map<String, Map<String, dynamic>> _tokens = {};

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() => guard(() async {
        final params = {'room': widget.room};
        _webinar = await _s.run('webinars.viewWebinar', params, (c) => c.webinars.viewWebinar(params));
      });

  Future<void> _token(String role) async {
    final params = {'room': widget.room, 'role': role, 'name': role == 'visitor' ? 'Audience' : 'Example $role'};
    try {
      final r = await _s.run('webinars.webinarToken', params, (c) => c.webinars.webinarToken(params));
      if (mounted) setState(() => _tokens[role] = r);
    } catch (e) {
      if (mounted) showMessage(context, MeetHourSession.describeError(e));
    }
  }

  void _joinAs(String role) {
    final token = _tokens[role]!;
    final link = Uri.tryParse(textOf(token['joinURL'] ?? token['joinUrl'], ''));
    Navigator.of(context).popUntil((route) => route.isFirst);
    _s.requestJoin(JoinRequest(widget.room,
        token: textOf(token['jwt'], ''), pcode: link?.queryParameters['pcode'], label: 'Webinar · $role'));
  }

  Future<void> _delete() async {
    final ok = await confirmAction(context,
        title: 'Remove webinar?',
        message: 'Turns ${widget.room} back into a normal meeting. The meeting itself stays.',
        confirmLabel: 'Remove');
    if (!ok) return;
    final params = {'room': widget.room};
    try {
      await _s.run('webinars.deleteWebinar', params, (c) => c.webinars.deleteWebinar(params));
      if (mounted) Navigator.of(context).pop();
    } catch (e) {
      if (mounted) showMessage(context, MeetHourSession.describeError(e));
    }
  }

  @override
  Widget build(BuildContext context) {
    final w = _webinar ?? const <String, dynamic>{};
    final schedule = w['schedule'] is Map ? Map<String, dynamic>.from(w['schedule']) : w;
    return Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
      if (loading && _webinar == null) const LoadingBlock(),
      if (error != null) AppAlert(error!),
      AppCard(
        child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
          const AppCardTitle('Details'),
          const SizedBox(height: 8),
          KeyValueList([
            ('Room', widget.room),
            ('Starts', webinarWhen(schedule['startAt'])),
            ('Ends', webinarWhen(schedule['endAt'])),
            ('Time zone', textOf(schedule['timezone'])),
          ]),
          const SizedBox(height: 8),
          OutlinedButton(
            onPressed: _delete,
            style: OutlinedButton.styleFrom(foregroundColor: AppColors.danger),
            child: const Text('Remove webinar'),
          ),
        ]),
      ),
      AppCard(
        child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
          const AppCardTitle('Role links'),
          const SizedBox(height: 4),
          const Text('Each link carries a join token for one role. Treat it like a password.',
              style: TextStyle(color: AppColors.muted)),
          const SizedBox(height: 8),
          for (final role in webinarRoles)
            Padding(
              padding: const EdgeInsets.symmetric(vertical: 4),
              child: Row(children: [
                SizedBox(width: 100, child: Text(role, style: const TextStyle(fontWeight: FontWeight.w600))),
                Expanded(
                  child: _tokens[role] == null
                      ? Align(
                          alignment: Alignment.centerLeft,
                          child: TextButton(onPressed: () => _token(role), child: const Text('Get link')))
                      : Wrap(children: [
                          CopyButton(textOf(_tokens[role]!['joinURL'] ?? _tokens[role]!['joinUrl'], ''),
                              label: 'Copy link'),
                          TextButton.icon(
                            onPressed: () => _joinAs(role),
                            icon: const Icon(Icons.video_call_outlined, size: 18),
                            label: Text('Join as $role'),
                          ),
                        ]),
                ),
              ]),
            ),
        ]),
      ),
    ]);
  }
}

/// The API's epoch milliseconds (or a date) as "Tue, 23 Dec · 10:00 AM".
String webinarWhen(dynamic value) {
  final ms = intOf(value);
  if (ms != null && ms > 100000000000) {
    final d = DateTime.fromMillisecondsSinceEpoch(ms).toLocal();
    return '${formatDay(d)} · ${formatTime(d)}';
  }
  return formatWhen(value);
}

// ---------------------------------------------------------------------------------------------------------------
// Registration: how people sign up, and the landing page.

const _fieldNames = {'phone': 'Phone', 'org': 'Organisation', 'job_title': 'Job title', 'country': 'Country'};
const _reminderLabels = {1440: '1 day before', 60: '1 hour before', 15: '15 minutes before'};

class RegistrationTab extends StatefulWidget {
  const RegistrationTab({super.key, required this.room});

  final String room;

  @override
  State<RegistrationTab> createState() => _RegistrationTabState();
}

class _RegistrationTabState extends State<RegistrationTab> with _Loader {
  String _mode = 'none';
  bool _open = true;
  final _externalUrl = TextEditingController();
  final _capacity = TextEditingController();
  final _closesAt = TextEditingController();
  final _highlights = TextEditingController();
  final _amount = TextEditingController();
  final _currency = TextEditingController(text: 'usd');
  final Map<String, String> _fields = {for (final k in _fieldNames.keys) k: 'off'};
  final List<Map<String, dynamic>> _questions = [];
  bool _showSpeakers = true;
  bool _showHost = true;
  bool _showSeatsLeft = false;
  bool _free = true;
  final Set<int> _reminders = {};
  String? _bannerUrl;
  MeetHourUpload? _banner;
  bool _removeBanner = false;
  final List<String> _mediaUrls = [];
  bool _saving = false;

  @override
  void initState() {
    super.initState();
    _load();
  }

  @override
  void dispose() {
    for (final c in [_externalUrl, _capacity, _closesAt, _highlights, _amount, _currency]) {
      c.dispose();
    }
    super.dispose();
  }

  Future<void> _load() => guard(() async {
        final params = {'room': widget.room};
        final r = await _s.run('webinars.viewRegistration', params, (c) => c.webinars.viewRegistration(params));
        _fill(r['registration'] is Map ? Map<String, dynamic>.from(r['registration']) : const {});
      });

  void _fill(Map<String, dynamic> reg) {
    _mode = const ['none', 'page', 'external'].contains(reg['mode']) ? reg['mode'] as String : 'none';
    _open = reg['open'] != false && reg['open'] != 0;
    _externalUrl.text = textOf(reg['external_url'], '');
    _capacity.text = textOf(reg['capacity'], '');
    _closesAt.text = textOf(reg['closes_at'], '');
    _highlights.text = (reg['highlights'] is List ? reg['highlights'] as List : const []).join('\n');
    if (reg['fields'] is Map) {
      (reg['fields'] as Map).forEach((k, v) {
        if (_fields.containsKey(k)) _fields['$k'] = '$v';
      });
    }
    _questions
      ..clear()
      ..addAll(listFrom({'q': reg['questions']}, const ['q']));
    _showSpeakers = reg['show_speakers'] != false;
    _showHost = reg['show_host'] != false;
    _showSeatsLeft = reg['show_seats_left'] == true;
    final price = reg['price'];
    _free = price is! Map;
    if (price is Map) {
      // The API returns the amount in minor units (cents); the form uses major units.
      _amount.text = formatMinor(price['amount'], price['currency'], withCurrency: false);
      _currency.text = textOf(price['currency'], 'usd');
    }
    _reminders
      ..clear()
      ..addAll((reg['reminders'] is List ? reg['reminders'] as List : const []).map((e) => intOf(e) ?? 0));
    _bannerUrl = reg['banner_url']?.toString();
  }

  Future<void> _pickBanner() async {
    final picked = await FilePicker.platform.pickFiles(type: FileType.image, withData: true);
    final file = picked?.files.single;
    if (file?.bytes == null) return;
    setState(() {
      _banner = MeetHourUpload(file!.bytes!, filename: file.name, contentType: mimeOf(file.name));
      _removeBanner = false;
    });
  }

  /// Uploads a photo or video for the landing page (speakers, host, hero) and shows its URL.
  Future<void> _uploadMedia() async {
    final picked = await FilePicker.platform.pickFiles(type: FileType.media, withData: true);
    final file = picked?.files.single;
    if (file?.bytes == null || !mounted) return;
    const videos = {'mp4', 'webm', 'mov', 'm4v'};
    final kind = videos.contains((file!.extension ?? '').toLowerCase()) ? 'video' : 'photo';
    final params = {
      'room': widget.room,
      'kind': kind,
      'file': MeetHourUpload(file.bytes!, filename: file.name, contentType: mimeOf(file.name)),
    };
    try {
      final r = await _s.run('webinars.uploadRegistrationMedia', {...params, 'file': file.name},
          (c) => c.webinars.uploadRegistrationMedia(params));
      if (mounted) setState(() => _mediaUrls.add(textOf(r['url'], '')));
    } catch (e) {
      if (mounted) showMessage(context, MeetHourSession.describeError(e));
    }
  }

  Future<void> _save() async {
    setState(() => _saving = true);
    final params = <String, dynamic>{
      'room': widget.room,
      'mode': _mode,
      'open': _open,
      if (_mode == 'external') 'external_url': _externalUrl.text.trim(),
      if (_capacity.text.trim().isNotEmpty) 'capacity': int.tryParse(_capacity.text.trim()),
      if (_closesAt.text.trim().isNotEmpty) 'closes_at': _closesAt.text.trim(),
      'fields': Map<String, String>.of(_fields),
      'questions': _questions,
      'highlights': _highlights.text.split('\n').map((l) => l.trim()).where((l) => l.isNotEmpty).toList(),
      'show_speakers': _showSpeakers,
      'show_host': _showHost,
      'show_seats_left': _showSeatsLeft,
      // Price in major units (e.g. 19.99); null makes the webinar free.
      'price': _free ? null : {'amount': double.tryParse(_amount.text.trim()) ?? 0, 'currency': _currency.text.trim()},
      'reminders': _reminders.toList()..sort(),
      if (_removeBanner) 'remove_banner': true,
      // A chosen file makes the SDK send the request as multipart/form-data.
      if (_banner != null) 'banner': _banner,
    };
    try {
      final r = await _s.run('webinars.updateRegistration', {...params, if (_banner != null) 'banner': _banner!.filename},
          (c) => c.webinars.updateRegistration(params));
      if (!mounted) return;
      setState(() {
        _fill(r['registration'] is Map ? Map<String, dynamic>.from(r['registration']) : const {});
        _banner = null;
        _removeBanner = false;
      });
      showMessage(context, textOf(r['message'], 'Registration saved.'));
    } catch (e) {
      if (mounted) showMessage(context, MeetHourSession.describeError(e));
    } finally {
      if (mounted) setState(() => _saving = false);
    }
  }

  Future<void> _addQuestion() async {
    final label = TextEditingController();
    final options = TextEditingController();
    var type = 'text';
    var required = false;
    final ok = await showDialog<bool>(
      context: context,
      builder: (dialogContext) => StatefulBuilder(
        builder: (context, setLocal) => AlertDialog(
          title: const Text('Add a question'),
          content: Column(mainAxisSize: MainAxisSize.min, children: [
            TextField(controller: label, decoration: const InputDecoration(labelText: 'Question')),
            const SizedBox(height: 12),
            DropdownButtonFormField<String>(
              value: type,
              decoration: const InputDecoration(labelText: 'Answer type'),
              items: const ['text', 'textarea', 'number', 'select', 'checkbox']
                  .map((t) => DropdownMenuItem(value: t, child: Text(t)))
                  .toList(),
              onChanged: (v) => setLocal(() => type = v ?? 'text'),
            ),
            if (type == 'select') ...[
              const SizedBox(height: 12),
              TextField(controller: options, decoration: const InputDecoration(labelText: 'Options, comma-separated')),
            ],
            CheckboxListTile(
              contentPadding: EdgeInsets.zero,
              value: required,
              onChanged: (v) => setLocal(() => required = v ?? false),
              title: const Text('Required'),
            ),
          ]),
          actions: [
            TextButton(onPressed: () => Navigator.of(dialogContext).pop(false), child: const Text('Cancel')),
            TextButton(onPressed: () => Navigator.of(dialogContext).pop(true), child: const Text('Add')),
          ],
        ),
      ),
    );
    if (ok != true || label.text.trim().isEmpty) return;
    setState(() => _questions.add({
          'label': label.text.trim(),
          'type': type,
          'required': required,
          if (type == 'select') 'options': options.text.split(',').map((o) => o.trim()).where((o) => o.isNotEmpty).toList(),
        }));
  }

  Widget _field(TextEditingController c, String label, {String? hint, TextInputType? keyboard}) => Padding(
        padding: const EdgeInsets.only(bottom: 12),
        child: TextField(controller: c, keyboardType: keyboard, decoration: InputDecoration(labelText: label, hintText: hint)),
      );

  @override
  Widget build(BuildContext context) {
    if (loading) return const LoadingBlock();
    return Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
      if (error != null) AppAlert(error!),
      AppCard(
        child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
          const AppCardTitle('How people register'),
          const SizedBox(height: 12),
          DropdownButtonFormField<String>(
            value: _mode,
            decoration: const InputDecoration(labelText: 'Registration'),
            items: const [
              DropdownMenuItem(value: 'none', child: Text('No registration')),
              DropdownMenuItem(value: 'page', child: Text('Meet Hour landing page')),
              DropdownMenuItem(value: 'external', child: Text('My own registration page')),
            ],
            onChanged: (v) => setState(() => _mode = v ?? 'none'),
          ),
          SwitchListTile(
            contentPadding: EdgeInsets.zero,
            value: _open,
            onChanged: (v) => setState(() => _open = v),
            title: const Text('Registration open'),
          ),
          if (_mode == 'external') _field(_externalUrl, 'External registration URL', keyboard: TextInputType.url),
          _field(_capacity, 'Capacity (seats)', hint: 'Empty for no limit', keyboard: TextInputType.number),
          _field(_closesAt, 'Registration closes at', hint: '2027-01-10 18:00'),
        ]),
      ),
      AppCard(
        child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
          const AppCardTitle('Form'),
          const SizedBox(height: 8),
          for (final entry in _fieldNames.entries)
            Padding(
              padding: const EdgeInsets.symmetric(vertical: 4),
              child: Row(children: [
                Expanded(child: Text(entry.value)),
                DropdownButton<String>(
                  value: _fields[entry.key],
                  items: const ['off', 'optional', 'required']
                      .map((o) => DropdownMenuItem(value: o, child: Text(o)))
                      .toList(),
                  onChanged: (v) => setState(() => _fields[entry.key] = v ?? 'off'),
                ),
              ]),
            ),
          const Divider(height: 24),
          Row(children: [
            const Expanded(child: Text('Your questions', style: TextStyle(fontWeight: FontWeight.w600))),
            TextButton.icon(onPressed: _addQuestion, icon: const Icon(Icons.add, size: 18), label: const Text('Add question')),
          ]),
          if (_questions.isEmpty) const Text('No questions.', style: TextStyle(color: AppColors.muted)),
          for (var i = 0; i < _questions.length; i++)
            ListTile(
              contentPadding: EdgeInsets.zero,
              title: Text(textOf(_questions[i]['label'])),
              subtitle: Text('${textOf(_questions[i]['type'])}${_questions[i]['required'] == true ? ' · required' : ''}'),
              trailing: IconButton(
                tooltip: 'Remove question',
                icon: const Icon(Icons.close),
                onPressed: () => setState(() => _questions.removeAt(i)),
              ),
            ),
        ]),
      ),
      AppCard(
        child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
          const AppCardTitle('Landing page'),
          const SizedBox(height: 12),
          TextField(
            controller: _highlights,
            minLines: 2,
            maxLines: 5,
            decoration: const InputDecoration(labelText: 'What you will learn (one per line)'),
          ),
          SwitchListTile(contentPadding: EdgeInsets.zero, value: _showSpeakers, onChanged: (v) => setState(() => _showSpeakers = v), title: const Text('Show speakers')),
          SwitchListTile(contentPadding: EdgeInsets.zero, value: _showHost, onChanged: (v) => setState(() => _showHost = v), title: const Text('Show host')),
          SwitchListTile(contentPadding: EdgeInsets.zero, value: _showSeatsLeft, onChanged: (v) => setState(() => _showSeatsLeft = v), title: const Text('Show seats left')),
          const SizedBox(height: 8),
          Row(children: [
            Expanded(
              child: Text(
                _banner != null
                    ? 'New banner: ${_banner!.filename}'
                    : (_removeBanner ? 'Banner will be removed' : (_bannerUrl == null ? 'No banner' : 'Banner set')),
                style: const TextStyle(color: AppColors.muted),
              ),
            ),
            TextButton.icon(onPressed: _pickBanner, icon: const Icon(Icons.image_outlined, size: 18), label: const Text('Upload banner')),
            if (_bannerUrl != null && !_removeBanner)
              TextButton(
                onPressed: () => setState(() {
                  _removeBanner = true;
                  _banner = null;
                }),
                style: TextButton.styleFrom(foregroundColor: AppColors.danger),
                child: const Text('Remove'),
              ),
          ]),
          const Divider(height: 24),
          Row(children: [
            const Expanded(
              child: Text('Photos and videos for speakers, host and the hero section',
                  style: TextStyle(color: AppColors.muted)),
            ),
            TextButton.icon(
                onPressed: _uploadMedia, icon: const Icon(Icons.perm_media_outlined, size: 18), label: const Text('Upload media')),
          ]),
          for (final url in _mediaUrls)
            Row(children: [
              Expanded(child: Text(url, overflow: TextOverflow.ellipsis)),
              CopyButton(url, label: 'Copy URL'),
            ]),
        ]),
      ),
      AppCard(
        child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
          const AppCardTitle('Price and reminders'),
          SwitchListTile(contentPadding: EdgeInsets.zero, value: _free, onChanged: (v) => setState(() => _free = v), title: const Text('Free')),
          if (!_free)
            Row(children: [
              Expanded(flex: 2, child: _field(_amount, 'Price', hint: '19.99', keyboard: const TextInputType.numberWithOptions(decimal: true))),
              const SizedBox(width: 12),
              Expanded(child: _field(_currency, 'Currency', hint: 'usd')),
            ]),
          const Text('E-mail reminders', style: TextStyle(color: AppColors.muted)),
          Wrap(spacing: 8, children: [
            for (final entry in _reminderLabels.entries)
              FilterChip(
                label: Text(entry.value),
                selected: _reminders.contains(entry.key),
                onSelected: (on) => setState(() => on ? _reminders.add(entry.key) : _reminders.remove(entry.key)),
              ),
          ]),
        ]),
      ),
      ElevatedButton(onPressed: _saving ? null : _save, child: Text(_saving ? 'Saving…' : 'Save registration')),
      const SizedBox(height: 16),
    ]);
  }
}

/// The MIME type of an image or video by its extension; null lets the API work it out.
String? mimeOf(String filename) {
  const types = {
    'png': 'image/png',
    'jpg': 'image/jpeg',
    'jpeg': 'image/jpeg',
    'gif': 'image/gif',
    'webp': 'image/webp',
    'svg': 'image/svg+xml',
    'mp4': 'video/mp4',
    'webm': 'video/webm',
    'mov': 'video/quicktime',
    'm4v': 'video/x-m4v',
  };
  final dot = filename.lastIndexOf('.');
  return dot < 0 ? null : types[filename.substring(dot + 1).toLowerCase()];
}

/// An amount in minor units (cents) as "19.99 USD". Currencies without decimals (JPY, KRW…) are not divided.
String formatMinor(dynamic minor, dynamic currency, {bool withCurrency = true}) {
  final amount = num.tryParse('$minor') ?? 0;
  final code = textOf(currency, '').toUpperCase();
  const zeroDecimal = {'JPY', 'KRW', 'VND', 'CLP', 'ISK', 'UGX'};
  final value = zeroDecimal.contains(code) ? amount.toStringAsFixed(0) : (amount / 100).toStringAsFixed(2);
  return withCurrency && code.isNotEmpty ? '$value $code' : value;
}

// ---------------------------------------------------------------------------------------------------------------
// Registrants.

class RegistrantsTab extends StatefulWidget {
  const RegistrantsTab({super.key, required this.room});

  final String room;

  @override
  State<RegistrantsTab> createState() => _RegistrantsTabState();
}

class _RegistrantsTabState extends State<RegistrantsTab> with _Loader {
  List<Map<String, dynamic>> _rows = [];
  final Set<dynamic> _selected = {};

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() => guard(() async {
        final params = {'room': widget.room};
        _rows = listFrom(
            await _s.run('webinars.listRegistrants', params, (c) => c.webinars.listRegistrants(params)), const ['registrants']);
        _selected.removeWhere((id) => !_rows.any((r) => r['id'] == id));
      });

  static String _name(Map<String, dynamic> r) =>
      textOf(r['name'], '${textOf(r['first_name'], '')} ${textOf(r['last_name'], '')}'.trim());

  Future<void> _view(Map<String, dynamic> r) async {
    final params = {'room': widget.room, 'registrant_id': r['id']};
    try {
      final res = await _s.run('webinars.viewRegistrant', params, (c) => c.webinars.viewRegistrant(params));
      final reg = res['registrant'] is Map ? Map<String, dynamic>.from(res['registrant']) : r;
      if (!mounted) return;
      final link = textOf(reg['join_url'], '');
      await showDialog<void>(
        context: context,
        builder: (dialogContext) => AlertDialog(
          title: Text(_name(reg)),
          content: Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.start, children: [
            KeyValueList([
              ('E-mail', textOf(reg['email'])),
              ('Registered', formatWhen(reg['registered_at'])),
              ('Source', textOf(reg['source'])),
              ('Join link', link.isEmpty ? '—' : link),
            ]),
            const SizedBox(height: 6),
            const Text('The join link is personal: don\'t share it.', style: TextStyle(color: AppColors.muted, fontSize: 13)),
          ]),
          actions: [
            if (link.isNotEmpty) CopyButton(link, label: 'Copy join link'),
            TextButton(onPressed: () => Navigator.of(dialogContext).pop(), child: const Text('Close')),
          ],
        ),
      );
    } catch (e) {
      if (mounted) showMessage(context, MeetHourSession.describeError(e));
    }
  }

  Future<void> _resend(Map<String, dynamic> r) => act('Confirmation e-mail sent again.', () async {
        final params = {'room': widget.room, 'registrant_id': r['id']};
        await _s.run('webinars.resendRegistrantEmail', params, (c) => c.webinars.resendRegistrantEmail(params));
      });

  Future<void> _delete(List<dynamic> ids) async {
    final ok = await confirmAction(context,
        title: ids.length == 1 ? 'Delete registrant?' : 'Delete ${ids.length} registrants?',
        message: 'Their personal join links stop working. This cannot be undone.',
        confirmLabel: 'Delete');
    if (!ok) return;
    await act('Deleted.', () async {
      final params = {'room': widget.room, 'registrant_ids': ids};
      await _s.run('webinars.deleteRegistrants', params, (c) => c.webinars.deleteRegistrants(params));
    });
    _selected.clear();
    _load();
  }

  Future<void> _add() async {
    final first = TextEditingController();
    final last = TextEditingController();
    final email = TextEditingController();
    final ok = await showDialog<bool>(
      context: context,
      builder: (dialogContext) => AlertDialog(
        title: const Text('Add registrant'),
        content: Column(mainAxisSize: MainAxisSize.min, children: [
          TextField(controller: first, decoration: const InputDecoration(labelText: 'First name')),
          const SizedBox(height: 12),
          TextField(controller: last, decoration: const InputDecoration(labelText: 'Last name')),
          const SizedBox(height: 12),
          TextField(controller: email, keyboardType: TextInputType.emailAddress, decoration: const InputDecoration(labelText: 'Email')),
        ]),
        actions: [
          TextButton(onPressed: () => Navigator.of(dialogContext).pop(false), child: const Text('Cancel')),
          TextButton(onPressed: () => Navigator.of(dialogContext).pop(true), child: const Text('Add')),
        ],
      ),
    );
    if (ok != true) return;
    await act('Registered. Meet Hour e-mails them their join link.', () async {
      final params = {'room': widget.room, 'first_name': first.text.trim(), 'last_name': last.text.trim(), 'email': email.text.trim()};
      await _s.run('webinars.createRegistrant', params, (c) => c.webinars.createRegistrant(params));
    });
    _load();
  }

  /// Import people from pasted lines ("First,Last,email") or from a contact group.
  Future<void> _import() async {
    List<Map<String, dynamic>> groups = const [];
    try {
      groups = listFrom(await _s.run('contacts.listGroups', const {}, (c) => c.contacts.listGroups()), const ['groups', 'contact_groups']);
    } catch (_) {
      // Pasting still works without groups.
    }
    if (!mounted) return;
    final text = TextEditingController();
    dynamic groupId;
    final ok = await showDialog<bool>(
      context: context,
      builder: (dialogContext) => StatefulBuilder(
        builder: (context, setLocal) => AlertDialog(
          title: const Text('Import registrants'),
          content: SizedBox(
            width: 460,
            child: Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.stretch, children: [
              TextField(
                controller: text,
                minLines: 4,
                maxLines: 8,
                decoration: const InputDecoration(
                  labelText: 'One person per line: first name, last name, e-mail',
                  hintText: 'Priya,Shah,priya@example.com',
                ),
              ),
              const SizedBox(height: 8),
              Align(
                alignment: Alignment.centerLeft,
                child: TextButton.icon(
                  icon: const Icon(Icons.upload_file, size: 18),
                  label: const Text('Load a CSV file'),
                  onPressed: () async {
                    final picked = await FilePicker.platform.pickFiles(type: FileType.custom, allowedExtensions: ['csv', 'txt'], withData: true);
                    final bytes = picked?.files.single.bytes;
                    if (bytes != null) setLocal(() => text.text = utf8.decode(bytes, allowMalformed: true));
                  },
                ),
              ),
              if (groups.isNotEmpty)
                DropdownButtonFormField<dynamic>(
                  value: groupId,
                  decoration: const InputDecoration(labelText: 'Or a contact group'),
                  items: [
                    const DropdownMenuItem(value: null, child: Text('None')),
                    for (final g in groups) DropdownMenuItem(value: g['id'], child: Text(textOf(g['name'], 'Group'))),
                  ],
                  onChanged: (v) => setLocal(() => groupId = v),
                ),
            ]),
          ),
          actions: [
            TextButton(onPressed: () => Navigator.of(dialogContext).pop(false), child: const Text('Cancel')),
            TextButton(onPressed: () => Navigator.of(dialogContext).pop(true), child: const Text('Import')),
          ],
        ),
      ),
    );
    if (ok != true) return;
    final people = parseRegistrantLines(text.text);
    final params = {'room': widget.room, if (people.isNotEmpty) 'registrants': people, if (groupId != null) 'contact_group_id': groupId};
    try {
      final r = await _s.run('webinars.importRegistrants', params, (c) => c.webinars.importRegistrants(params));
      final errors = listFrom(r, const ['errors']);
      if (mounted) {
        await showDialog<void>(
          context: context,
          builder: (dialogContext) => AlertDialog(
            title: const Text('Import finished'),
            content: Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.start, children: [
              KeyValueList([
                ('Added', textOf(r['added'], '0')),
                ('Already registered', textOf(r['already'], '0')),
                ('Skipped', textOf(r['skipped'], '0')),
                ('Errors', '${errors.length}'),
              ]),
              for (final e in errors.take(5)) Text('${textOf(e['email'])}: ${textOf(e['message'])}', style: const TextStyle(color: AppColors.danger)),
            ]),
            actions: [TextButton(onPressed: () => Navigator.of(dialogContext).pop(), child: const Text('Close'))],
          ),
        );
      }
    } catch (e) {
      if (mounted) showMessage(context, MeetHourSession.describeError(e));
    }
    _load();
  }

  Future<void> _export() async {
    final params = {'room': widget.room};
    try {
      final csv = await _s.run('webinars.exportRegistrants', params, (c) async {
        final text = await c.webinars.exportRegistrants(params);
        return {'csv': text};
      });
      final text = textOf(csv['csv'], '');
      final filename = 'registrants-${widget.room}.csv';
      // In the browser the CSV is saved as a file; on phones it is shown with a copy button.
      if (await downloadCsv(filename, text)) {
        if (mounted) showMessage(context, 'Downloaded $filename.');
        return;
      }
      if (!mounted) return;
      await showDialog<void>(
        context: context,
        builder: (dialogContext) => AlertDialog(
          title: const Text('Registrants CSV'),
          content: SizedBox(width: 520, child: CodeBlock(text)),
          actions: [
            CopyButton(text, label: 'Copy CSV'),
            TextButton(onPressed: () => Navigator.of(dialogContext).pop(), child: const Text('Close')),
          ],
        ),
      );
    } catch (e) {
      if (mounted) showMessage(context, MeetHourSession.describeError(e));
    }
  }

  @override
  Widget build(BuildContext context) => Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
        Wrap(spacing: 8, runSpacing: 8, children: [
          ElevatedButton.icon(onPressed: _add, icon: const Icon(Icons.person_add_alt, size: 18), label: const Text('Add registrant')),
          OutlinedButton.icon(onPressed: _import, icon: const Icon(Icons.group_add_outlined, size: 18), label: const Text('Import')),
          OutlinedButton.icon(onPressed: _export, icon: const Icon(Icons.download_outlined, size: 18), label: const Text('Export CSV')),
          if (_selected.isNotEmpty)
            OutlinedButton.icon(
              onPressed: () => _delete(_selected.toList()),
              style: OutlinedButton.styleFrom(foregroundColor: AppColors.danger),
              icon: const Icon(Icons.delete_outline, size: 18),
              label: Text('Delete ${_selected.length}'),
            ),
        ]),
        const SizedBox(height: 12),
        if (error != null) AppAlert(error!),
        AppCard(
          padding: 0,
          child: Column(children: [
            if (loading && _rows.isEmpty) const LoadingBlock(),
            if (!loading && _rows.isEmpty && error == null) const EmptyState('No registrants yet.', icon: Icons.how_to_reg_outlined),
            for (final r in _rows) ...[
              ListTile(
                leading: Checkbox(
                  value: _selected.contains(r['id']),
                  onChanged: (v) => setState(() => v == true ? _selected.add(r['id']) : _selected.remove(r['id'])),
                ),
                title: Text(_name(r)),
                subtitle: Text('${textOf(r['email'])} · ${formatWhen(r['registered_at'])}'),
                trailing: PopupMenuButton<String>(
                  tooltip: 'Registrant actions',
                  onSelected: (v) {
                    if (v == 'view') _view(r);
                    if (v == 'resend') _resend(r);
                    if (v == 'delete') _delete([r['id']]);
                  },
                  itemBuilder: (_) => const [
                    PopupMenuItem(value: 'view', child: Text('View and join link')),
                    PopupMenuItem(value: 'resend', child: Text('Resend e-mail')),
                    PopupMenuItem(value: 'delete', child: Text('Delete', style: TextStyle(color: AppColors.danger))),
                  ],
                ),
              ),
              const Divider(height: 1),
            ],
          ]),
        ),
      ]);
}

/// "First,Last,email" lines (or "email" alone) as registrants for importRegistrants. A header line is skipped.
List<Map<String, dynamic>> parseRegistrantLines(String text) {
  final people = <Map<String, dynamic>>[];
  for (final raw in const LineSplitter().convert(text)) {
    final cells = raw.split(RegExp(r'[,;\t]')).map((c) => c.trim()).toList();
    final email = cells.firstWhere((c) => c.contains('@'), orElse: () => '');
    if (email.isEmpty) continue;
    final names = cells.where((c) => c.isNotEmpty && c != email).toList();
    people.add({
      'email': email,
      'first_name': names.isNotEmpty ? names[0] : email.split('@').first,
      if (names.length > 1) 'last_name': names[1],
    });
  }
  return people;
}

// ---------------------------------------------------------------------------------------------------------------
// Payments.

class PaymentsTab extends StatefulWidget {
  const PaymentsTab({super.key, required this.room});

  final String room;

  @override
  State<PaymentsTab> createState() => _PaymentsTabState();
}

class _PaymentsTabState extends State<PaymentsTab> with _Loader {
  List<Map<String, dynamic>> _payments = [];

  @override
  void initState() {
    super.initState();
    guard(() async {
      final params = {'room': widget.room};
      _payments = listFrom(
          await _s.run('webinars.listWebinarPayments', params, (c) => c.webinars.listWebinarPayments(params)), const ['payments']);
    });
  }

  @override
  Widget build(BuildContext context) => Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
        if (error != null) AppAlert(error!),
        AppCard(
          padding: 0,
          child: Column(children: [
            if (loading) const LoadingBlock(),
            if (!loading && _payments.isEmpty && error == null)
              const EmptyState('No payments. The webinar is free, or nobody has paid yet.', icon: Icons.payments_outlined),
            for (final p in _payments) ...[
              ListTile(
                title: Text(textOf(p['name'], textOf(p['email']))),
                subtitle: Text('${textOf(p['email'])} · ${textOf(p['gateway'])} · ${formatWhen(p['paid_at'])}'),
                trailing: Column(mainAxisAlignment: MainAxisAlignment.center, crossAxisAlignment: CrossAxisAlignment.end, children: [
                  Text(formatMinor(p['amount'], p['currency']), style: const TextStyle(fontWeight: FontWeight.w600)),
                  _PaymentStatus(textOf(p['status'], '')),
                ]),
              ),
              const Divider(height: 1),
            ],
          ]),
        ),
      ]);
}

class _PaymentStatus extends StatelessWidget {
  const _PaymentStatus(this.status);

  final String status;

  @override
  Widget build(BuildContext context) {
    final s = status.toLowerCase();
    if (s.contains('refund')) return StatusBadge(status, color: AppColors.warning, background: AppColors.warningSoft);
    if (s == 'paid' || s == 'succeeded' || s == 'completed') {
      return StatusBadge(status, color: AppColors.success, background: AppColors.successSoft);
    }
    return StatusBadge(status.isEmpty ? '—' : status, color: AppColors.muted, background: AppColors.divider);
  }
}

// ---------------------------------------------------------------------------------------------------------------
// People: participants with a role (needs portal PR #1581).

class PeopleTab extends StatefulWidget {
  const PeopleTab({super.key, required this.room});

  final String room;

  @override
  State<PeopleTab> createState() => _PeopleTabState();
}

class _PeopleTabState extends State<PeopleTab> with _Loader {
  List<Map<String, dynamic>> _people = [];
  bool _notDeployed = false;
  final _name = TextEditingController();
  final _email = TextEditingController();
  String _role = 'panelist';
  String _destination = 'main';
  bool _notify = true;

  @override
  void initState() {
    super.initState();
    _load();
  }

  @override
  void dispose() {
    _name.dispose();
    _email.dispose();
    super.dispose();
  }

  Future<void> _load() async {
    setState(() {
      loading = true;
      error = null;
    });
    try {
      final params = {'room': widget.room};
      final r = await _s.run('webinars.listParticipants', params, (c) => c.webinars.listParticipants(params));
      _people = listFrom(r, const ['participants']);
      _notDeployed = false;
    } on MeetHourApiException catch (e) {
      // 404 for the path: this Meet Hour server doesn't have the participants endpoints yet.
      if (e.status == 404) {
        _notDeployed = true;
      } else {
        error = e.message;
      }
    } catch (e) {
      error = MeetHourSession.describeError(e);
    } finally {
      if (mounted) setState(() => loading = false);
    }
  }

  void _apply(Map<String, dynamic> r) {
    final list = listFrom(r, const ['participants']);
    if (list.isNotEmpty && mounted) setState(() => _people = list);
  }

  Future<void> _add() async {
    if (_name.text.trim().isEmpty) {
      showMessage(context, 'Enter a name.');
      return;
    }
    final params = {
      'room': widget.room,
      'name': _name.text.trim(),
      if (_email.text.trim().isNotEmpty) 'email': _email.text.trim(),
      'role': _role,
      'initial_destination': _destination,
      'notify': _notify,
    };
    await act('Added.', () async {
      _apply(await _s.run('webinars.addParticipant', params, (c) => c.webinars.addParticipant(params)));
      _name.clear();
      _email.clear();
    });
  }

  Future<void> _update(Map<String, dynamic> p, {String? role, String? destination}) => act('Saved.', () async {
        final params = {
          'room': widget.room,
          'participant_id': p['id'],
          if (role != null) 'role': role,
          if (destination != null) 'initial_destination': destination,
        };
        _apply(await _s.run('webinars.updateParticipant', params, (c) => c.webinars.updateParticipant(params)));
      });

  Future<void> _remove(Map<String, dynamic> p) async {
    final ok = await confirmAction(context,
        title: 'Remove ${textOf(p['name'])}?',
        message: 'Their join link stops working and they get a cancellation e-mail.',
        confirmLabel: 'Remove');
    if (!ok) return;
    await act('Removed.', () async {
      final params = {'room': widget.room, 'participant_id': p['id']};
      final r = await _s.run('webinars.removeParticipant', params, (c) => c.webinars.removeParticipant(params));
      if (mounted) setState(() => _people = listFrom(r, const ['participants']));
    });
  }

  DropdownButton<String> _roleMenu(String value, ValueChanged<String> onChanged) => DropdownButton<String>(
        value: webinarRoles.contains(value) ? value : 'participant',
        items: webinarRoles.map((r) => DropdownMenuItem(value: r, child: Text(r))).toList(),
        onChanged: (v) => onChanged(v ?? value),
      );

  DropdownButton<String> _destinationMenu(String value, ValueChanged<String> onChanged) => DropdownButton<String>(
        value: value == 'backstage' ? 'backstage' : 'main',
        items: const [
          DropdownMenuItem(value: 'main', child: Text('Main stage')),
          DropdownMenuItem(value: 'backstage', child: Text('Backstage')),
        ],
        onChanged: (v) => onChanged(v ?? value),
      );

  @override
  Widget build(BuildContext context) {
    if (loading) return const LoadingBlock();
    if (_notDeployed) {
      return const AppAlert(
        'Managing people on an existing webinar isn\'t available on this Meet Hour server yet. '
        'It arrives with the participants API (webinar/participants/*).',
        kind: AlertKind.info,
      );
    }
    return Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
      if (error != null) AppAlert(error!),
      AppCard(
        child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
          const AppCardTitle('Add a person'),
          const SizedBox(height: 12),
          TextField(controller: _name, decoration: const InputDecoration(labelText: 'Name')),
          const SizedBox(height: 12),
          TextField(controller: _email, keyboardType: TextInputType.emailAddress, decoration: const InputDecoration(labelText: 'E-mail (optional)')),
          const SizedBox(height: 8),
          Wrap(spacing: 16, crossAxisAlignment: WrapCrossAlignment.center, children: [
            Row(mainAxisSize: MainAxisSize.min, children: [const Text('Role  '), _roleMenu(_role, (v) => setState(() => _role = v))]),
            Row(mainAxisSize: MainAxisSize.min, children: [const Text('Starts in  '), _destinationMenu(_destination, (v) => setState(() => _destination = v))]),
            Row(mainAxisSize: MainAxisSize.min, children: [
              Checkbox(value: _notify, onChanged: (v) => setState(() => _notify = v ?? true)),
              const Text('Send them an invitation'),
            ]),
          ]),
          const SizedBox(height: 8),
          ElevatedButton(onPressed: _add, child: const Text('Add person')),
        ]),
      ),
      AppCard(
        padding: 0,
        child: Column(children: [
          if (_people.isEmpty) const EmptyState('Nobody has a role yet.', icon: Icons.groups_outlined),
          for (final p in _people) ...[
            Padding(
              padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 8),
              child: Wrap(
                spacing: 12,
                runSpacing: 4,
                crossAxisAlignment: WrapCrossAlignment.center,
                alignment: WrapAlignment.spaceBetween,
                children: [
                  ConstrainedBox(
                    constraints: const BoxConstraints(minWidth: 180),
                    child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                      Text(textOf(p['name']), style: const TextStyle(fontWeight: FontWeight.w500)),
                      Text(textOf(p['email'], ''), style: const TextStyle(color: AppColors.muted, fontSize: 13)),
                    ]),
                  ),
                  _roleMenu(textOf(p['role'], 'participant'), (v) => _update(p, role: v)),
                  _destinationMenu(textOf(p['initialDestination'] ?? p['initial_destination'], 'main'),
                      (v) => _update(p, destination: v)),
                  if (textOf(p['joinUrl'], '').isNotEmpty) CopyButton(textOf(p['joinUrl'], ''), label: 'Copy link'),
                  IconButton(
                    tooltip: 'Remove ${textOf(p['name'])}',
                    icon: const Icon(Icons.person_remove_outlined, color: AppColors.danger),
                    onPressed: () => _remove(p),
                  ),
                ],
              ),
            ),
            const Divider(height: 1),
          ],
        ]),
      ),
    ]);
  }
}
