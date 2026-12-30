/**
 * App settings. No Meet Hour client secret or password goes into the app: it asks your token backend for an
 * access token (POST {BACKEND_URL}/token) and calls the Meet Hour API with it. See README.md, "Token backend".
 */
export const config = {
  /**
   * Your token backend, for example the Node.js example's `/api`. Can be changed on the Settings screen.
   * Android emulator: your computer is 10.0.2.2. iOS simulator: localhost.
   */
  BACKEND_URL: '',
  /** Meet Hour REST API. Change it only for a Meet Hour test environment. */
  API_BASE_URL: 'https://api.meethour.io',
  /** Conference server the SDK joins. */
  SERVER_URL: 'https://meethour.io',
};
