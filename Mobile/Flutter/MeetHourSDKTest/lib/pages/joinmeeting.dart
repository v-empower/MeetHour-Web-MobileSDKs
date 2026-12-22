import 'dart:io';

import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';
import 'package:meet_hour/meet_hour.dart';
import 'package:meet_hour/types/generate_jwt_type.dart';
import 'package:meet_hour/types/view_meeting_type.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:MeetHourSDKTest/theme/app_theme.dart';

class JoinMeeting extends StatelessWidget {
  @override
  Widget build(BuildContext context) => Meeting();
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
  final serverText = TextEditingController(text: "https://meethour.io");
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

  /// Filled after the meeting details are loaded: who you can join as.
  List<JoinOption> joinOptions = [];
  JoinOption? selectedOption;

  @override
  void initState() {
    super.initState();
    loadSavedMeeting();
    MeetHour.addListener(MeetHourMeetingListener(
        onConferenceWillJoin: _onConferenceWillJoin,
        onConferenceJoined: _onConferenceJoined,
        onConferenceTerminated: _onConferenceTerminated,
        onError: _onError));
  }

  @override
  void dispose() {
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
    setState(() {
      hasToken = (prefs.getString('access_token') ?? '').isNotEmpty;
    });
    final String? savedMeetingId = prefs.getString('meeting_id');
    if (savedMeetingId != null && savedMeetingId.isNotEmpty) {
      await loadMeetingId(savedMeetingId);
    }
  }

  Future<void> refreshTokenStatus() async {
    final prefs = await SharedPreferences.getInstance();
    final updatedStatus = (prefs.getString('access_token') ?? '').isNotEmpty;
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
    final String? accessToken = prefs.getString('access_token');
    if (accessToken == null || accessToken.isEmpty) {
      if (mounted) setState(() => hasToken = false);
      showMessage('Please get the access token on the Home page first.');
      return;
    }
    if (mounted) setState(() => hasToken = true);

    setState(() => isLoading = true);
    try {
      final response = await ApiServices.viewMeeting(
          accessToken, ViewMeetingType(meeting_id: meetingId));
      final meeting = response?['meeting'];
      if (meeting == null) {
        throw response?['message'] ?? 'Meeting not found';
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
      print(error);
      showMessage('Could not load the meeting: $error');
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
        final prefs = await SharedPreferences.getInstance();
        final response = await ApiServices.generateJwt(
            prefs.getString('access_token').toString(),
            GenerateJwtType(meetingid: meetingId, contactid: option.contactId));
        token = response?['jwt'];
        if (token == null) {
          throw response?['message'] ?? 'No token received';
        }
      } catch (error) {
        print(error);
        showMessage('Could not get the join token: $error');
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
    final prefs = await SharedPreferences.getInstance();
    final accessToken = prefs.getString('access_token');
    if (mounted) {
      setState(() => hasToken = (accessToken ?? '').isNotEmpty);
    }
    if (accessToken == null || accessToken.isEmpty) {
      showMessage('Please get the access token on the Home page first.');
      return;
    }
    if (_formKey.currentState?.validate() != true) return;
    meetingId = meetingIdFrom(meetingIdText.text);
    await viewMeeting();
  }

  _joinMeeting(String? token) async {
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
              child: MeetHourConferencing(
                extraJS: [
                  '<script>function echo(){console.log("echo!!!")};</script>',
                  '<script src="https://code.jquery.com/jquery-3.5.1.slim.js" integrity="sha256-DrT5NfxfbHvMHux31Lkhxg42LY6of8TaYyK50jnxRnM=" crossorigin="anonymous"></script>'
                ],
              ),
            ),
          ),
        ),
      ],
    );
  }

  Widget loader() {
    return Container(
      child: CircularProgressIndicator(
        semanticsLabel: 'Circular progress indicator',
      ),
    );
  }

  Widget meetConfig() {
    return SingleChildScrollView(
      padding: const EdgeInsets.all(16),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          const AppPageHeading(
            title: 'Join',
            subtitle: 'Choose a meeting and how you want to join.',
          ),
          if (!hasToken)
            AppCard(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  const AppCardTitle('Access token needed'),
                  const SizedBox(height: 4),
                  const Text(
                    'Get an access token on the Home page before looking up a meeting.',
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
                              RadioGroup<JoinOption>(
                                groupValue: selectedOption,
                                onChanged: (value) =>
                                    setState(() => selectedOption = value),
                                child: Column(
                                  children: joinOptions
                                      .map(
                                        (option) => RadioListTile<JoinOption>(
                                          title: Text(option.label),
                                          value: option,
                                        ),
                                      )
                                      .toList(),
                                ),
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
        ],
      ),
    );
  }
}

void _onConferenceWillJoin(message) {
  debugPrint("_onConferenceWillJoin broadcasted with message: $message");
}

void _onConferenceJoined(message) {
  debugPrint("_onConferenceJoined broadcasted with message: $message");
}

void _onConferenceTerminated(message) {
  debugPrint("_onConferenceTerminated broadcasted with message: $message");
}

_onError(error) {
  debugPrint("_onError broadcasted: $error");
}
