import 'dart:io';

import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';
import 'package:meet_hour/meet_hour.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:MeetHourSDKTest/config/app_config.dart';
import 'package:MeetHourSDKTest/services/session.dart';
import 'package:MeetHourSDKTest/theme/app_theme.dart';
import 'package:MeetHourSDKTest/widgets/common.dart';

class JoinMeeting extends StatelessWidget {
  const JoinMeeting({super.key});

  @override
  Widget build(BuildContext context) => const Meeting();
}

class Meeting extends StatefulWidget {
  const Meeting({super.key, this.onNavigateHome});

  final VoidCallback? onNavigateHome;

  @override
  MeetingState createState() => MeetingState();
}

/// One way of joining the meeting, offered under "Join as".
class JoinOption {
  const JoinOption(this.label, {this.withToken = true, this.contactId});

  final String label;

  /// false: join as a guest, without a JWT token (like opening the meeting link).
  final bool withToken;

  /// The contact to generate the JWT token for. null with [withToken] means the
  /// organizer / account owner.
  final int? contactId;
}

class MeetingState extends State<Meeting> {
  final _session = MeetHourSession.instance;
  final serverText = TextEditingController(text: AppConfig.conferenceServerUrl);
  final meetingIdText = TextEditingController();
  bool? isAudioOnly = true;
  bool? isAudioMuted = true;
  bool? isVideoMuted = true;
  bool hasToken = false;
  String? _loadingMeetingId;
  final _formKey = GlobalKey<FormState>();
  String meetingId = "";
  String pCode = "";
  bool isLoading = false;

  /// Web: true once the conference was started in the panel (until then it shows a placeholder).
  bool joined = false;

  /// Filled after the meeting details are loaded: who you can join as.
  List<JoinOption> joinOptions = [];
  JoinOption? selectedOption;

  @override
  void initState() {
    super.initState();
    _session.addListener(_onSession);
    loadSavedMeeting();
    MeetHour.addListener(MeetHourMeetingListener(
        onConferenceWillJoin: _onConferenceWillJoin,
        onConferenceJoined: _onConferenceJoined,
        onConferenceTerminated: _onConferenceTerminated,
        onError: _onError));
  }

  @override
  void dispose() {
    _session.removeListener(_onSession);
    MeetHour.removeAllListeners();
    serverText.dispose();
    meetingIdText.dispose();
    super.dispose();
  }

  /// The instant / scheduled meeting just created on the Schedule page is saved
  /// as 'meeting_id'. Load it so you can choose how to join.
  void loadSavedMeeting() async {
    final prefs = await SharedPreferences.getInstance();
    if (!mounted) return;
    setState(() => hasToken = _session.isConnected);
    if (_session.pendingJoin != null) return _onSession();
    final String? savedMeetingId = prefs.getString('meeting_id');
    if (savedMeetingId != null && savedMeetingId.isNotEmpty) {
      await loadMeetingId(savedMeetingId);
    }
  }

  /// A join asked for on another screen: a meeting in the list, or a webinar role token.
  void _onSession() {
    final request = _session.pendingJoin;
    if (request != null) {
      _session.pendingJoin = null;
      if (request.token != null && request.token!.isNotEmpty) {
        meetingId = meetingIdFrom(request.meetingId);
        meetingIdText.text = meetingId;
        pCode = request.pcode ?? '';
        showMessage('Joining ${request.label ?? meetingId}…');
        _joinMeeting(request.token);
      } else {
        joinOptions = [];
        loadMeetingId(request.meetingId);
      }
    }
    refreshTokenStatus();
  }

  Future<void> refreshTokenStatus() async {
    final prefs = await SharedPreferences.getInstance();
    final updatedStatus = _session.isConnected;
    if (!mounted || updatedStatus == hasToken) return;
    setState(() => hasToken = updatedStatus);
    if (updatedStatus) {
      final savedMeetingId = prefs.getString('meeting_id');
      if (savedMeetingId != null && savedMeetingId.isNotEmpty) {
        await loadMeetingId(savedMeetingId);
      }
    }
  }

  Future<void> loadMeetingId(String id) async {
    final normalizedId = meetingIdFrom(id);
    if (normalizedId.isEmpty ||
        _loadingMeetingId == normalizedId ||
        (meetingId == normalizedId && joinOptions.isNotEmpty)) {
      return;
    }
    meetingId = normalizedId;
    meetingIdText.text = normalizedId;
    setState(() {
      joinOptions = [];
      selectedOption = null;
    });
    _loadingMeetingId = normalizedId;
    try {
      await viewMeeting();
    } finally {
      if (_loadingMeetingId == normalizedId) _loadingMeetingId = null;
    }
  }

  /// Accepts a meeting ID or a meeting link like https://meethour.io/MHR123456.
  String meetingIdFrom(String text) {
    final value = text.trim();
    final uri = Uri.tryParse(value);
    if (uri != null && uri.hasScheme && uri.pathSegments.isNotEmpty) {
      return uri.pathSegments.lastWhere((segment) => segment.isNotEmpty,
          orElse: () => value);
    }
    return value;
  }

  String personName(dynamic person, String fallback) {
    final name = '${person['first_name'] ?? ''} ${person['last_name'] ?? ''}'.trim();
    if (name.isNotEmpty) return name;
    return (person['name'] ?? person['email'] ?? fallback).toString();
  }

  int? toInt(dynamic value) => value == null ? null : int.tryParse(value.toString());

  void showMessage(String message) {
    if (!mounted) return;
    ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(message)));
  }

  /// Loads the meeting and builds the "Join as" list: organizer and moderators
  /// join as moderators, attendees as participants, and anyone as a guest.
  Future<void> viewMeeting() async {
    final prefs = await SharedPreferences.getInstance();
    if (!_session.isConnected) {
      if (mounted) setState(() => hasToken = false);
      showMessage('Connect on the Home screen first.');
      return;
    }
    if (mounted) setState(() => hasToken = true);

    setState(() => isLoading = true);
    try {
      final params = {'meeting_id': meetingId};
      final response = await _session.run(
          'meetings.viewMeeting', params, (c) => c.meetings.viewMeeting(params));
      final meeting = response['meeting'];
      if (meeting == null) {
        throw response['message'] ?? 'Meeting not found';
      }

      final options = <JoinOption>[
        JoinOption('${personName(response['organizer'] ?? {}, 'Organizer')} (Organizer - Moderator)'),
      ];
      final hostIds = <int?>{};
      final hosts = meeting['hosts'];
      if (hosts is List) {
        for (var host in hosts) {
          hostIds.add(toInt(host['id']));
          options.add(JoinOption('${personName(host, 'Host')} (Moderator)',
              contactId: toInt(host['id'])));
        }
      }
      final attendees = response['meeting_attendees'];
      if (attendees is List) {
        for (var attendee in attendees) {
          final contactId = toInt(attendee['contact_id']);
          if (hostIds.contains(contactId)) continue; // Already listed as a moderator.
          options.add(JoinOption('${personName(attendee, 'Attendee')} (Participant)',
              contactId: contactId));
        }
      }
      options.add(const JoinOption('Guest (without login)', withToken: false));

      pCode = (meeting['pcode'] ?? '').toString();
      prefs.setString('meeting_id', meetingId);
      prefs.setString('pCode', pCode);
      setState(() {
        joinOptions = options;
        selectedOption = options.first;
      });
    } catch (error) {
      showMessage('Could not load the meeting: ${MeetHourSession.describeError(error)}');
    } finally {
      if (mounted) setState(() => isLoading = false);
    }
  }

  /// Gets a JWT token for the chosen person (not for a guest) and joins.
  Future<void> joinAs(JoinOption option) async {
    String? token;
    if (option.withToken) {
      setState(() => isLoading = true);
      try {
        final params = <String, dynamic>{
          'meeting_id': meetingId,
          if (option.contactId != null) 'contact_id': option.contactId,
        };
        final response = await _session.run(
            'meetings.generateJwt', params, (c) => c.meetings.generateJwt(params));
        token = response['jwt'] as String?;
        if (token == null) {
          throw response['message'] ?? 'No token received';
        }
      } catch (error) {
        showMessage('Could not get the join token: ${MeetHourSession.describeError(error)}');
        return;
      } finally {
        if (mounted) setState(() => isLoading = false);
      }
    }
    await _joinMeeting(token);
  }

  /// Forgets this meeting, to join another one.
  void resetMeetingDetails() async {
    final prefs = await SharedPreferences.getInstance();
    prefs.remove('meeting_id');
    prefs.remove('pCode');
    setState(() {
      meetingId = "";
      pCode = "";
      meetingIdText.clear();
      joinOptions = [];
      selectedOption = null;
    });
  }

  Future<void> continueToMeeting() async {
    if (mounted) setState(() => hasToken = _session.isConnected);
    if (!_session.isConnected) {
      showMessage('Connect on the Home screen first.');
      return;
    }
    if (_formKey.currentState?.validate() != true) return;
    meetingId = meetingIdFrom(meetingIdText.text);
    await viewMeeting();
  }

  Future<void> _joinMeeting(String? token) async {
    if (mounted) setState(() => joined = true);
    String? serverUrl = serverText.text.trim().isEmpty ? null : serverText.text;

    // Enable or disable any feature flag here
    // If feature flag are not provided, default values will be used
    // Full list of feature flags (and defaults) available in the README
    Map<FeatureFlagEnum, bool> featureFlags = {
      FeatureFlagEnum.WELCOME_PAGE_ENABLED: false,
    };
    // Here is an example, disabling features for each platform
    if (!kIsWeb) {
      // Here is an example, disabling features for each platform
      if (Platform.isAndroid) {
        // Disable ConnectionService usage on Android to avoid issues (see README)
        featureFlags[FeatureFlagEnum.CALL_INTEGRATION_ENABLED] = true;
      } else if (Platform.isIOS) {
        // Disable PIP on iOS as it looks weird
        featureFlags[FeatureFlagEnum.PIP_ENABLED] = true;
      }
    }

    // Enabling Recording
    featureFlags[FeatureFlagEnum.IOS_RECORDING_ENABLED] = true;
    var options = MeetHourMeetingOptions(room: meetingId)
      ..serverURL = serverUrl
      ..token = token // null when joining as a guest
      ..pcode = pCode
      // ..iosAppBarRGBAColor = iosAppBarRGBAColor.text
      ..featureFlags.addAll(featureFlags)
      ..audioOnly = isAudioOnly
      ..audioMuted = isAudioMuted
      ..videoMuted = isVideoMuted
      ..prejoinPageEnabled = true // set this to false if you want to skip the prejoin page.
      ..disableInviteFunctions = true
      ..webOptions = {
        "roomName": meetingId,
        // The web SDK reads the token and passcode from these options.
        if (token != null) "jwt": token,
        if (pCode.isNotEmpty) "pcode": pCode,
        "width": "100%",
        "height": "100%",
        "enableWelcomePage": false,
        "chromeExtensionBanner": null,
      };

    debugPrint("MeetHourMeetingOptions: $options");
    await MeetHour.joinMeeting(
      options,
      listener: MeetHourMeetingListener(
          onConferenceWillJoin: (message) {
            debugPrint("${options.room} will join with message: $message");
          },
          onConferenceJoined: (message) {
            debugPrint("${options.room} joined with message: $message");
          },
          onConferenceTerminated: (message) {
            debugPrint("${options.room} terminated with message: $message");
          },
          genericListeners: [
            MeetHourGenericListener(
                eventName: 'readyToClose',
                callback: (dynamic message) {
                  debugPrint("readyToClose callback");
                }),
          ]),
    );
  }

  @override
  Widget build(BuildContext context) {
    if (!kIsWeb) return meetConfig();
    return Row(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Expanded(flex: 4, child: meetConfig()),
        Expanded(
          flex: 6,
          child: Padding(
            padding: const EdgeInsets.fromLTRB(0, 16, 16, 16),
            child: Card(
              color: AppColors.card,
              elevation: 0,
              clipBehavior: Clip.antiAlias,
              shape: RoundedRectangleBorder(
                borderRadius: BorderRadius.circular(14),
                side: const BorderSide(color: AppColors.border),
              ),
              child: Stack(children: [
                Positioned.fill(child: MeetHourConferencing(extraJS: const <String>[])),
                if (!joined) const Positioned.fill(child: _ConferencePlaceholder()),
              ]),
            ),
          ),
        ),
      ],
    );
  }

  Widget loader() {
    return const CircularProgressIndicator(
      semanticsLabel: 'Circular progress indicator',
    );
  }

  Widget meetConfig() {
    return SingleChildScrollView(
      padding: const EdgeInsets.all(16),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          const AppPageHeading(
            icon: Icons.video_call_outlined,
            title: 'Join',
            subtitle: 'Choose a meeting and how you want to join.',
          ),
          if (!hasToken)
            AppCard(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  const AppCardTitle('Not connected'),
                  const SizedBox(height: 4),
                  const Text(
                    'Connect on the Home screen before looking up a meeting.',
                    style: TextStyle(color: AppColors.muted),
                  ),
                  if (widget.onNavigateHome != null) ...[
                    const SizedBox(height: 12),
                    OutlinedButton(
                      onPressed: widget.onNavigateHome,
                      child: const Text('Go to Home'),
                    ),
                  ],
                ],
              ),
            ),
          AppCard(
            child: isLoading
                ? Center(child: loader())
                : Form(
                    key: _formKey,
                    child: joinOptions.isNotEmpty
                        ? Column(
                            crossAxisAlignment: CrossAxisAlignment.stretch,
                            children: [
                              const AppCardTitle('Choose how to join'),
                              const SizedBox(height: 8),
                              Text(
                                'Meeting ID · $meetingId',
                                style: const TextStyle(color: AppColors.muted),
                              ),
                              const SizedBox(height: 12),
                              // One card per person (a plain list, not RadioGroup, which needs Flutter 3.35+).
                              Column(
                                children: [
                                  for (final option in joinOptions)
                                    Padding(
                                      padding: const EdgeInsets.only(bottom: 8),
                                      child: Semantics(
                                        selected: option == selectedOption,
                                        button: true,
                                        child: Material(
                                          color: option == selectedOption ? AppColors.primarySoft : AppColors.card,
                                          shape: RoundedRectangleBorder(
                                            borderRadius: BorderRadius.circular(12),
                                            side: BorderSide(
                                              width: 2,
                                              color: option == selectedOption ? AppColors.primary : AppColors.divider,
                                            ),
                                          ),
                                          child: InkWell(
                                            borderRadius: BorderRadius.circular(12),
                                            onTap: () => setState(() => selectedOption = option),
                                            child: Padding(
                                              padding: const EdgeInsets.all(10),
                                              child: Row(children: [
                                                CircleAvatar(
                                                  radius: 18,
                                                  backgroundColor: option.withToken ? AppColors.light : AppColors.divider,
                                                  child: Icon(
                                                    option.withToken ? Icons.person_outline : Icons.public,
                                                    size: 18,
                                                    color: option.withToken ? AppColors.deep : AppColors.muted,
                                                  ),
                                                ),
                                                const SizedBox(width: 12),
                                                Expanded(child: Text(option.label)),
                                                if (option == selectedOption)
                                                  const Icon(Icons.check_circle, color: AppColors.primary),
                                              ]),
                                            ),
                                          ),
                                        ),
                                      ),
                                    ),
                                ],
                              ),
                              const SizedBox(height: 10),
                              ElevatedButton(
                                onPressed: selectedOption == null
                                    ? null
                                    : () => joinAs(selectedOption!),
                                child: const Text('Join Meeting'),
                              ),
                              TextButton(
                                onPressed: resetMeetingDetails,
                                child: const Text('Join another meeting'),
                              ),
                            ],
                          )
                        : Column(
                            crossAxisAlignment: CrossAxisAlignment.stretch,
                            children: [
                              const AppCardTitle('Enter meeting details'),
                              const SizedBox(height: 6),
                              const Text(
                                'Schedule a meeting on the Schedule page, or enter a meeting ID or link.',
                                style: TextStyle(
                                  color: AppColors.muted,
                                  height: 1.4,
                                ),
                              ),
                              const SizedBox(height: 16),
                              TextFormField(
                                controller: meetingIdText,
                                decoration: const InputDecoration(
                                  labelText: 'Meeting ID or meeting link',
                                  hintText: 'e.g. MHR123456',
                                ),
                                validator: (value) {
                                  if (value == null || value.trim().isEmpty) {
                                    return 'Please enter meeting ID';
                                  }
                                  return null;
                                },
                              ),
                              const SizedBox(height: 20),
                              ElevatedButton(
                                onPressed: continueToMeeting,
                                child: const Text('Continue'),
                              ),
                            ],
                          ),
                  ),
          ),
          const ApiCallsPanel(methods: ['meetings.viewMeeting', 'meetings.generateJwt']),
        ],
      ),
    );
  }
}

void _onConferenceWillJoin(dynamic message) {
  debugPrint("_onConferenceWillJoin broadcasted with message: $message");
}

void _onConferenceJoined(dynamic message) {
  debugPrint("_onConferenceJoined broadcasted with message: $message");
}

void _onConferenceTerminated(dynamic message) {
  debugPrint("_onConferenceTerminated broadcasted with message: $message");
}

void _onError(dynamic error) {
  debugPrint("_onError broadcasted: $error");
}

/// What the web conference panel shows before you join, instead of an empty white box.
class _ConferencePlaceholder extends StatelessWidget {
  const _ConferencePlaceholder();

  @override
  Widget build(BuildContext context) => Container(
        color: const Color(0xFF1F2A3D),
        padding: const EdgeInsets.all(24),
        child: Center(
          child: Column(mainAxisSize: MainAxisSize.min, children: [
            Container(
              width: 72,
              height: 72,
              decoration: BoxDecoration(color: const Color(0xFF2E3C55), borderRadius: BorderRadius.circular(20)),
              child: const Icon(Icons.videocam_outlined, size: 34, color: Color(0xFFB9C9E4)),
            ),
            const SizedBox(height: 14),
            const Text('Your meeting opens here',
                style: TextStyle(color: Colors.white, fontSize: 18, fontWeight: FontWeight.w700)),
            const SizedBox(height: 6),
            const Text('Choose who you join as, then Join. The conference loads in this panel.',
                textAlign: TextAlign.center, style: TextStyle(color: Color(0xFFC8D3E6), fontSize: 14)),
          ]),
        ),
      );
}
