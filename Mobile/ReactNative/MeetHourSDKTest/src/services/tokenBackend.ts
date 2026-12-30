/**
 * Talks to your own token backend. The backend keeps the Meet Hour client ID, client secret, email and password,
 * signs in to Meet Hour and gives the app only what it needs:
 *
 * - `POST {backendUrl}/token` -> `{"access_token": "...", "expires_in": 604800}`
 * - `POST {backendUrl}/jwt` with `{"meeting_id": "...", "contact_id": 12}` -> `{"jwt": "...", "pcode": "..."}`
 *
 * The Node.js example's `/api` implements both.
 */
export class TokenBackendError extends Error {}

type Fetch = typeof fetch;

export async function postToBackend(
  backendUrl: string,
  path: string,
  body: Record<string, unknown>,
  fetchImpl: Fetch = fetch,
): Promise<Record<string, any>> {
  if (!backendUrl.trim()) {
    throw new TokenBackendError('Set the token backend URL on the Settings screen first.');
  }
  const url = `${backendUrl.replace(/\/+$/, '')}/${path}`;
  let response: Response;
  try {
    response = await fetchImpl(url, {
      method: 'POST',
      headers: {'Content-Type': 'application/json', Accept: 'application/json'},
      body: JSON.stringify(body),
    });
  } catch (error) {
    throw new TokenBackendError(`Could not reach the token backend at ${backendUrl} (${String(error)}).`);
  }
  let json: Record<string, any> = {};
  try {
    json = await response.json();
  } catch {
    // Not JSON: handled below.
  }
  if (!response.ok || json.success === false) {
    throw new TokenBackendError(`Token backend: ${json.message || json.error || `HTTP ${response.status}`}`);
  }
  return json;
}

export async function fetchAccessToken(backendUrl: string, fetchImpl?: Fetch): Promise<string> {
  const json = await postToBackend(backendUrl, 'token', {}, fetchImpl);
  if (typeof json.access_token !== 'string' || !json.access_token) {
    throw new TokenBackendError('The backend answered without an access_token.');
  }
  return json.access_token;
}

export type WebhookEvent = {
  receivedAt: string;
  type: string;
  id?: string;
  timestamp?: string;
  /** "valid", "invalid" or "not checked (...)". */
  signature: string;
  verified: boolean;
  payload: unknown;
};

/**
 * Optional route: `GET {backendUrl}/webhooks/events` -> `{"events": [...]}`, the last events the backend's webhook
 * receiver got (the Node.js example keeps 50). A phone can't receive webhooks itself.
 */
export async function fetchWebhookEvents(backendUrl: string, fetchImpl: Fetch = fetch): Promise<WebhookEvent[]> {
  if (!backendUrl.trim()) {
    throw new TokenBackendError('Set the token backend URL on the Settings screen first.');
  }
  const url = `${backendUrl.replace(/\/+$/, '')}/webhooks/events`;
  let response: Response;
  try {
    response = await fetchImpl(url, {method: 'GET', headers: {Accept: 'application/json'}});
  } catch (error) {
    throw new TokenBackendError(`Could not reach the token backend at ${backendUrl} (${String(error)}).`);
  }
  let json: Record<string, any> = {};
  try {
    json = await response.json();
  } catch {
    // Not JSON: handled below.
  }
  if (response.status === 404) {
    throw new TokenBackendError('This backend has no GET /webhooks/events route (it is optional; the Node.js example has it).');
  }
  if (!response.ok) {
    throw new TokenBackendError(`Token backend: ${json.message || json.error || `HTTP ${response.status}`}`);
  }
  return Array.isArray(json.events) ? json.events : [];
}

/**
 * Where Meet Hour should send webhooks: the backend's receiver. For the Node.js example (backend `http://host:3000/api`)
 * that is `http://host:3000/webhooks/meethour`.
 */
export function webhookReceiverUrl(backendUrl: string): string {
  const base = backendUrl.trim().replace(/\/+$/, '').replace(/\/api$/, '');
  return base ? `${base}/webhooks/meethour` : '';
}
