'use strict';
// Runs without Meet Hour credentials: checks pages render, /api answers clearly, and webhook signatures.
const test = require('node:test');
const assert = require('node:assert');
const crypto = require('node:crypto');

for (const k of ['MEETHOUR_CLIENT_ID', 'MEETHOUR_CLIENT_SECRET', 'MEETHOUR_USERNAME', 'MEETHOUR_PASSWORD']) delete process.env[k];
process.env.MEETHOUR_WEBHOOK_SECRET = 'test-secret';

const app = require('../server');
const pages = require('../lib/pages');
const { endpointFor } = require('../lib/api-proxy');

let server;
let base;
test.before(() => new Promise(resolve => {
  server = app.listen(0, () => {
    base = `http://127.0.0.1:${server.address().port}`;
    resolve();
  });
}));
test.after(() => server.close());

test('every page renders without credentials and says it is not connected', async () => {
  for (const [method, path] of pages.ROUTES.filter(r => r[0] === 'GET')) {
    const res = await fetch(base + path);
    const html = await res.text();
    assert.strictEqual(res.status, 200, `${method} ${path}`);
    assert.match(html, /class="mh-app"/, path);
    assert.match(html, /Not connected/, path);
    assert.doesNotMatch(html, /at .+\.js:\d+/, `${path} shows a stack trace`);
  }
});

test('/api/token explains the missing credentials', async () => {
  const res = await fetch(`${base}/api/token`, { method: 'POST' });
  assert.strictEqual(res.status, 503);
  assert.match((await res.json()).message, /no Meet Hour credentials/);
});

test('/api/v1.2 needs a bearer token and maps paths to SDK endpoints', async () => {
  const res = await fetch(`${base}/api/v1.2/meeting/upcomingmeetings`, { method: 'POST' });
  assert.strictEqual(res.status, 401);
  assert.strictEqual(endpointFor('v1.2', 'meeting/schedulemeeting', 'POST'), 'scheduleMeeting');
  assert.strictEqual(endpointFor('v1.3', 'customer/meeting_analytics', 'POST'), 'meetingAnalyticsV13');
  assert.strictEqual(endpointFor('v1.2', 'nope', 'POST'), null);
});

test('CORS allows localhost origins only by default', async () => {
  const ok = await fetch(`${base}/api/config`, { headers: { Origin: 'http://localhost:5173' } });
  assert.strictEqual(ok.headers.get('access-control-allow-origin'), 'http://localhost:5173');
  const no = await fetch(`${base}/api/config`, { headers: { Origin: 'https://evil.example' } });
  assert.strictEqual(no.headers.get('access-control-allow-origin'), null);
});

test('webhook signature is checked against the raw body', async () => {
  const body = JSON.stringify({ event_type: 'join_meeting', event_id: 'e1', timestamp: '2026-12-22T10:00:00Z', data: { url: 'a/b' } });
  const good = crypto.createHmac('sha256', 'test-secret').update(body).digest('hex');
  const ok = await fetch(`${base}/webhooks/meethour`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Signature': good }, body });
  assert.strictEqual(ok.status, 200);
  const bad = await fetch(`${base}/webhooks/meethour`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Signature': 'deadbeef' }, body });
  assert.strictEqual(bad.status, 401);
  const list = await (await fetch(`${base}/api/webhooks/events`)).json();
  assert.deepStrictEqual(list.events.map(e => e.signature), ['invalid', 'valid']);
  assert.strictEqual(list.events[1].type, 'join_meeting');
});
