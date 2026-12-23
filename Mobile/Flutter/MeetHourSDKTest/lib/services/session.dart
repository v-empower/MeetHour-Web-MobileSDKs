import 'dart:convert';

import 'package:flutter/foundation.dart';
import 'package:http/http.dart' as http;
import 'package:meet_hour/meet_hour_api.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'package:MeetHourSDKTest/config/app_config.dart';
import 'package:MeetHourSDKTest/services/token_backend.dart';

/// One SDK call, kept for the "API calls on this page" panel.
class ApiCallRecord {
  ApiCallRecord(this.method, this.request, {this.response, this.error}) : at = DateTime.now();

  final String method;
  final Map<String, dynamic> request;
  final Map<String, dynamic>? response;
  final String? error;
  final DateTime at;

  String get requestJson => const JsonEncoder.withIndent('  ').convert(request);

  String get responseJson =>
      error ?? const JsonEncoder.withIndent('  ').convert(response ?? const <String, dynamic>{});
}

/// A join the user asked for on another screen (a webinar role, a meeting in the list).
class JoinRequest {
  const JoinRequest(this.meetingId, {this.token, this.pcode, this.label});

  final String meetingId;
  final String? token;
  final String? pcode;
  final String? label;
}

/// App-wide state: the token backend URL, the Meet Hour client and the last SDK calls.
///
/// The access token is kept in memory only. On start the app asks the backend for a new one.
class MeetHourSession extends ChangeNotifier {
  MeetHourSession._();

  static final MeetHourSession instance = MeetHourSession._();

  static const _backendKey = 'backend_url';

  String backendUrl = AppConfig.backendUrl;
  MeetHourClient? _client;
  String? userEmail;
  String? userName;
  bool connecting = false;
  String? connectError;

  /// Why user details couldn't be read, when they couldn't (the connection still works).
  String? userDetailsError;
  final List<ApiCallRecord> calls = <ApiCallRecord>[];

  /// HTTP client for the backend and the API. Tests replace it with a mock.
  @visibleForTesting
  http.Client? httpClient;

  /// Set by other screens, read and cleared by the Join screen.
  JoinRequest? pendingJoin;

  bool get isConnected => _client != null;

  /// The token backend at [backendUrl] (also for the Webhooks screen's events).
  TokenBackend get tokenBackend => TokenBackend(backendUrl, httpClient: httpClient);

  MeetHourClient get client {
    final client = _client;
    if (client == null) {
      throw MeetHourException('Not connected. Connect on the Home screen first.');
    }
    return client;
  }

  /// Loads the saved backend URL and connects when there is one.
  Future<void> restore() async {
    final prefs = await SharedPreferences.getInstance();
    final saved = prefs.getString(_backendKey);
    if (saved != null && saved.isNotEmpty) backendUrl = saved;
    notifyListeners();
    if (backendUrl.isNotEmpty) await connect();
  }

  Future<void> saveBackendUrl(String url) async {
    backendUrl = url.trim();
    final prefs = await SharedPreferences.getInstance();
    await prefs.setString(_backendKey, backendUrl);
    notifyListeners();
  }

  /// Gets an access token from the backend and checks it with `account.getUserDetails`.
  Future<bool> connect() async {
    connecting = true;
    connectError = null;
    notifyListeners();
    try {
      final token = await TokenBackend(backendUrl, httpClient: httpClient).fetchAccessToken();
      final client = MeetHourClient(
        accessToken: token,
        baseUrl: AppConfig.apiBaseUrl,
        // Browsers refuse a script-set User-Agent.
        sendUserAgent: !kIsWeb,
        httpClient: httpClient,
      );
      _client = client;
      // Shows who is connected. A failure here doesn't undo the connection: the access token works, and user
      // details also read billing data (on a local API without Stripe this call fails).
      try {
        final details = await _track('account.getUserDetails', const <String, dynamic>{},
            () => client.account.getUserDetails());
        final data = details['data'];
        if (data is Map) {
          userEmail = data['email']?.toString();
          userName = data['name']?.toString();
        }
        userDetailsError = null;
      } catch (e) {
        userDetailsError = describeError(e);
      }
      return true;
    } catch (e) {
      _client = null;
      connectError = describeError(e);
      return false;
    } finally {
      connecting = false;
      notifyListeners();
    }
  }

  void disconnect() {
    if (httpClient == null) _client?.close();
    _client = null;
    userEmail = null;
    userName = null;
    notifyListeners();
  }

  /// Runs one SDK call and records it for the API panel. [method] is the SDK name, e.g. `meetings.viewMeeting`.
  Future<Map<String, dynamic>> run(
    String method,
    Map<String, dynamic> params,
    Future<Map<String, dynamic>> Function(MeetHourClient client) call,
  ) =>
      _track(method, params, () => call(client));

  Future<Map<String, dynamic>> _track(
    String method,
    Map<String, dynamic> params,
    Future<Map<String, dynamic>> Function() call,
  ) async {
    try {
      final response = await call();
      _record(ApiCallRecord(method, params, response: response));
      return response;
    } catch (e) {
      _record(ApiCallRecord(method, params,
          response: e is MeetHourApiException ? e.body : null, error: e is MeetHourApiException ? null : '$e'));
      rethrow;
    }
  }

  void _record(ApiCallRecord record) {
    calls.insert(0, record);
    if (calls.length > 50) calls.removeLast();
    notifyListeners();
  }

  void requestJoin(JoinRequest request) {
    pendingJoin = request;
    notifyListeners();
  }

  /// The API's message, never a stack trace.
  static String describeError(Object error) {
    if (error is MeetHourApiException) {
      return error.message;
    }
    if (error is MeetHourException) return error.message;
    return error.toString();
  }

  /// Plan lacks the feature (HTTP 403, code 1181), e.g. webinars without the Webinar plan.
  static bool isPlanError(Object error) =>
      error is MeetHourApiException && (error.apiCode == 1181 || '${error.apiCode}' == '1181');
}
