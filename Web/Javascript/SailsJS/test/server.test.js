'use strict';
// Lifts the app without Meet Hour credentials and checks every page and the webhook signature check.
const test = require('node:test');
const assert = require('node:assert');
const crypto = require('node:crypto');
const path = require('node:path');
const { spawn } = require('node:child_process');
const { ROUTES } = require('../api/lib/pages');

const PORT = 13370 + Math.floor(Math.random() * 500);
const base = `http://127.0.0.1:${PORT}`;
let child;

test.before(() => new Promise((resolve, reject) => {
  const env = { ...process.env, PORT: String(PORT), MEETHOUR_WEBHOOK_SECRET: 'test-secret', LOG_LEVEL: 'warn' };
  for (const k of ['MEETHOUR_CLIENT_ID', 'MEETHOUR_CLIENT_SECRET', 'MEETHOUR_USERNAME', 'MEETHOUR_PASSWORD']) env[k] = '';
  child = spawn(process.execPath, ['app.js'], { cwd: path.join(__dirname, '..'), env });
  const timer = setTimeout(() => reject(new Error('Sails did not lift in 30 s')), 30000);
  child.stdout.on('data', d => {
    if (String(d).includes('Meet Hour Sails.js example')) {
      clearTimeout(timer);
      resolve();
    }
  });
  child.on('exit', code => reject(new Error(`Sails exited with ${code}`)));
}));
test.after(() => child && child.kill());

test('every page renders without credentials and says it is not connected', async () => {
  for (const [, route] of ROUTES.filter(r => r[0] === 'GET')) {
    const res = await fetch(base + route);
    const html = await res.text();
    assert.strictEqual(res.status, 200, route);
    assert.match(html, /Meet Hour · Sails\.js/, route);
    assert.match(html, /Not connected/, route);
  }
});

test('kit assets are served', async () => {
  for (const f of ['meethour-ui.css', 'meethour-ui.js', 'example.js']) {
    assert.strictEqual((await fetch(`${base}/assets/${f}`)).status, 200, f);
  }
});

test('webhook signature is checked against the raw body', async () => {
  const body = '{"event_type":"save_meeting_recording","event_id":"e2","data":{"path":"a\\/b"}}';
  const sig = crypto.createHmac('sha256', 'test-secret').update(body).digest('hex');
  const ok = await fetch(`${base}/webhooks/meethour`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Signature': sig }, body });
  assert.strictEqual(ok.status, 200);
  const bad = await fetch(`${base}/webhooks/meethour`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Signature': (sig[0] === '0' ? '1' : '0') + sig.slice(1) }, body });
  assert.strictEqual(bad.status, 401);
  const page = await (await fetch(`${base}/webhooks`)).text();
  assert.match(page, /save_meeting_recording/);
});
