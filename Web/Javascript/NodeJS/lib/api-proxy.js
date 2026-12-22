'use strict';
// The /api backend the browser examples (React, Angular, jQuery, Generic JS, Flutter web, mobile) use.
// The client secret and password stay here: the browser gets an access token, or a meeting JWT, and calls
// the Meet Hour API through /api/v1.2/... so it never needs CORS on api.meethour.io.
//
//   GET  /api/config               -> { configured, api_key, base_url, conference_domain }
//   POST /api/token                -> { access_token, token_type, expires_in, user }
//   POST /api/jwt                  -> { jwt, pcode }   body { meeting_id, contact_id? }
//   GET  /api/endpoints            -> the SDK's endpoint table, for API explorers
//   GET  /api/webhooks/events      -> the last webhook events this server received
//   POST /api/v1.2/<path>          -> the same endpoint on Meet Hour, called with the SDK (Bearer token required)
//   POST /api/v1.3/<path>
const express = require('express');
const multer = require('multer');
const mh = require('./meethour');
const webhooks = require('./webhooks');
const u = require('./util');

const LOCAL_ORIGIN = /^https?:\/\/(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/;

function allowedOrigin(origin) {
  if (!origin) return false;
  const list = (process.env.CORS_ORIGINS || '').split(',').map(s => s.trim()).filter(Boolean);
  return list.length ? list.includes(origin) : LOCAL_ORIGIN.test(origin);
}

function cors(req, res, next) {
  const origin = req.get('origin');
  if (allowedOrigin(origin)) {
    res.set('Access-Control-Allow-Origin', origin);
    res.set('Vary', 'Origin');
    res.set('Access-Control-Allow-Headers', 'Authorization, Content-Type, Accept');
    res.set('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    res.set('Access-Control-Max-Age', '600');
  }
  if (req.method === 'OPTIONS') return res.sendStatus(204);
  return next();
}

function fail(res, status, message, extra = {}) {
  return res.status(status).json({ success: false, message, ...extra });
}

function sendError(res, err) {
  const d = mh.describe(err);
  if (err && err.name === 'MeetHourValidationError') return fail(res, 422, d.message, { errors: d.errors });
  if (err && err.name === 'MeetHourApiError') {
    const body = err.body && typeof err.body === 'object' ? err.body : { success: false, message: err.message };
    return res.status(err.status >= 400 ? err.status : 400).json(body);
  }
  return fail(res, 502, d.message);
}

async function serverClient(res) {
  if (!mh.configured()) {
    fail(res, 503, 'This backend has no Meet Hour credentials. Set MEETHOUR_CLIENT_ID, MEETHOUR_CLIENT_SECRET, MEETHOUR_USERNAME and MEETHOUR_PASSWORD in NodeJS/.env, or use its Settings page.');
    return null;
  }
  let client = mh.state.client;
  if (!client) {
    await mh.connect();
    client = mh.state.client;
  }
  if (!client) {
    fail(res, 502, mh.connection().error || 'Could not sign in to Meet Hour.');
    return null;
  }
  return client;
}

// Finds the SDK endpoint for /api/<version>/<path>.
function endpointFor(version, path, method) {
  for (const [name, def] of Object.entries(mh.ENDPOINTS)) {
    if (def.http !== method) continue;
    if (def.versioned && version === 'v1.2' && def.path === path) return name;
    if (!def.versioned && def.path === `api/${version}/${path}`) return name;
  }
  return null;
}

const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 10 * 1024 * 1024 } });

// The browser SDK sends uploads (webinar banner, registration media) as multipart/form-data. Nested fields
// arrive in bracket notation and are parsed back into objects; files go to the SDK as { data, filename, contentType }.
function multipart(req, res, next) {
  if (!req.is('multipart/form-data')) return next();
  return upload.any()(req, res, err => {
    if (err) return next(err);
    for (const f of req.files || []) req.body[f.fieldname] = { data: f.buffer, filename: f.originalname, contentType: f.mimetype };
    return next();
  });
}

function router() {
  const r = express.Router();
  r.use(cors);
  r.use(express.json({ limit: '2mb' }));
  r.use(multipart);

  r.get('/config', (req, res) => {
    res.json({
      configured: mh.configured(),
      connected: mh.connection().connected,
      api_key: mh.settings.apiKey,
      base_url: mh.settings.baseUrl,
      conference_domain: 'meethour.io'
    });
  });

  r.post('/token', async (req, res) => {
    const client = await serverClient(res);
    if (!client) return undefined;
    try {
      if (mh.state.expiresAt && Date.now() > mh.state.expiresAt - 60000) {
        const t = await client.refreshToken();
        mh.state.expiresAt = Date.now() + (Number(t.expires_in) || 0) * 1000;
      }
    } catch (err) {
      if (!(await mh.connect())) return fail(res, 502, mh.connection().error);
    }
    const c = mh.state.client;
    return res.json({
      access_token: c.accessToken,
      token_type: 'Bearer',
      expires_in: mh.state.expiresAt ? Math.max(0, Math.round((mh.state.expiresAt - Date.now()) / 1000)) : null,
      user: { email: mh.connection().email, name: mh.connection().name }
    });
  });

  r.post('/jwt', async (req, res) => {
    const meetingId = String((req.body && req.body.meeting_id) || '').trim();
    if (!meetingId) return fail(res, 422, 'meeting_id is required.', { errors: { meeting_id: ['The meeting_id field is required.'] } });
    const client = await serverClient(res);
    if (!client) return undefined;
    try {
      const body = { meeting_id: meetingId };
      if (req.body.contact_id) body.contact_id = Number(req.body.contact_id) || req.body.contact_id;
      const jwt = await client.generateJwt(body);
      let pcode = '';
      try {
        const view = await client.viewMeeting({ meeting_id: meetingId });
        pcode = u.first(u.objFrom(view, ['meeting']), ['pcode', 'passcode'], '');
      } catch (e) {
        pcode = '';
      }
      return res.json({ jwt: u.first(jwt, ['jwt'], u.first(jwt.data || {}, ['jwt'], '')), pcode });
    } catch (err) {
      return sendError(res, err);
    }
  });

  r.get('/endpoints', (req, res) => res.json({ modules: mh.MODULE_METHODS, endpoints: mh.ENDPOINTS }));

  r.get('/webhooks/events', (req, res) => res.json({ events: webhooks.list() }));

  r.all('/:version/*path', async (req, res) => {
    const { version } = req.params;
    if (version !== 'v1.2' && version !== 'v1.3') return fail(res, 404, 'Not found.');
    const path = [].concat(req.params.path).join('/');
    const name = endpointFor(version, path, req.method);
    if (!name) return fail(res, 404, `No SDK endpoint for ${req.method} /api/${version}/${path}.`);
    const def = mh.ENDPOINTS[name];
    const auth = req.get('authorization') || '';
    const token = auth.replace(/^Bearer\s+/i, '').trim();
    if (def.auth && !token) return fail(res, 401, 'Missing access token. POST /api/token first.');
    const client = mh.newClient({ accessToken: token || undefined });
    try {
      const answer = await client.call(name, req.method === 'GET' ? req.query : req.body || {});
      // Text answers (exportRegistrants returns CSV) are passed on as they are.
      if (typeof answer === 'string') return res.type(def.response === 'text' ? 'text/csv' : 'text/plain').send(answer);
      return res.json(answer);
    } catch (err) {
      return sendError(res, err);
    }
  });

  r.use((req, res) => fail(res, 404, 'Not found.'));
  return r;
}

module.exports = { router, endpointFor };
