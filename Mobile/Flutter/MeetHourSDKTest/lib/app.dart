import 'package:flutter/material.dart';

import 'package:MeetHourSDKTest/pages/contacts.dart';
import 'package:MeetHourSDKTest/pages/homepage.dart';
import 'package:MeetHourSDKTest/pages/joinmeeting.dart';
import 'package:MeetHourSDKTest/pages/meetings.dart';
import 'package:MeetHourSDKTest/pages/recordings.dart';
import 'package:MeetHourSDKTest/pages/schedulemeeting.dart';
import 'package:MeetHourSDKTest/pages/settings.dart';
import 'package:MeetHourSDKTest/pages/webinars.dart';
import 'package:MeetHourSDKTest/services/session.dart';
import 'package:MeetHourSDKTest/theme/app_theme.dart';

/// Screens of the example, in the order of the web examples' sidebar (Web/_shared/PAGES.md).
enum AppSection {
  home('Home', Icons.home_outlined, 'Start'),
  settings('Settings', Icons.settings_outlined, 'Start'),
  meetings('Meetings', Icons.event_note_outlined, 'Meetings'),
  schedule('Schedule', Icons.add_circle_outline, 'Meetings'),
  join('Join', Icons.video_call_outlined, 'Meetings'),
  contacts('Contacts', Icons.people_outline, 'People'),
  recordings('Recordings', Icons.video_library_outlined, 'Content'),
  webinars('Webinars', Icons.podcasts_outlined, 'Webinars');

  const AppSection(this.label, this.icon, this.group);

  final String label;
  final IconData icon;
  final String group;
}

/// The whole example app. The Flutter mobile and Flutter web examples both run this widget.
class MeetHourExampleApp extends StatelessWidget {
  const MeetHourExampleApp({super.key, this.stackLabel = 'Flutter', this.logoPackage});

  /// Shown under the logo, e.g. "Meet Hour · Flutter".
  final String stackLabel;

  /// Package that bundles assets/MeetHour_logo.png, when this app is used as a dependency (Flutter web example).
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
          case AppSection.webinars:
            return const WebinarsPage();
        }
      });

  Widget get _logo => Image.asset(
        'assets/MeetHour_logo.png',
        package: widget.logoPackage,
        width: 133,
        height: 30,
        fit: BoxFit.contain,
        semanticLabel: 'Meet Hour',
      );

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
        body: Row(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            _Sidebar(stackLabel: widget.stackLabel, logo: _logo, selected: _section, onSelect: select),
            Expanded(
              child: Column(
                children: [
                  _TopBar(title: _section.label),
                  Expanded(child: body),
                ],
              ),
            ),
          ],
        ),
      );
    }
    final bottomIndex = _bottomSections.indexOf(_section);
    return Scaffold(
      body: SafeArea(
        bottom: false,
        child: Column(
          children: [
            Container(
              padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 12),
              decoration: const BoxDecoration(
                color: AppColors.card,
                border: Border(bottom: BorderSide(color: AppColors.border, width: 0.7)),
              ),
              child: Row(
                children: [
                  ClipRRect(borderRadius: BorderRadius.circular(6), child: _logo),
                  const Spacer(),
                  const _ConnectionBadge(compact: true),
                ],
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
    final section = await showModalBottomSheet<AppSection>(
      context: context,
      showDragHandle: true,
      builder: (sheetContext) => SafeArea(
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            for (final s in AppSection.values.where((s) => !_bottomSections.contains(s)))
              ListTile(
                leading: Icon(s.icon, color: AppColors.primary),
                title: Text(s.label),
                selected: s == _section,
                onTap: () => Navigator.of(sheetContext).pop(s),
              ),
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
        padding: const EdgeInsets.fromLTRB(12, 16, 12, 16),
        children: [
          Container(
            padding: const EdgeInsets.all(8),
            decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(8)),
            alignment: Alignment.centerLeft,
            child: logo,
          ),
          Padding(
            padding: const EdgeInsets.fromLTRB(8, 8, 8, 8),
            child: Text('Meet Hour · $stackLabel',
                style: const TextStyle(color: AppColors.sidebarText, fontSize: 12)),
          ),
          for (final entry in groups.entries) ...[
            Padding(
              padding: const EdgeInsets.fromLTRB(10, 14, 10, 4),
              child: Text(entry.key.toUpperCase(),
                  style: const TextStyle(color: AppColors.muted, fontSize: 11, letterSpacing: .8)),
            ),
            for (final s in entry.value)
              Padding(
                padding: const EdgeInsets.symmetric(vertical: 1),
                child: Material(
                  color: s == selected ? AppColors.sidebarActive : Colors.transparent,
                  borderRadius: BorderRadius.circular(8),
                  child: ListTile(
                    dense: true,
                    selected: s == selected,
                    shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(8)),
                    leading: Icon(s.icon, size: 20, color: s == selected ? Colors.white : AppColors.sidebarText),
                    title: Text(s.label,
                        style: TextStyle(
                            color: s == selected ? Colors.white : AppColors.sidebarText,
                            fontWeight: s == selected ? FontWeight.w600 : FontWeight.w400)),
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
        padding: const EdgeInsets.symmetric(horizontal: 20),
        decoration: const BoxDecoration(
          color: AppColors.card,
          border: Border(bottom: BorderSide(color: AppColors.border)),
        ),
        child: Row(
          children: [
            Text(title, style: const TextStyle(fontSize: 17, fontWeight: FontWeight.w600, color: AppColors.text)),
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
