/// Build-time settings. Pass them with --dart-define (or --dart-define-from-file=config.json):
///
///   flutter run --dart-define=MEETHOUR_BACKEND_URL=http://10.0.2.2:3000/api
///
/// No Meet Hour client secret or password goes into the app. The app asks your backend for an access token
/// (POST {MEETHOUR_BACKEND_URL}/token) and calls the Meet Hour API with it. See README.md, "Token backend".
class AppConfig {
  const AppConfig._();

  /// Your token backend, for example the Node.js example's `/api`. It can also be changed on the Settings screen.
  static const String backendUrl = String.fromEnvironment('MEETHOUR_BACKEND_URL');

  /// Meet Hour REST API. Change it only for a Meet Hour test environment.
  static const String apiBaseUrl =
      String.fromEnvironment('MEETHOUR_BASE_URL', defaultValue: 'https://api.meethour.io');

  /// Conference server the mobile SDK joins.
  static const String conferenceServerUrl =
      String.fromEnvironment('MEETHOUR_SERVER_URL', defaultValue: 'https://meethour.io');
}
