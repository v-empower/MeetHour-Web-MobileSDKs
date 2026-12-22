'use strict';
// One Meet Hour connection for this example server, built on the SDK's server entry.
// Credentials come from .env (or the Settings page) and stay on the server; the browser never sees them.
const { AsyncLocalStorage } = require('node:async_hooks');
const {
  MeetHourClient,
  MeetHourApiError,
  MeetHourNetworkError,
  MeetHourValidationError,
  axiosTransport,
  ENDPOINTS,
  MODULE_METHODS
} = require('meet-hour-react-web-sdk/server');

const SECRET_KEYS = ['client_secret', 'password', 'refresh_token', 'access_token', 'jwt'];
const requestCalls = new AsyncLocalStorage();

const settings = {
  clientId: process.env.MEETHOUR_CLIENT_ID || '',
  clientSecret: process.env.MEETHOUR_CLIENT_SECRET || '',
  username: process.env.MEETHOUR_USERNAME || '',
  password: process.env.MEETHOUR_PASSWORD || '',
  apiKey: process.env.MEETHOUR_API_KEY || '',
  baseUrl: (process.env.MEETHOUR_BASE_URL || 'https://api.meethour.io').replace(/\/+$/, '')
};

const state = { client: null, user: null, error: null, tried: false, expiresAt: 0 };

function redact(value) {
  if (Array.isArray(value)) return value.map(redact);
  if (!value || typeof value !== 'object') return value;
  const out = {};
  for (const [k, v] of Object.entries(value)) out[k] = SECRET_KEYS.includes(k) && v ? '•••' : redact(v);
  return out;
}

// Records every request the SDK sends during one page request, for the "API calls on this page" panel.
async function recordingTransport(request) {
  const started = Date.now();
  const entry = {
    method: request.method,
    url: request.url,
    body: redact(request.body),
    status: 0,
    response: null,
    ms: 0
  };
  const calls = requestCalls.getStore();
  if (calls) calls.push(entry);
  try {
    const response = await axiosTransport(request);
    entry.status = response.status;
    entry.response = redact(response.data);
    return response;
  } catch (err) {
    entry.response = { error: err.message };
    throw err;
  } finally {
    entry.ms = Date.now() - started;
  }
}

function hasEndpoint(name) {
  return Object.prototype.hasOwnProperty.call(ENDPOINTS, name);
}

function configured() {
  return Boolean(settings.clientId && settings.clientSecret && settings.username && settings.password);
}

function newClient(options = {}) {
  return new MeetHourClient({
    baseUrl: settings.baseUrl,
    clientId: settings.clientId,
    clientSecret: settings.clientSecret,
    transport: recordingTransport,
    ...options
  });
}

function pickUser(details) {
  const d = (details && (details.data || details.user || details)) || {};
  const u = d.user || d;
  return {
    name: u.name || [u.first_name, u.last_name].filter(Boolean).join(' ') || '',
    email: u.email || settings.username
  };
}

async function connect() {
  state.tried = true;
  state.error = null;
  state.client = null;
  state.user = null;
  if (!configured()) {
    state.error = 'Add your client ID, client secret, username and password in Settings or .env.';
    return false;
  }
  const client = newClient();
  try {
    const token = await client.login({ username: settings.username, password: settings.password });
    state.expiresAt = Date.now() + (Number(token.expires_in) || 0) * 1000;
    state.client = client;
    try {
      state.user = pickUser(await client.getUserDetails());
    } catch (e) {
      state.user = { name: '', email: settings.username };
    }
    return true;
  } catch (err) {
    state.error = describe(err).message;
    return false;
  }
}

function disconnect() {
  state.client = null;
  state.user = null;
  state.error = null;
  state.tried = true;
}

// Connects once on first use when .env has credentials. A failed attempt is not retried until Settings asks.
async function ensureConnected() {
  if (state.client) return state.client;
  if (!state.tried && configured()) await connect();
  return state.client;
}

function connection() {
  return {
    connected: Boolean(state.client),
    email: state.user ? state.user.email : '',
    name: state.user ? state.user.name : '',
    error: state.error,
    configured: configured()
  };
}

// Turns any SDK error into { message, errors } for an .mh-alert-danger and field errors.
function describe(err) {
  if (err instanceof MeetHourValidationError) return { message: err.message, errors: err.errors || {}, status: 422 };
  if (err instanceof MeetHourApiError) {
    const status = err.status ? ` (HTTP ${err.status})` : '';
    return { message: err.message + status, errors: err.errors || {}, status: err.status };
  }
  if (err instanceof MeetHourNetworkError) {
    return { message: `Could not reach Meet Hour at ${settings.baseUrl}: ${err.message}`, errors: {} };
  }
  return { message: err && err.message ? err.message : String(err), errors: {} };
}

function track(fn) {
  const calls = [];
  return requestCalls.run(calls, async () => ({ result: await fn(), calls }));
}

function updateSettings(input) {
  for (const key of ['clientId', 'username', 'apiKey', 'baseUrl']) {
    if (typeof input[key] === 'string') settings[key] = input[key].trim();
  }
  // Empty secret fields keep the stored value, so the form never has to echo them back.
  if (input.clientSecret) settings.clientSecret = input.clientSecret;
  if (input.password) settings.password = input.password;
  settings.baseUrl = (settings.baseUrl || 'https://api.meethour.io').replace(/\/+$/, '');
}

function publicSettings() {
  return {
    clientId: settings.clientId,
    username: settings.username,
    apiKey: settings.apiKey,
    baseUrl: settings.baseUrl,
    hasClientSecret: Boolean(settings.clientSecret),
    hasPassword: Boolean(settings.password)
  };
}

module.exports = {
  ENDPOINTS,
  MODULE_METHODS,
  hasEndpoint,
  settings,
  state,
  configured,
  connect,
  disconnect,
  ensureConnected,
  connection,
  describe,
  track,
  newClient,
  redact,
  updateSettings,
  publicSettings
};
