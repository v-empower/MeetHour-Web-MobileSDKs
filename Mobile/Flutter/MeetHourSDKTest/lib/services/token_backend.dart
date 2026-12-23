import 'dart:async';
import 'dart:convert';

import 'package:http/http.dart' as http;

/// Talks to your own token backend. The backend holds the Meet Hour client ID, client secret, email and password,
/// signs in to Meet Hour and hands the app only what it needs:
///
/// - `POST {backendUrl}/token` -> `{"access_token": "...", "expires_in": 604800}`
/// - `POST {backendUrl}/jwt` with `{"meeting_id": "...", "contact_id": 12}` -> `{"jwt": "...", "pcode": "..."}`
///
/// The Node.js example's `/api` implements both. Any backend with the same two routes works. Optional, for the
/// Webhooks screen: `GET {backendUrl}/webhooks/events` -> `{"events": [...]}`, the webhooks the backend received
/// at `{origin}/webhooks/meethour` (a phone can't receive webhooks itself).
class TokenBackend {
  TokenBackend(this.baseUrl, {http.Client? httpClient}) : _http = httpClient ?? http.Client();

  final String baseUrl;
  final http.Client _http;

  Uri _url(String path) {
    final base = baseUrl.endsWith('/') ? baseUrl.substring(0, baseUrl.length - 1) : baseUrl;
    return Uri.parse('$base/$path');
  }

  /// Asks the backend for a Meet Hour access token.
  Future<String> fetchAccessToken() async {
    final body = await _post('token', const <String, dynamic>{});
    final token = body['access_token'];
    if (token is! String || token.isEmpty) {
      throw TokenBackendException('The backend answered without an access_token.');
    }
    return token;
  }

  /// Asks the backend for a meeting JWT (used by apps without the REST client).
  Future<Map<String, dynamic>> fetchMeetingJwt(String meetingId, {int? contactId}) =>
      _post('jwt', <String, dynamic>{'meeting_id': meetingId, if (contactId != null) 'contact_id': contactId});

  /// The last webhook events the backend received (newest first).
  Future<List<Map<String, dynamic>>> fetchWebhookEvents() async {
    final body = await _send('webhooks/events', null);
    final events = body['events'];
    if (events is! List) return const <Map<String, dynamic>>[];
    return events.whereType<Map>().map((e) => Map<String, dynamic>.from(e)).toList();
  }

  /// Where Meet Hour should send webhooks: the backend's origin plus `/webhooks/meethour` (the Node.js example).
  String get webhookReceiverUrl {
    final uri = Uri.tryParse(baseUrl.trim());
    if (uri == null || !uri.hasScheme) return '';
    return '${uri.origin}/webhooks/meethour';
  }

  Future<Map<String, dynamic>> _post(String path, Map<String, dynamic> payload) => _send(path, payload);

  /// POST with [payload], or GET when it is null.
  Future<Map<String, dynamic>> _send(String path, Map<String, dynamic>? payload) async {
    if (baseUrl.trim().isEmpty) {
      throw TokenBackendException('Set the token backend URL on the Settings screen first.');
    }
    http.Response response;
    try {
      const headers = {'Content-Type': 'application/json', 'Accept': 'application/json'};
      response = await (payload == null
              ? _http.get(_url(path), headers: headers)
              : _http.post(_url(path), headers: headers, body: jsonEncode(payload)))
          .timeout(const Duration(seconds: 20));
    } on TimeoutException {
      throw TokenBackendException('The token backend did not answer within 20 s.');
    } catch (e) {
      throw TokenBackendException('Could not reach the token backend at $baseUrl ($e).');
    }
    Map<String, dynamic> body = <String, dynamic>{};
    try {
      final decoded = jsonDecode(response.body);
      if (decoded is Map) body = Map<String, dynamic>.from(decoded);
    } on FormatException {
      // Not JSON: handled below.
    }
    if (response.statusCode >= 400 || body['success'] == false) {
      final message = body['message'] ?? body['error'] ?? 'HTTP ${response.statusCode}';
      throw TokenBackendException('Token backend: $message');
    }
    return body;
  }
}

class TokenBackendException implements Exception {
  TokenBackendException(this.message);

  final String message;

  @override
  String toString() => message;
}
