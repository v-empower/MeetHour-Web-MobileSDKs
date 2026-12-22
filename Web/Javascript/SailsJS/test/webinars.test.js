'use strict';
// Sails.js: Webinars page against a fake Meet Hour API: every tab renders and every form calls the right SDK endpoint.
// Methods the installed SDK doesn't have yet must show the "waiting for the SDK" notice instead.
const test = require('node:test');
const assert = require('node:assert');
const http = require('node:http');
const path = require('node:path');
const { spawn } = require('node:child_process');
const { ENDPOINTS } = require('meet-hour-react-web-sdk/server');

const hits = [];
const answers = {
  'oauth/token': { access_token: 'test-token', refresh_token: 'r', expires_in: 3600, token_type: 'Bearer' },
  'api/v1.2/customer/user_details': { success: true, data: { email: 'host@example.test', name: 'Host' } },
  'api/v1.2/webinar/list': { success: true, schedules: [{ meeting_id: 'W100', title: 'Launch', startAt: '2027-01-10 10:00:00', timezone: 'UTC' }] },
  'api/v1.2/webinar/view': { success: true, webinar: { title: 'Launch', startAt: '2027-01-10 10:00:00', endAt: '2027-01-10 11:00:00', timezone: 'UTC' } },
  'api/v1.2/webinar/token': { success: true, url: 'https://meethour.io/W100?jwt=x' },
  'api/v1.2/webinar/registration/view': { success: true, room: 'W100', registration: { mode: 'page', open: 1, capacity: 100, fields: { phone: 'required', org: 'optional' },
    questions: [{ label: 'Why are you joining?', type: 'text', required: true }], highlights: ['Live demo'], price: { amount: 2500, currency: 'usd' }, reminders: [60, 15] } },
  'api/v1.2/webinar/registrants/list': { success: true, registrants: [{ id: 7, first_name: 'Ada', last_name: 'Lovelace', email: 'ada@example.test', created_at: '2027-01-01' }] },
  'api/v1.2/webinar/registrants/view': { success: true, registrant: { first_name: 'Ada', email: 'ada@example.test', join_url: 'https://meethour.io/W100?r=7' } },
  'api/v1.2/webinar/registrants/import': { success: true, added: 2, already: 1, skipped: 0, errors: [] },
  'api/v1.2/webinar/registrants/export': 'email,first_name\nada@example.test,Ada\n',
  'api/v1.2/webinar/payments/list': { success: true, payments: [{ name: 'Ada', email: 'ada@example.test', amount: 2500, currency: 'usd', gateway: 'stripe', status: 'paid', paid_at: '2027-01-02' }] },
  'api/v1.2/customer/groups': { success: true, groups: [{ id: 3, name: 'Customers' }] }
};
// Until portal PR #1581 is deployed the participants endpoints answer 404.
const notDeployed = new Set(['api/v1.2/webinar/participants/list', 'api/v1.2/webinar/participants/add']);

let api;
let child;
let base;
const mh = { hasEndpoint: name => Object.prototype.hasOwnProperty.call(ENDPOINTS, name) };

test.before(async () => {
  api = http.createServer((req, res) => {
    const chunks = [];
    req.on('data', c => chunks.push(c));
    req.on('end', () => {
      const path = req.url.replace(/^\//, '').split('?')[0];
      hits.push({ path, type: req.headers['content-type'] || '', body: Buffer.concat(chunks).toString('utf8') });
      if (notDeployed.has(path)) { res.writeHead(404, { 'Content-Type': 'application/json' }); return res.end('{"message":"Not Found"}'); }
      const a = answers[path] || { success: true, message: 'ok' };
      if (typeof a === 'string') { res.writeHead(200, { 'Content-Type': 'text/csv' }); return res.end(a); }
      res.writeHead(200, { 'Content-Type': 'application/json' });
      return res.end(JSON.stringify(a));
    });
  });
  await new Promise(r => api.listen(0, '127.0.0.1', r));
  const port = 14370 + Math.floor(Math.random() * 500);
  base = `http://127.0.0.1:${port}`;
  const env = { ...process.env, PORT: String(port), LOG_LEVEL: 'warn', MEETHOUR_CLIENT_ID: 'id', MEETHOUR_CLIENT_SECRET: 'secret',
    MEETHOUR_USERNAME: 'host@example.test', MEETHOUR_PASSWORD: 'pw', MEETHOUR_API_KEY: 'key', MEETHOUR_BASE_URL: `http://127.0.0.1:${api.address().port}` };
  child = spawn(process.execPath, ['app.js'], { cwd: path.join(__dirname, '..'), env });
  await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('Sails did not lift in 30 s')), 30000);
    child.stdout.on('data', d => { if (String(d).includes('Meet Hour Sails.js example')) { clearTimeout(timer); resolve(); } });
    child.on('exit', code => reject(new Error(`Sails exited with ${code}`)));
  });
});
test.after(() => { child.kill(); api.close(); });

const page = async path => (await fetch(base + path)).text();
async function post(fields, file) {
  let body;
  if (file) {
    body = new FormData();
    for (const [k, v] of Object.entries(fields)) for (const x of [].concat(v)) body.append(k, x);
    body.append(file.field, new Blob([file.content], { type: file.type }), file.name);
  } else {
    body = new URLSearchParams();
    for (const [k, v] of Object.entries(fields)) for (const x of [].concat(v)) body.append(k, x);
  }
  return fetch(base + '/webinars', { method: 'POST', body, redirect: 'manual' });
}
const lastHit = path => hits.filter(h => h.path === `api/v1.2/${path}`).pop();
const pendingIn = (html, name) => html.includes('Waiting for the SDK') && html.includes(name) || decodeURIComponent(html).includes(`${name} isn't in the installed Meet Hour SDK`);

test('opening a webinar shows the five tabs and role links', async () => {
  const html = await page('/webinars?webinar=W100');
  for (const t of ['Overview', 'Registration', 'Registrants', 'Payments', 'People']) assert.match(html, new RegExp(`role="tab"[^>]*>${t}</a>`), t);
  assert.match(html, /aria-selected="true">Overview/);
  assert.match(html, /https:\/\/meethour\.io\/W100\?jwt=x/);
});

test('Registration tab reads viewRegistration', async () => {
  const html = await page('/webinars?webinar=W100&tab=registration');
  if (mh.hasEndpoint('viewRegistration')) {
    assert.match(html, /<option selected>required<\/option>/);
    assert.match(html, /value="Why are you joining\?"/);
    assert.match(html, /name="price_amount"[^>]*value="25"/);
  } else assert.ok(pendingIn(html, 'viewRegistration'));
});

test('saving registration with a banner sends multipart to updateRegistration', async () => {
  const res = await post({ op: 'registration', webinar: 'W100', tab: 'registration', mode: 'page', open: '1', capacity: '50', field_phone: 'required',
    q_label_0: 'Company size', q_type_0: 'select', q_options_0: '1-10, 11-50', price_amount: '19.5', price_currency: 'eur', reminder: ['1440', '60'] },
  { field: 'banner', name: 'banner.png', type: 'image/png', content: 'PNG' });
  assert.strictEqual(res.status, 303);
  if (mh.hasEndpoint('updateRegistration')) {
    const h = lastHit('webinar/registration/update');
    assert.ok(h, 'updateRegistration was not called');
    assert.match(h.type, /multipart\/form-data/);
    assert.match(h.body, /banner\.png/);
    assert.match(h.body, /Company size/);
  } else assert.match(decodeURIComponent(res.headers.get('location')), /updateRegistration isn't in the installed/);
});

test('Registrants tab: list, view, resend, delete, bulk delete, import, export', async () => {
  const html = await page('/webinars?webinar=W100&tab=registrants&registrant=7');
  assert.match(html, /ada@example\.test/);
  assert.match(html, />Export CSV</);
  assert.match(html, /Customers/);
  const ops = [
    ['resend', { registrant_id: '7' }, 'resendRegistrantEmail', 'webinar/registrants/resend'],
    ['deleteRegistrant', { registrant_id: '7' }, 'deleteRegistrants', 'webinar/registrants/delete'],
    ['bulkDelete', { registrant_ids: ['7', '8'] }, 'deleteRegistrants', 'webinar/registrants/delete'],
    ['import', { csv: 'email,first_name\nbob@example.test,Bob' }, 'importRegistrants', 'webinar/registrants/import']
  ];
  for (const [op, fields, name, path] of ops) {
    const before = hits.length;
    const res = await post({ op, webinar: 'W100', tab: 'registrants', ...fields });
    assert.strictEqual(res.status, 303, op);
    if (mh.hasEndpoint(name)) assert.ok(hits.slice(before).some(h => h.path === `api/v1.2/${path}`), `${op} → ${path}`);
    else assert.match(decodeURIComponent(res.headers.get('location')), new RegExp(`${name} isn't in the installed`), op);
  }
  if (mh.hasEndpoint('deleteRegistrants')) assert.match(lastHit('webinar/registrants/delete').body, /"registrant_ids":\[7,8\]/);
  const added = await post({ op: 'registrant', webinar: 'W100', tab: 'registrants', first_name: 'Cy', email: 'cy@example.test' });
  assert.strictEqual(added.status, 303);
  assert.match(lastHit('webinar/registrants/create').body, /cy@example\.test/);
  const exp = await post({ op: 'export', webinar: 'W100', tab: 'registrants' });
  if (mh.hasEndpoint('exportRegistrants')) {
    assert.strictEqual(exp.status, 200);
    assert.match(exp.headers.get('content-disposition'), /attachment; filename="?webinar-W100-registrants\.csv"?/);
    assert.match(await exp.text(), /ada@example\.test,Ada/);
  } else assert.match(decodeURIComponent(exp.headers.get('location')), /exportRegistrants isn't in the installed/);
});

test('Payments tab formats minor units with the currency', async () => {
  const html = await page('/webinars?webinar=W100&tab=payments');
  if (mh.hasEndpoint('listWebinarPayments')) assert.match(html, /\$25\.00/);
  else assert.ok(pendingIn(html, 'listWebinarPayments'));
});

test('People tab: a 404 shows the info notice, not an error', async () => {
  const html = await page('/webinars?webinar=W100&tab=people');
  if (mh.hasEndpoint('listParticipants')) {
    assert.match(html, /mh-alert mh-alert-info[\s\S]*portal PR #1581/);
    assert.doesNotMatch(html, /mh-alert-danger/);
    const res = await post({ op: 'addParticipant', webinar: 'W100', tab: 'people', name: 'Pat', role: 'panelist', initial_destination: 'backstage', notify: '1' });
    assert.match(decodeURIComponent(res.headers.get('location')), /info=.*portal PR #1581/);
    assert.match(lastHit('webinar/participants/add').body, /"initial_destination":"backstage"/);
  } else assert.ok(pendingIn(html, 'listParticipants'));
});

test('scheduling sends registration and notify with scheduleWebinar', async () => {
  const res = await post({ op: 'schedule', title: 'Launch', start_at: '2027-01-10T10:00', end_at: '2027-01-10T11:00', timezone: 'UTC', visitors: '1',
    registration_mode: 'page', registration_capacity: '200', notify: '1', person_name: ['Mo'], person_email: ['mo@example.test'], person_role: ['moderator'] });
  assert.strictEqual(res.status, 303);
  const body = JSON.parse(lastHit('webinar/schedule').body);
  assert.deepStrictEqual(body.registration, { mode: 'page', capacity: 200 });
  assert.strictEqual(body.notify, 1);
  assert.deepStrictEqual(body.setup, { visitors: true });
  assert.ok(!('enable_visitors_mode' in body));
});
