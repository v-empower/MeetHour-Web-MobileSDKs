// Connection to Meet Hour through the Node.js example's /api backend.
// The backend holds the client secret and password; this app keeps only the access token, in memory.
// The SDK's MeetHourClient is pointed at the backend, which forwards /api/v1.2/... to Meet Hour.
import { ENDPOINTS, MeetHourClient, axiosTransport } from 'meet-hour-react-web-sdk';
import type { EndpointName, MeetHourHttpRequest, MeetHourTransport } from 'meet-hour-react-web-sdk';

export const BACKEND = String(import.meta.env.VITE_MEETHOUR_BACKEND || 'http://localhost:3000').replace(/\/+$/, '');

export interface Call { method: string; url: string; body: unknown; status: number; response: unknown }
export interface BackendConfig { configured: boolean; api_key: string; base_url: string }

type Listener = () => void;
const listeners = new Set<Listener>();
let calls: Call[] = [];

export const session = {
  token: '' as string,
  user: { email: '', name: '' },
  error: '' as string,
  config: null as BackendConfig | null,
  version: 0
};

function emit() {
  session.version++;
  listeners.forEach(l => l());
}

export function subscribe(l: Listener) {
  listeners.add(l);
  return () => { listeners.delete(l); };
}

export function getCalls() { return calls; }
export function resetCalls() { calls = []; emit(); }

// Records each request for the "API calls on this page" panel.
const recording: MeetHourTransport = async (req: MeetHourHttpRequest) => {
  const hasFile = req.body && Object.values(req.body).some(v => v instanceof Blob);
  const entry: Call = { method: req.method, url: req.url, body: hasFile ? '(multipart form data)' : req.body ?? req.query ?? {}, status: 0, response: null };
  calls = [...calls, entry];
  try {
    const res = await axiosTransport(req);
    entry.status = res.status;
    entry.response = res.data;
    return res;
  } finally {
    calls = [...calls];
    emit();
  }
};

export const client = new MeetHourClient({ baseUrl: BACKEND, transport: recording });

async function backend<T>(method: 'GET' | 'POST', path: string, body?: object): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${BACKEND}/api${path}`, {
      method,
      headers: { Accept: 'application/json', ...(body ? { 'Content-Type': 'application/json' } : {}) },
      body: body ? JSON.stringify(body) : undefined
    });
  } catch (e) {
    throw new Error(`Could not reach the Node.js backend at ${BACKEND}. Start it with npm start in Web/Javascript/NodeJS.`);
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.message || `HTTP ${res.status}`);
  return data as T;
}

export async function loadConfig(): Promise<BackendConfig> {
  session.config = await backend<BackendConfig>('GET', '/config');
  return session.config;
}

export async function connect(): Promise<void> {
  try {
    const t = await backend<{ access_token: string; user?: { email: string; name: string } }>('POST', '/token', {});
    session.token = t.access_token;
    session.user = t.user || { email: '', name: '' };
    session.error = '';
    client.setAccessToken(t.access_token);
  } catch (e) {
    session.token = '';
    session.error = (e as Error).message;
    client.setAccessToken(undefined);
    throw e;
  } finally {
    emit();
  }
}

export function disconnect() {
  session.token = '';
  session.user = { email: '', name: '' };
  session.error = '';
  client.setAccessToken(undefined);
  emit();
}

export async function start() {
  try {
    const c = await loadConfig();
    if (!c.configured) {
      session.error = 'The Node.js backend has no Meet Hour credentials yet. Fill in Web/Javascript/NodeJS/.env and restart it.';
      emit();
      return;
    }
    await connect();
  } catch (e) {
    session.error = (e as Error).message;
    emit();
  }
}

export const hasEndpoint = (name: string) => Object.prototype.hasOwnProperty.call(ENDPOINTS, name);
export const pendingMessage = (name: string) =>
  `${name} isn't in the installed Meet Hour SDK yet. It ships in the next SDK build; reinstall the SDK and this works without code changes.`;

/**
 * Calls an SDK method by name with client.call(). Methods the installed SDK build doesn't have yet (the v1.2
 * webinar additions) reject with { pending } so the page shows a notice instead of an error.
 */
export function sdkCall<T = any>(name: string, body: object): Promise<T> {
  if (!hasEndpoint(name)) return Promise.reject({ pending: true, message: pendingMessage(name) });
  return client.call<T>(name as EndpointName, body);
}

/** Saves text (the registrants CSV) as a file in the browser. */
export function download(filename: string, content: string, type = 'text/csv') {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const a = Object.assign(document.createElement('a'), { href: url, download: filename });
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function webhookEvents() {
  return backend<{ events: any[] }>('GET', '/webhooks/events');
}

export { ENDPOINTS };
