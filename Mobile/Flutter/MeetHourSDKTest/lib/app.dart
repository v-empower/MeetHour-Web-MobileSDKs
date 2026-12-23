import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import 'package:MeetHourSDKTest/pages/analytics.dart';
import 'package:MeetHourSDKTest/pages/api_explorer.dart';
import 'package:MeetHourSDKTest/pages/contacts.dart';
import 'package:MeetHourSDKTest/pages/hosts.dart';
import 'package:MeetHourSDKTest/pages/homepage.dart';
import 'package:MeetHourSDKTest/pages/joinmeeting.dart';
import 'package:MeetHourSDKTest/pages/meetings.dart';
import 'package:MeetHourSDKTest/pages/notifications.dart';
import 'package:MeetHourSDKTest/pages/recordings.dart';
import 'package:MeetHourSDKTest/pages/schedulemeeting.dart';
import 'package:MeetHourSDKTest/pages/settings.dart';
import 'package:MeetHourSDKTest/pages/subscription.dart';
import 'package:MeetHourSDKTest/pages/transcriptions.dart';
import 'package:MeetHourSDKTest/pages/webhooks.dart';
import 'package:MeetHourSDKTest/pages/webinars.dart';
import 'package:MeetHourSDKTest/services/session.dart';
import 'package:MeetHourSDKTest/theme/app_theme.dart';
import 'package:MeetHourSDKTest/widgets/brand.dart';

/// Screens of the example, in the order of the web examples' sidebar (Web/_shared/PAGES.md).
enum AppSection {
  home('Home', Icons.home_outlined, 'Start'),
  settings('Settings', Icons.settings_outlined, 'Start'),
  meetings('Meetings', Icons.event_note_outlined, 'Meetings'),
  schedule('Schedule', Icons.add_circle_outline, 'Meetings'),
  join('Join', Icons.video_call_outlined, 'Meetings'),
  contacts('Contacts', Icons.people_outline, 'People'),
  hosts('Hosts', Icons.badge_outlined, 'People'),
  recordings('Recordings', Icons.video_library_outlined, 'Content'),
  transcriptions('Transcriptions', Icons.subtitles_outlined, 'Content'),
  analytics('Analytics', Icons.insights_outlined, 'Insights'),
  webinars('Webinars', Icons.podcasts_outlined, 'Webinars'),
  subscription('Subscription', Icons.workspace_premium_outlined, 'Account'),
  notifications('Notifications', Icons.notifications_none, 'Account'),
  webhooks('Webhooks', Icons.webhook_outlined, 'Developer'),
  explorer('API Explorer', Icons.terminal, 'Developer');

  const AppSection(this.label, this.icon, this.group);

  final String label;
  final IconData icon;
  final String group;
}

/// The whole example app. The Flutter mobile and Flutter web examples both run this widget.
class MeetHourExampleApp extends StatelessWidget {
  const MeetHourExampleApp({super.key, this.stackLabel = 'Flutter', this.logoPackage});

  /// Shown under the logo, e.g. "SDK example · Flutter".
  final String stackLabel;

  /// Package that bundles assets/meethour_logo.svg, when this app is used as a dependency (Flutter web example).
  final String? logoPackage;

  @override
  Widget build(BuildContext context) => MaterialApp(
        title: 'Meet Hour · $stackLabel',
        debugShowCheckedModeBanner: false,
        theme: appTheme,
        home: AppShell(stackLabel: stackLabel, logoPackage: logoPackage),
      );
}

class AppShell extends StatefulWidget {
  const AppShell({super.key, required this.stackLabel, this.logoPackage});

  final String stackLabel;
  final String? logoPackage;

  /// Width from which the sidebar replaces the bottom bar.
  static const double wideBreakpoint = 900;

  @override
  State<AppShell> createState() => AppShellState();
}

class AppShellState extends State<AppShell> {
  final _session = MeetHourSession.instance;
  final _joinKey = GlobalKey<MeetingState>();
  final _scheduleKey = GlobalKey<MyCustomFormState>();
  final Map<AppSection, Widget> _built = <AppSection, Widget>{};
  AppSection _section = AppSection.home;

  static const _bottomSections = [AppSection.home, AppSection.meetings, AppSection.schedule, AppSection.join];

  @override
  void initState() {
    super.initState();
    _session.addListener(_onSession);
    _session.restore();
  }

  @override
  void dispose() {
    _session.removeListener(_onSession);
    super.dispose();
  }

  void _onSession() {
    if (_session.pendingJoin != null && _section != AppSection.join) {
      select(AppSection.join);
    }
  }

  void select(AppSection section) {
    setState(() => _section = section);
  }

  void _openMeetingInJoin(String meetingId) {
    _session.requestJoin(JoinRequest(meetingId));
  }

  Widget _page(AppSection section) => _built.putIfAbsent(section, () {
        switch (section) {
          case AppSection.home:
            return HomePage(onSelect: select);
          case AppSection.settings:
            return const SettingsPage();
          case AppSection.meetings:
            return MeetingsPage(onSchedule: () => select(AppSection.schedule));
          case AppSection.schedule:
            return MyCustomForm(
              key: _scheduleKey,
              onNavigateJoin: _openMeetingInJoin,
              onNavigateHome: () => select(AppSection.home),
            );
          case AppSection.join:
            return Meeting(key: _joinKey, onNavigateHome: () => select(AppSection.home));
          case AppSection.contacts:
            return const ContactsPage();
          case AppSection.recordings:
            return const RecordingsPage();
          case AppSection.hosts:
            return const HostsPage();
          case AppSection.transcriptions:
            return const TranscriptionsPage();
          case AppSection.analytics:
            return const AnalyticsPage();
          case AppSection.webinars:
            return const WebinarsPage();
          case AppSection.subscription:
            return const SubscriptionPage();
          case AppSection.notifications:
            return const NotificationsPage();
          case AppSection.webhooks:
            return const WebhooksPage();
          case AppSection.explorer:
            return const ApiExplorerPage();
        }
      });

  Widget _logo({bool white = false, double height = 26}) =>
      MeetHourLogo(white: white, height: height, package: widget.logoPackage);

  @override
  Widget build(BuildContext context) {
    final wide = MediaQuery.sizeOf(context).width >= AppShell.wideBreakpoint;
    final body = IndexedStack(
      index: AppSection.values.indexOf(_section),
      children: [
        for (final s in AppSection.values) _built.containsKey(s) || s == _section ? _page(s) : const SizedBox.shrink(),
      ],
    );
    if (wide) {
      return Scaffold(
        backgroundColor: AppColors.sidebar,
        body: Row(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            _Sidebar(stackLabel: widget.stackLabel, logo: _logo(white: true), selected: _section, onSelect: select),
            // The content sits in a rounded light panel inside the blue shell, as on the Meet Hour dashboard.
            Expanded(
              child: Container(
                margin: const EdgeInsets.fromLTRB(0, 12, 12, 12),
                clipBehavior: Clip.antiAlias,
                decoration: BoxDecoration(color: AppColors.background, borderRadius: BorderRadius.circular(24)),
                child: Column(
                  children: [
                    _TopBar(title: _section.label),
                    Expanded(child: body),
                  ],
                ),
              ),
            ),
          ],
        ),
      );
    }
    final bottomIndex = _bottomSections.indexOf(_section);
    return Scaffold(
      // The blue header runs under the status bar (white status bar icons), as in the design.
      body: AnnotatedRegion<SystemUiOverlayStyle>(
        value: SystemUiOverlayStyle.light,
        child: Column(
          children: [
            Container(
              color: AppColors.primary,
              child: SafeArea(
                bottom: false,
                child: Padding(
                  padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 12),
                  child: Row(
                    children: [
                      _logo(white: true, height: 24),
                      const Spacer(),
                      const _ConnectionBadge(compact: true),
                    ],
                  ),
                ),
              ),
            ),
            Expanded(child: body),
          ],
        ),
      ),
      bottomNavigationBar: NavigationBar(
        backgroundColor: AppColors.card,
        indicatorColor: AppColors.primarySoft,
        selectedIndex: bottomIndex < 0 ? _bottomSections.length : bottomIndex,
        onDestinationSelected: (i) {
          if (i < _bottomSections.length) {
            select(_bottomSections[i]);
          } else {
            _openMore(context);
          }
        },
        destinations: [
          for (final s in _bottomSections) NavigationDestination(icon: Icon(s.icon), label: s.label),
          const NavigationDestination(icon: Icon(Icons.more_horiz), label: 'More'),
        ],
      ),
    );
  }

  Future<void> _openMore(BuildContext context) async {
    // Grouped like the sidebar, and scrollable: with every web page there are more entries than fit on a phone.
    final groups = <String, List<AppSection>>{};
    for (final s in AppSection.values.where((s) => !_bottomSections.contains(s))) {
      groups.putIfAbsent(s.group, () => <AppSection>[]).add(s);
    }
    final section = await showModalBottomSheet<AppSection>(
      context: context,
      showDragHandle: true,
      isScrollControlled: true,
      constraints: BoxConstraints(maxHeight: MediaQuery.sizeOf(context).height * 0.85),
      builder: (sheetContext) => SafeArea(
        child: ListView(
          shrinkWrap: true,
          padding: const EdgeInsets.only(bottom: 8),
          children: [
            for (final entry in groups.entries) ...[
              Padding(
                padding: const EdgeInsets.fromLTRB(20, 10, 20, 2),
                child: Text(entry.key.toUpperCase(),
                    style: const TextStyle(
                        color: AppColors.muted, fontSize: 12, fontWeight: FontWeight.w700, letterSpacing: 0.8)),
              ),
              for (final s in entry.value)
                ListTile(
                  leading: Icon(s.icon, color: AppColors.primary),
                  title: Text(s.label),
                  selected: s == _section,
                  onTap: () => Navigator.of(sheetContext).pop(s),
                ),
            ],
          ],
        ),
      ),
    );
    if (section != null) select(section);
  }
}

class _Sidebar extends StatelessWidget {
  const _Sidebar({required this.stackLabel, required this.logo, required this.selected, required this.onSelect});

  final String stackLabel;
  final Widget logo;
  final AppSection selected;
  final ValueChanged<AppSection> onSelect;

  @override
  Widget build(BuildContext context) {
    final groups = <String, List<AppSection>>{};
    for (final s in AppSection.values) {
      groups.putIfAbsent(s.group, () => <AppSection>[]).add(s);
    }
    return Container(
      width: 248,
      color: AppColors.sidebar,
      child: ListView(
        padding: const EdgeInsets.fromLTRB(14, 24, 14, 16),
        children: [
          Padding(padding: const EdgeInsets.fromLTRB(10, 4, 10, 6), child: Align(alignment: Alignment.centerLeft, child: logo)),
          Padding(
            padding: const EdgeInsets.fromLTRB(10, 0, 10, 12),
            child: Text('SDK example · $stackLabel', style: const TextStyle(color: Color(0xDDFFFFFF), fontSize: 12)),
          ),
          for (final entry in groups.entries) ...[
            Padding(
              padding: const EdgeInsets.fromLTRB(12, 14, 12, 4),
              child: Text(entry.key.toUpperCase(),
                  style: const TextStyle(color: Color(0xCCFFFFFF), fontSize: 11, letterSpacing: 1)),
            ),
            for (final s in entry.value)
              Padding(
                padding: const EdgeInsets.symmetric(vertical: 1),
                // The current page is a white pill with blue text, as on the Meet Hour dashboard.
                child: Material(
                  color: s == selected ? AppColors.sidebarActive : Colors.transparent,
                  borderRadius: BorderRadius.circular(10),
                  child: ListTile(
                    dense: true,
                    selected: s == selected,
                    shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(10)),
                    leading: Icon(s.icon, size: 20, color: s == selected ? AppColors.primary : AppColors.sidebarText),
                    title: Text(s.label,
                        style: TextStyle(
                            fontSize: 15,
                            color: s == selected ? AppColors.primary : AppColors.sidebarText,
                            fontWeight: s == selected ? FontWeight.w500 : FontWeight.w400)),
                    onTap: () => onSelect(s),
                  ),
                ),
              ),
          ],
        ],
      ),
    );
  }
}

class _TopBar extends StatelessWidget {
  const _TopBar({required this.title});

  final String title;

  @override
  Widget build(BuildContext context) => Container(
        height: 60,
        padding: const EdgeInsets.fromLTRB(24, 8, 24, 0),
        child: Row(
          children: [
            // Breadcrumb, as on the dashboard.
            const Text('Meet Hour  ›  ', style: TextStyle(fontSize: 14, color: AppColors.muted)),
            Text(title, style: const TextStyle(fontSize: 14, fontWeight: FontWeight.w500, color: AppColors.text)),
            const Spacer(),
            const _ConnectionBadge(),
          ],
        ),
      );
}

class _ConnectionBadge extends StatelessWidget {
  const _ConnectionBadge({this.compact = false});

  final bool compact;

  @override
  Widget build(BuildContext context) => ListenableBuilder(
        listenable: MeetHourSession.instance,
        builder: (context, _) {
          final session = MeetHourSession.instance;
          final connected = session.isConnected;
          final label = connected
              ? (compact ? 'Connected' : 'Connected as ${session.userEmail ?? 'your account'}')
              : (session.connecting ? 'Connecting…' : 'Not connected');
          return Container(
            constraints: const BoxConstraints(maxWidth: 320),
            padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 5),
            decoration: BoxDecoration(
              color: connected ? AppColors.successSoft : AppColors.background,
              borderRadius: BorderRadius.circular(999),
            ),
            child: Row(
              mainAxisSize: MainAxisSize.min,
              children: [
                Container(
                  width: 8,
                  height: 8,
                  margin: const EdgeInsets.only(right: 6),
                  decoration: BoxDecoration(
                    color: connected ? AppColors.success : AppColors.placeholder,
                    shape: BoxShape.circle,
                  ),
                ),
                Flexible(
                  child: Text(label,
                      overflow: TextOverflow.ellipsis,
                      style: TextStyle(
                          fontSize: 13,
                          fontWeight: FontWeight.w600,
                          color: connected ? AppColors.success : AppColors.muted)),
                ),
              ],
            ),
          );
        },
      );
}
