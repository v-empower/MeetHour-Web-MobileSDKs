import 'package:flutter/material.dart';
import 'package:meet_hour/meet_hour.dart';
import 'package:meet_hour/types/login_type.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'package:MeetHourSDKTest/constants/index.dart';
import 'package:MeetHourSDKTest/pages/joinmeeting.dart';
import 'package:MeetHourSDKTest/pages/schedulemeeting.dart';
import 'package:MeetHourSDKTest/theme/app_theme.dart';

class Homepage extends StatelessWidget {
  const Homepage({super.key});

  @override
  Widget build(BuildContext context) => MaterialApp(
        debugShowCheckedModeBanner: false,
        theme: appTheme,
        home: const _AppShell(),
      );
}

class _AppShell extends StatefulWidget {
  const _AppShell();

  @override
  State<_AppShell> createState() => _AppShellState();
}

class _AppShellState extends State<_AppShell> {
  int _selectedIndex = 0;
  final _scheduleKey = GlobalKey<MyCustomFormState>();
  final _joinKey = GlobalKey<MeetingState>();
  final List<Widget?> _pages = List<Widget?>.filled(3, null);

  @override
  void initState() {
    super.initState();
    _pages[0] = HomePage(
      onSelectTab: _selectTab,
      onTokenReceived: _refreshScheduleToken,
    );
  }

  void _refreshScheduleToken() {
    _scheduleKey.currentState?.refreshTokenStatus();
    _joinKey.currentState?.refreshTokenStatus();
  }

  void _openCreatedMeeting(String meetingId) {
    _selectTab(2);
    WidgetsBinding.instance.addPostFrameCallback((_) {
      _joinKey.currentState?.loadMeetingId(meetingId);
    });
  }

  void _selectTab(int index) {
    if (index < 0 || index >= _pages.length) return;
    setState(() {
      _selectedIndex = index;
      if (_pages[index] == null) {
        if (index == 0) {
          _pages[index] = HomePage(
            onSelectTab: _selectTab,
            onTokenReceived: _refreshScheduleToken,
          );
        } else if (index == 1) {
          _pages[index] = MyCustomForm(
            key: _scheduleKey,
            onNavigateJoin: _openCreatedMeeting,
            onNavigateHome: () => _selectTab(0),
          );
        } else {
          _pages[index] = Meeting(
            key: _joinKey,
            onNavigateHome: () => _selectTab(0),
          );
        }
      }
    });
  }

  @override
  Widget build(BuildContext context) => Scaffold(
        body: SafeArea(
          bottom: false,
          child: Column(
            children: [
              Container(
                padding:
                    const EdgeInsets.symmetric(horizontal: 16, vertical: 12),
                decoration: const BoxDecoration(
                  color: AppColors.card,
                  border: Border(
                    bottom: BorderSide(color: AppColors.border, width: 0.7),
                  ),
                ),
                child: Row(
                  mainAxisAlignment: MainAxisAlignment.spaceBetween,
                  children: [
                    ClipRRect(
                    borderRadius: BorderRadius.circular(6),
                    child: Image.asset(
                      'assets/MeetHour_logo.png',
                      width: 133,
                      height: 30,
                      fit: BoxFit.contain,
                      semanticLabel: 'Meet Hour',
                    ),
                    ),
                    const Text(
                      'Flutter SDK example',
                      style: TextStyle(fontSize: 13, color: AppColors.muted),
                    ),
                  ],
                ),
              ),
              Expanded(
                child: IndexedStack(
                  index: _selectedIndex,
                  children: List<Widget>.generate(
                    _pages.length,
                    (index) => _pages[index] ?? const SizedBox.shrink(),
                  ),
                ),
              ),
            ],
          ),
        ),
        bottomNavigationBar: SafeArea(
          top: false,
          child: Container(
            padding: const EdgeInsets.fromLTRB(10, 8, 10, 8),
            decoration: const BoxDecoration(
              color: AppColors.card,
              border: Border(top: BorderSide(color: AppColors.border)),
            ),
            child: Row(
              children: [
                _TabButton(
                  label: 'Home',
                  selected: _selectedIndex == 0,
                  onPressed: () => _selectTab(0),
                ),
                _TabButton(
                  label: 'Schedule',
                  selected: _selectedIndex == 1,
                  onPressed: () => _selectTab(1),
                ),
                _TabButton(
                  label: 'Join',
                  selected: _selectedIndex == 2,
                  onPressed: () => _selectTab(2),
                ),
              ],
            ),
          ),
        ),
      );
}

class _TabButton extends StatelessWidget {
  const _TabButton({
    required this.label,
    required this.selected,
    required this.onPressed,
  });

  final String label;
  final bool selected;
  final VoidCallback onPressed;

  @override
  Widget build(BuildContext context) => Expanded(
        child: Padding(
          padding: const EdgeInsets.symmetric(horizontal: 6),
          child: TextButton(
            onPressed: onPressed,
            style: TextButton.styleFrom(
              minimumSize: const Size.fromHeight(44),
              backgroundColor:
                  selected ? AppColors.primarySoft : Colors.transparent,
              foregroundColor: selected ? AppColors.primary : AppColors.muted,
              shape: RoundedRectangleBorder(
                borderRadius: BorderRadius.circular(12),
              ),
            ),
            child: Text(
              label,
              style: const TextStyle(fontSize: 15, fontWeight: FontWeight.w600),
            ),
          ),
        ),
      );
}

class HomePage extends StatefulWidget {
  const HomePage({
    super.key,
    required this.onSelectTab,
    required this.onTokenReceived,
  });

  final ValueChanged<int> onSelectTab;
  final VoidCallback onTokenReceived;

  @override
  State<HomePage> createState() => _HomePageState();
}

class _HomePageState extends State<HomePage> {
  bool _isLoading = false;
  bool _hasToken = false;

  static const _steps = [
    'Sign up at meethour.io for the Developer plan or higher. There is a 28-day free trial.',
    'In the Meet Hour dashboard, open the Developers menu.',
    'Copy your Client ID, Client Secret, API Key, email and password into lib/constants/index.dart.',
    'Tap “Get Access Token”. The token is saved on this device and used for the Meet Hour API calls in this app.',
  ];

  bool get _hasCredentials =>
      CLIENT_ID.isNotEmpty &&
      CLIENT_SECRET.isNotEmpty &&
      USERNAME.isNotEmpty &&
      PASSWORD.isNotEmpty;

  @override
  void initState() {
    super.initState();
    _loadTokenStatus();
  }

  Future<void> _loadTokenStatus() async {
    final prefs = await SharedPreferences.getInstance();
    if (mounted)
      setState(
          () => _hasToken = (prefs.getString('access_token') ?? '').isNotEmpty);
  }

  Future<void> _getAccessToken() async {
    setState(() => _isLoading = true);
    try {
      final response = await ApiServices.login(LoginType(
        client_id: CLIENT_ID,
        client_secret: CLIENT_SECRET,
        password: PASSWORD,
        grant_type: 'password',
        username: USERNAME,
      ));
      final token = response['access_token'] as String?;
      if (token == null || token.isEmpty) {
        throw StateError('No access token received');
      }
      final prefs = await SharedPreferences.getInstance();
      await prefs.setString('access_token', token);
      if (mounted) {
        setState(() => _hasToken = true);
        widget.onTokenReceived();
        _showMessage('Access token received and stored.');
      }
    } catch (error) {
      debugPrint('Get access token: $error');
      if (mounted) {
        _showMessage('Could not get the access token. Check your credentials.');
      }
    } finally {
      if (mounted) setState(() => _isLoading = false);
    }
  }

  void _showMessage(String message) {
    ScaffoldMessenger.of(context)
      ..hideCurrentSnackBar()
      ..showSnackBar(SnackBar(content: Text(message)));
  }

  @override
  Widget build(BuildContext context) => SingleChildScrollView(
        padding: const EdgeInsets.all(16),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            const AppPageHeading(
              title: 'Welcome',
              subtitle:
                  'This app shows how to schedule Meet Hour meetings and join them with the Flutter SDK.',
            ),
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
                                decoration: const BoxDecoration(
                                  color: AppColors.primarySoft,
                                  shape: BoxShape.circle,
                                ),
                                child: Text(
                                  '${entry.key + 1}',
                                  style: const TextStyle(
                                    color: AppColors.primary,
                                    fontSize: 12,
                                    fontWeight: FontWeight.w700,
                                  ),
                                ),
                              ),
                              const SizedBox(width: 10),
                              Expanded(
                                child: Text(
                                  entry.value,
                                  style: const TextStyle(
                                    fontSize: 14,
                                    height: 1.4,
                                    color: AppColors.text,
                                  ),
                                ),
                              ),
                            ],
                          ),
                        ),
                      ),
                  if (!_hasCredentials)
                    Container(
                      width: double.infinity,
                      margin: const EdgeInsets.only(top: 4, bottom: 12),
                      padding: const EdgeInsets.all(12),
                      decoration: BoxDecoration(
                        color: AppColors.warningSoft,
                        borderRadius: BorderRadius.circular(10),
                      ),
                      child: const Text(
                        'Add your credentials to lib/constants/index.dart and reload the app.',
                        style: TextStyle(color: AppColors.warning, height: 1.4),
                      ),
                    ),
                  _TokenStatus(hasToken: _hasToken),
                  const SizedBox(height: 14),
                  ElevatedButton(
                    onPressed:
                        _isLoading || !_hasCredentials ? null : _getAccessToken,
                    child: _isLoading
                        ? const SizedBox(
                            width: 20,
                            height: 20,
                            child: CircularProgressIndicator(
                              strokeWidth: 2,
                              color: Colors.white,
                            ),
                          )
                        : Text(_hasToken
                            ? 'Get a new access token'
                            : 'Get Access Token'),
                  ),
                  if (_hasToken) ...[
                    const SizedBox(height: 8),
                    OutlinedButton(
                      onPressed: () => widget.onSelectTab(1),
                      style: OutlinedButton.styleFrom(
                        minimumSize: const Size.fromHeight(48),
                        foregroundColor: AppColors.primary,
                        side: const BorderSide(color: AppColors.border),
                        shape: RoundedRectangleBorder(
                          borderRadius: BorderRadius.circular(10),
                        ),
                      ),
                      child: const Text('Next: schedule a meeting'),
                    ),
                  ],
                ],
              ),
            ),
          ],
        ),
      );
}

class _TokenStatus extends StatelessWidget {
  const _TokenStatus({required this.hasToken});

  final bool hasToken;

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
            Text(
              hasToken ? 'Access token saved' : 'No access token yet',
              style: TextStyle(
                fontSize: 14,
                fontWeight: FontWeight.w600,
                color: hasToken ? AppColors.success : AppColors.muted,
              ),
            ),
          ],
        ),
      );
}
