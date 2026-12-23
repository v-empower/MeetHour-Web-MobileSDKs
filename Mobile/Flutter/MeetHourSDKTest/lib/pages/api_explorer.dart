import 'dart:convert';

import 'package:flutter/material.dart';
import 'package:meet_hour/meet_hour_api.dart';

import 'package:MeetHourSDKTest/services/session.dart';
import 'package:MeetHourSDKTest/theme/app_theme.dart';
import 'package:MeetHourSDKTest/widgets/common.dart';

/// API Explorer: any endpoint from the SDK's own table (`meetHourEndpoints`), called with `client.call(name, body)`.
class ApiExplorerPage extends StatefulWidget {
  const ApiExplorerPage({super.key});

  @override
  State<ApiExplorerPage> createState() => _ApiExplorerPageState();
}

class _ApiExplorerPageState extends State<ApiExplorerPage> {
  final _session = MeetHourSession.instance;
  late final Map<String, List<MeetHourEndpoint>> _modules = _group();
  late String _module = _modules.containsKey('meetings') ? 'meetings' : _modules.keys.first;
  late String _name = _modules[_module]!.any((e) => e.name == 'upcomingMeetings')
      ? 'upcomingMeetings'
      : _modules[_module]!.first.name;
  final _body = TextEditingController();
  bool _sending = false;
  ({bool ok, String status, String body})? _result;

  /// Signing in runs on the backend: the app never holds the client secret or the password.
  static const _backendOnly = {'login', 'refreshToken', 'forgotPassword'};

  static Map<String, List<MeetHourEndpoint>> _group() {
    final modules = <String, List<MeetHourEndpoint>>{};
    for (final e in meetHourEndpoints.values) {
      modules.putIfAbsent(e.module, () => <MeetHourEndpoint>[]).add(e);
    }
    return modules;
  }

  MeetHourEndpoint get _endpoint => meetHourEndpoints[_name]!;

  @override
  void initState() {
    super.initState();
    _prefill();
  }

  @override
  void dispose() {
    _body.dispose();
    super.dispose();
  }

  void _prefill() {
    _body.text = const JsonEncoder.withIndent('  ').convert({for (final k in _endpoint.required) k: ''});
    _result = null;
  }

  Future<void> _send() async {
    if (_backendOnly.contains(_name)) {
      showMessage(context, '$_name runs on the token backend (POST {backend}/token): the app never holds the client secret.');
      return;
    }
    Map<String, dynamic> params;
    try {
      final decoded = _body.text.trim().isEmpty ? <String, dynamic>{} : jsonDecode(_body.text);
      if (decoded is! Map) throw const FormatException('The body must be a JSON object.');
      params = Map<String, dynamic>.from(decoded);
    } on FormatException catch (e) {
      showMessage(context, 'The body is not valid JSON: ${e.message}');
      return;
    }
    setState(() => _sending = true);
    const pretty = JsonEncoder.withIndent('  ');
    try {
      final method = '${_endpoint.module}.$_name';
      final String body;
      if (_endpoint.response == 'text') {
        final text = await _session.run(method, params, (c) async => {'text': await c.callText(_name, params)});
        body = textOf(text['text'], '');
      } else {
        body = pretty.convert(await _session.run(method, params, (c) => c.call(_name, params)));
      }
      setState(() => _result = (ok: true, status: '200', body: body));
    } on MeetHourApiException catch (e) {
      setState(() => _result = (ok: false, status: '${e.status}', body: pretty.convert(e.body ?? {'message': e.message})));
    } catch (e) {
      setState(() => _result = (ok: false, status: 'error', body: MeetHourSession.describeError(e)));
    } finally {
      if (mounted) setState(() => _sending = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final e = _endpoint;
    return AppPage(
      icon: Icons.terminal,
      title: 'API Explorer',
      subtitle: 'Call any endpoint and see the raw request and response.',
      sdkMethods: const ['client.call(name, body) with the SDK endpoint table (meetHourEndpoints)'],
      children: [
        if (!_session.isConnected) const ConnectFirstCard(),
        AppCard(
          child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
            Wrap(spacing: 12, runSpacing: 12, children: [
              SizedBox(
                width: 220,
                child: DropdownButtonFormField<String>(
                  value: _module,
                  isExpanded: true,
                  decoration: const InputDecoration(labelText: 'Module'),
                  items: [for (final m in _modules.keys) DropdownMenuItem(value: m, child: Text(m))],
                  onChanged: (m) => setState(() {
                    _module = m ?? _module;
                    _name = _modules[_module]!.first.name;
                    _prefill();
                  }),
                ),
              ),
              SizedBox(
                width: 320,
                child: DropdownButtonFormField<String>(
                  value: _name,
                  isExpanded: true,
                  decoration: const InputDecoration(labelText: 'Endpoint'),
                  items: [
                    for (final x in _modules[_module]!) DropdownMenuItem(value: x.name, child: Text('$_module.${x.name}')),
                  ],
                  onChanged: (n) => setState(() {
                    _name = n ?? _name;
                    _prefill();
                  }),
                ),
              ),
            ]),
            const SizedBox(height: 12),
            SelectableText('${e.http} ${e.versioned ? '/api/$meetHourApiVersion/' : '/'}${e.path}',
                style: const TextStyle(fontFamily: 'monospace', color: AppColors.primary)),
            const SizedBox(height: 4),
            Text(e.optional.isEmpty ? 'No optional fields.' : 'Optional: ${e.optional.join(', ')}',
                style: const TextStyle(color: AppColors.muted, fontSize: 13)),
            const SizedBox(height: 12),
            TextField(
              controller: _body,
              minLines: 6,
              maxLines: 14,
              style: const TextStyle(fontFamily: 'monospace', fontSize: 13),
              decoration: const InputDecoration(labelText: 'JSON body', alignLabelWithHint: true),
            ),
            const SizedBox(height: 12),
            ElevatedButton(
              onPressed: !_session.isConnected || _sending ? null : _send,
              child: Text(_sending ? 'Sending…' : 'Send'),
            ),
          ]),
        ),
        if (_result != null)
          AppCard(
            child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
              Row(children: [
                const AppCardTitle('Response'),
                const SizedBox(width: 8),
                _result!.ok
                    ? StatusBadge(_result!.status, color: AppColors.success, background: AppColors.successSoft)
                    : StatusBadge(_result!.status, color: AppColors.danger, background: AppColors.dangerSoft),
              ]),
              const SizedBox(height: 8),
              CodeBlock(_result!.body),
            ]),
          ),
      ],
    );
  }
}
