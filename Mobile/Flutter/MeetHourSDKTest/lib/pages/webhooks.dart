import 'dart:convert';

import 'package:flutter/material.dart';

import 'package:MeetHourSDKTest/services/session.dart';
import 'package:MeetHourSDKTest/services/token_backend.dart';
import 'package:MeetHourSDKTest/theme/app_theme.dart';
import 'package:MeetHourSDKTest/widgets/common.dart';

/// Webhooks: a phone (or a browser) can't receive webhooks, so the token backend receives and verifies them; this
/// screen shows its receiver URL and the events it stored (`GET {backend}/webhooks/events`).
class WebhooksPage extends StatefulWidget {
  const WebhooksPage({super.key});

  @override
  State<WebhooksPage> createState() => _WebhooksPageState();
}

class _WebhooksPageState extends State<WebhooksPage> {
  final _session = MeetHourSession.instance;
  List<Map<String, dynamic>> _events = [];
  bool _loading = false;
  String? _error;

  TokenBackend get _backend => _session.tokenBackend;

  @override
  void initState() {
    super.initState();
    if (_session.backendUrl.isNotEmpty) _load();
  }

  Future<void> _load() async {
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      final events = await _backend.fetchWebhookEvents();
      if (mounted) setState(() => _events = events);
    } catch (e) {
      if (mounted) setState(() => _error = '$e');
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  static Widget _signature(Map<String, dynamic> e) {
    final s = textOf(e['signature'], e['verified'] == true ? 'valid' : 'missing');
    if (e['verified'] == true || s == 'valid') {
      return StatusBadge(s, color: AppColors.success, background: AppColors.successSoft);
    }
    if (s == 'invalid') return StatusBadge(s, color: AppColors.danger, background: AppColors.dangerSoft);
    return StatusBadge(s, color: AppColors.muted, background: AppColors.divider);
  }

  @override
  Widget build(BuildContext context) {
    final url = _backend.webhookReceiverUrl;
    return AppPage(
      icon: Icons.webhook_outlined,
      title: 'Webhooks',
      subtitle: 'Events Meet Hour sends to this example.',
      sdkMethods: const ['GET {backend}/webhooks/events (the backend verifies them with webhooks.verifySignature)'],
      onRefresh: _session.backendUrl.isEmpty ? null : _load,
      children: [
        AppCard(
          child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
            const AppCardTitle('Receiver'),
            const SizedBox(height: 6),
            const Text(
              "A phone can't receive webhooks, so your token backend does it and checks the X-Signature header. "
              'Paste its URL in the Meet Hour portal under Developers > Webhook Setup:',
              style: TextStyle(color: AppColors.muted, height: 1.4),
            ),
            const SizedBox(height: 10),
            if (url.isEmpty)
              const AppAlert('Set the token backend URL on the Settings screen first.', kind: AlertKind.info)
            else
              Row(children: [
                Expanded(child: SelectableText(url, style: const TextStyle(fontFamily: 'monospace'))),
                CopyButton(url),
              ]),
            const SizedBox(height: 8),
            Align(
              alignment: Alignment.centerLeft,
              child: OutlinedButton.icon(
                onPressed: url.isEmpty ? null : _load,
                icon: const Icon(Icons.refresh, size: 18),
                label: const Text('Refresh'),
              ),
            ),
          ]),
        ),
        if (_error != null) AppAlert(_error!),
        AppCard(
          padding: 0,
          child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
            Padding(
              padding: const EdgeInsets.fromLTRB(16, 16, 16, 4),
              child: AppCardTitle('Last ${_events.length} events'),
            ),
            if (_loading && _events.isEmpty) const LoadingBlock(),
            if (!_loading && _events.isEmpty && _error == null)
              const EmptyState('No events yet. Join or leave a meeting, or save a recording, to get one.',
                  icon: Icons.webhook_outlined),
            for (final e in _events) ...[
              ExpansionTile(
                title: Text(textOf(e['type']), style: const TextStyle(fontWeight: FontWeight.w600)),
                subtitle: Text('${formatWhen(e['receivedAt'])} · ${textOf(e['id'], '')}'),
                trailing: _signature(e),
                childrenPadding: const EdgeInsets.fromLTRB(16, 0, 16, 16),
                children: [CodeBlock(const JsonEncoder.withIndent('  ').convert(e['payload']))],
              ),
              const Divider(height: 1),
            ],
          ]),
        ),
      ],
    );
  }
}
