import 'package:flutter/material.dart';

import 'package:MeetHourSDKTest/app.dart';
import 'package:MeetHourSDKTest/services/session.dart';
import 'package:MeetHourSDKTest/theme/app_theme.dart';
import 'package:MeetHourSDKTest/widgets/common.dart';

/// Kept for older code that ran `Homepage()`: the app now lives in [MeetHourExampleApp].
class Homepage extends StatelessWidget {
  const Homepage({super.key});

  @override
  Widget build(BuildContext context) => const MeetHourExampleApp();
}

class HomePage extends StatefulWidget {
  const HomePage({super.key, required this.onSelect});

  final ValueChanged<AppSection> onSelect;

  @override
  State<HomePage> createState() => _HomePageState();
}

class _HomePageState extends State<HomePage> {
  final _session = MeetHourSession.instance;
  Map<String, dynamic>? _dashboard;
  String? _dashboardError;
  bool _wasConnected = false;

  static const _steps = [
    'Sign up at meethour.io for the Developer plan or higher. There is a 28-day free trial.',
    'In the Meet Hour dashboard, open the Developers menu and copy your Client ID, Client Secret and API Key.',
    'Put them, with your email and password, in your token backend (for example the Node.js example\'s .env). They never go into this app.',
    'Enter the backend URL on the Settings screen (or build with --dart-define=MEETHOUR_BACKEND_URL=...) and tap “Connect”.',
  ];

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
    if (_session.isConnected && !_wasConnected) _loadDashboard();
    _wasConnected = _session.isConnected;
    if (mounted) setState(() {});
  }

  Future<void> _loadDashboard() async {
    try {
      final response = await _session.run('account.getDashboard', const {}, (c) => c.account.getDashboard());
      if (mounted) setState(() => _dashboard = response['data'] is Map ? Map<String, dynamic>.from(response['data']) : null);
    } catch (e) {
      if (mounted) setState(() => _dashboardError = MeetHourSession.describeError(e));
    }
  }

  Future<void> _connect() async {
    if (_session.backendUrl.isEmpty) {
      widget.onSelect(AppSection.settings);
      showMessage(context, 'Enter your token backend URL first.');
      return;
    }
    final ok = await _session.connect();
    if (mounted) showMessage(context, ok ? 'Connected.' : (_session.connectError ?? 'Could not connect.'));
  }

  @override
  Widget build(BuildContext context) {
    final hasToken = _session.isConnected;
    final summary = _dashboard?['summary_report'] is List && (_dashboard!['summary_report'] as List).isNotEmpty
        ? Map<String, dynamic>.from((_dashboard!['summary_report'] as List).first as Map)
        : const <String, dynamic>{};
    return AppPage(
      title: 'Welcome',
      subtitle: 'Connect your Meet Hour developer account, then schedule your first meeting.',
      sdkMethods: const ['account.getUserDetails', 'account.getDashboard'],
      onRefresh: hasToken ? _loadDashboard : null,
      children: [
        // Only real numbers: no tiles when the dashboard couldn't be loaded.
        if (hasToken && _dashboard != null)
          Wrap(
            spacing: 12,
            runSpacing: 12,
            children: [
              _StatTile(label: 'Upcoming meetings', value: textOf(summary['total_upcoming_meeting'], '0')),
              _StatTile(label: 'Contacts', value: textOf(_dashboard?['total_user_contacts'], '0')),
              _StatTile(label: 'Recordings', value: textOf(_dashboard?['total_user_recordings'], '0')),
            ],
          ),
        if (hasToken && _dashboard != null) const SizedBox(height: 16),
        if (_session.userDetailsError != null)
          AppAlert('Connected, but your account details could not be read: ${_session.userDetailsError}',
              kind: AlertKind.warning),
        if (_dashboardError != null) AppAlert('The dashboard could not be loaded: $_dashboardError'),
        AppCard(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              const AppCardTitle('Connect your developer account'),
              const SizedBox(height: 12),
              ..._steps.asMap().entries.map(
                    (entry) => Padding(
                      padding: const EdgeInsets.only(bottom: 10),
                      child: Row(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Container(
                            width: 24,
                            height: 24,
                            alignment: Alignment.center,
                            decoration: const BoxDecoration(color: AppColors.primarySoft, shape: BoxShape.circle),
                            child: Text(
                              '${entry.key + 1}',
                              style: const TextStyle(
                                  color: AppColors.primary, fontSize: 12, fontWeight: FontWeight.w700),
                            ),
                          ),
                          const SizedBox(width: 10),
                          Expanded(
                            child: Text(entry.value,
                                style: const TextStyle(fontSize: 14, height: 1.4, color: AppColors.text)),
                          ),
                        ],
                      ),
                    ),
                  ),
              if (_session.connectError != null) AppAlert(_session.connectError!),
              _TokenStatus(hasToken: hasToken, email: _session.userEmail),
              const SizedBox(height: 14),
              ElevatedButton(
                onPressed: _session.connecting ? null : _connect,
                child: _session.connecting
                    ? const SizedBox(
                        width: 20,
                        height: 20,
                        child: CircularProgressIndicator(strokeWidth: 2, color: Colors.white),
                      )
                    : Text(hasToken ? 'Reconnect' : 'Connect'),
              ),
              if (hasToken) ...[
                const SizedBox(height: 8),
                OutlinedButton(
                  onPressed: () => widget.onSelect(AppSection.schedule),
                  style: OutlinedButton.styleFrom(
                    minimumSize: const Size.fromHeight(48),
                    foregroundColor: AppColors.primary,
                    side: const BorderSide(color: AppColors.border),
                    shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(10)),
                  ),
                  child: const Text('Next: schedule a meeting'),
                ),
              ],
            ],
          ),
        ),
      ],
    );
  }
}

class _StatTile extends StatelessWidget {
  const _StatTile({required this.label, required this.value});

  final String label;
  final String value;

  @override
  Widget build(BuildContext context) => Container(
        width: 180,
        padding: const EdgeInsets.all(16),
        decoration: BoxDecoration(
          color: AppColors.card,
          borderRadius: BorderRadius.circular(14),
          border: Border.all(color: AppColors.border),
        ),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(label, style: const TextStyle(color: AppColors.muted, fontSize: 13)),
            const SizedBox(height: 4),
            Text(value, style: const TextStyle(color: AppColors.text, fontSize: 24, fontWeight: FontWeight.w700)),
          ],
        ),
      );
}

class _TokenStatus extends StatelessWidget {
  const _TokenStatus({required this.hasToken, this.email});

  final bool hasToken;
  final String? email;

  @override
  Widget build(BuildContext context) => Container(
        padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 7),
        decoration: BoxDecoration(
          color: hasToken ? AppColors.successSoft : AppColors.background,
          borderRadius: BorderRadius.circular(14),
        ),
        child: Row(
          mainAxisSize: MainAxisSize.min,
          children: [
            Container(
              width: 8,
              height: 8,
              margin: const EdgeInsets.only(right: 8),
              decoration: BoxDecoration(
                color: hasToken ? AppColors.success : AppColors.placeholder,
                shape: BoxShape.circle,
              ),
            ),
            Flexible(child: Text(
              hasToken ? 'Connected as ${email ?? 'your account'}' : 'Not connected',
              style: TextStyle(
                fontSize: 14,
                fontWeight: FontWeight.w600,
                color: hasToken ? AppColors.success : AppColors.muted,
              ),
            )),
          ],
        ),
      );
}
