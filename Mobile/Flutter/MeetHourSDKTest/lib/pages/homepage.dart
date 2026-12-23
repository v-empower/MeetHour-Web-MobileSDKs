import 'package:flutter/material.dart';

import 'package:MeetHourSDKTest/app.dart';
import 'package:MeetHourSDKTest/services/session.dart';
import 'package:MeetHourSDKTest/theme/app_theme.dart';
import 'package:MeetHourSDKTest/widgets/brand.dart';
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
  Map<String, dynamic>? _next;
  String? _dashboardError;
  bool _wasConnected = false;

  static const _steps = [
    'Sign up at meethour.io for the Developer plan or higher. The free trial is 2 days without a card, or 5 days if you add a card.',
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

  /// The next upcoming meeting, for the "Next meeting" card.
  Future<void> _loadNext() async {
    try {
      const params = {'limit': 1, 'page': 1};
      final r = await _session.run('meetings.upcomingMeetings', params, (c) => c.meetings.upcomingMeetings(params));
      final list = listFrom(r, const ['meetings']);
      if (mounted) setState(() => _next = list.isEmpty ? null : list.first);
    } catch (_) {
      // The card is optional: the Meetings screen shows the error.
    }
  }

  Future<void> _loadDashboard() async {
    _loadNext();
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
        icon: Icons.home_outlined,
      title: 'Welcome',
      subtitle: 'Connect your Meet Hour developer account, then schedule your first meeting.',
      sdkMethods: const ['account.getUserDetails', 'account.getDashboard'],
      onRefresh: hasToken ? _loadDashboard : null,
      children: [
        if (hasToken && _next != null) _NextMeetingCard(meeting: _next!, onOpen: () => widget.onSelect(AppSection.meetings)),
        if (hasToken)
          // Tiles size to their text (no fixed aspect ratio), two or four a row.
          LayoutBuilder(builder: (context, box) {
            final cols = box.maxWidth >= 700 ? 4 : 2;
            final width = (box.maxWidth - 10 * (cols - 1)) / cols;
            return Wrap(spacing: 10, runSpacing: 10, children: [
              for (final tile in <Widget>[
              _QuickAction('Schedule', 'Now or later', Icons.add, AppColors.light, AppColors.deep,
                  () => widget.onSelect(AppSection.schedule)),
              _QuickAction('Join', 'ID or link', Icons.video_call_outlined, AppColors.successSoft, AppColors.success,
                  () => widget.onSelect(AppSection.join)),
              _QuickAction('Contacts', 'People to invite', Icons.people_outline, AppColors.warningSoft, AppColors.warning,
                  () => widget.onSelect(AppSection.contacts)),
              _QuickAction('Webinars', 'Role links', Icons.podcasts_outlined, AppColors.violetSoft, AppColors.violet,
                  () => widget.onSelect(AppSection.webinars)),
              ])
                SizedBox(width: width, child: tile),
            ]);
          }),
        if (hasToken) const SizedBox(height: 16),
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

class _NextMeetingCard extends StatelessWidget {
  const _NextMeetingCard({required this.meeting, required this.onOpen});

  final Map<String, dynamic> meeting;
  final VoidCallback onOpen;

  @override
  Widget build(BuildContext context) {
    final id = textOf(meeting['meeting_id'], '');
    return AppCard(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          const Text('NEXT MEETING',
              style: TextStyle(fontSize: 12, letterSpacing: .4, fontWeight: FontWeight.w500, color: AppColors.muted)),
          const SizedBox(height: 6),
          Text(textOf(meeting['topic'], 'Untitled meeting'),
              style: const TextStyle(fontSize: 17, fontWeight: FontWeight.w700, color: AppColors.text)),
          const SizedBox(height: 2),
          Text('${formatWhen(meeting['meeting_at'] ?? meeting['start_time'])} · ${formatDuration(meeting['duration'])}',
              style: const TextStyle(color: AppColors.muted)),
          const SizedBox(height: 12),
          Row(children: [
            Expanded(
              child: ElevatedButton(
                onPressed: () => MeetHourSession.instance.requestJoin(JoinRequest(id)),
                child: const Text('Join now'),
              ),
            ),
            const SizedBox(width: 8),
            OutlinedButton(
              onPressed: onOpen,
              style: OutlinedButton.styleFrom(minimumSize: const Size(96, 48)),
              child: const Text('All meetings'),
            ),
          ]),
        ],
      ),
    );
  }
}

class _QuickAction extends StatelessWidget {
  const _QuickAction(this.label, this.hint, this.icon, this.background, this.foreground, this.onTap);

  final String label;
  final String hint;
  final IconData icon;
  final Color background;
  final Color foreground;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) => Material(
        color: AppColors.card,
        borderRadius: BorderRadius.circular(14),
        child: InkWell(
          borderRadius: BorderRadius.circular(14),
          onTap: onTap,
          child: Padding(
            padding: const EdgeInsets.all(12),
            child: Row(children: [
              IconChip(icon, background: background, foreground: foreground),
              const SizedBox(width: 10),
              Expanded(
                child: Column(
                  mainAxisAlignment: MainAxisAlignment.center,
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(label, style: const TextStyle(fontWeight: FontWeight.w500, color: AppColors.text)),
                    Text(hint, style: const TextStyle(fontSize: 12, color: AppColors.muted)),
                  ],
                ),
              ),
            ]),
          ),
        ),
      );
}
