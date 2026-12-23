'use strict';
// Webinars page logic (js/pages.js + js/webinar.js) with a fake API: every tab renders and every form calls
// the right SDK method. Run with: node --test test/*.test.js
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const W = require('../js/webinar.js');
const ctx = { window: { MeetHourWebinar: W }, console };
vm.createContext(ctx);
vm.runInContext(fs.readFileSync(path.join(__dirname, '../js/pages.js'), 'utf8'), ctx);
const page = ctx.window.MeetHourPages.pages.webinars;

const answers = {
  listWebinars: { schedules: [{ meeting_id: 'W100', title: 'Launch' }] },
  viewWebinar: { webinar: { title: 'Launch', startAt: '2027-01-10 10:00:00', timezone: 'UTC' } },
  webinarToken: { url: 'https://meethour.io/W100?jwt=x' },
  viewRegistration: { registration: { mode: 'page', open: 1, fields: { phone: 'required' }, questions: [{ label: 'Why?', type: 'text' }], price: { amount: 2500, currency: 'usd' }, reminders: [60] } },
  listRegistrants: { registrants: [{ id: 7, first_name: 'Ada', email: 'ada@example.test' }] },
  listGroups: { groups: [{ id: 3, name: 'Customers' }] },
  importRegistrants: { added: 2, already: 1, skipped: 0, errors: [] },
  exportRegistrants: 'email\nada@example.test\n',
  listWebinarPayments: { payments: [{ name: 'Ada', amount: 2500, currency: 'usd', status: 'paid' }] }
};

function fakeApi(notDeployed = ['listParticipants', 'addParticipant']) {
  const calls = [];
  const downloads = [];
  return {
    calls, downloads, connected: true,
    loadEndpoints: () => Promise.resolve({}),
    download: (name, content, type) => downloads.push({ name, content, type }),
    call(name, body) {
      calls.push({ name, body });
      if (notDeployed.includes(name)) return Promise.reject({ status: 404, message: 'Not Found' });
      return Promise.resolve(answers[name] || { success: true });
    }
  };
}
async function open(tab, api = fakeApi(), extra = {}) {
  const d = await page.load(api, { webinar: 'W100', tab, ...extra });
  return { d, html: page.render(d, {}, api) };
}

test('opening a webinar shows the five tabs and role links', async () => {
  const { html } = await open('overview');
  for (const t of ['Overview', 'Registration', 'Registrants', 'Payments', 'People']) assert.match(html, new RegExp(`role="tab"[^>]*>${t}</a>`), t);
  assert.match(html, /https:\/\/meethour\.io\/W100\?jwt=x/);
});

test('Registration tab is filled from viewRegistration', async () => {
  const { html } = await open('registration');
  assert.match(html, /<option value="required" selected>required<\/option>/);
  assert.match(html, /value="Why\?"/);
  assert.match(html, /name="price_amount"[^>]*value="25"/);
});

test('Registrants, Payments and People tabs render; People 404 shows the info notice', async () => {
  let r = await open('registrants', fakeApi(), { registrant: '7' });
  assert.match(r.html, /ada@example\.test/);
  assert.match(r.html, />Export CSV</);
  assert.match(r.html, /Customers/);
  r = await open('payments');
  assert.match(r.html, /\$25\.00/);
  r = await open('people');
  assert.match(r.html, /mh-alert mh-alert-info[\s\S]*portal PR #1581/);
  assert.ok(!r.d.error);
  assert.doesNotMatch(r.html, /Waiting for the SDK/);
});

test('forms call the right SDK methods', async () => {
  const api = fakeApi();
  const a = page.actions;
  const banner = new Blob(['PNG'], { type: 'image/png' });
  // Highlights left empty: multipart would drop the empty list, so settings and banner go in two calls.
  await a.saveRegistration(api, { webinar: 'W100', mode: 'page', field_phone: 'required', q_label_0: 'Size', q_type_0: 'select', q_options_0: '1-10, 11-50', price_amount: '19.5', reminder: ['1440'], banner });
  let [c1, c2] = api.calls.splice(-2);
  assert.strictEqual(c1.name, 'updateRegistration');
  assert.ok(!('banner' in c1.body));
  assert.deepStrictEqual([...c1.body.highlights], []);
  assert.deepStrictEqual(JSON.parse(JSON.stringify(c1.body.questions)), [{ label: 'Size', type: 'select', required: false, options: ['1-10', '11-50'] }]);
  assert.deepStrictEqual(JSON.parse(JSON.stringify(c1.body.price)), { amount: 19.5, currency: 'usd' });
  assert.deepStrictEqual(Object.keys(c2.body).sort(), ['banner', 'room']);
  assert.strictEqual(c2.body.banner, banner);
  // No list cleared: one call with the banner.
  await a.saveRegistration(api, { webinar: 'W100', mode: 'page', q_label_0: 'Size', highlights: 'Demo', reminder: ['60'], banner });
  let c = api.calls.pop();
  assert.strictEqual(c.body.banner, banner);
  assert.strictEqual(c.name, 'updateRegistration');
  assert.ok(!api.calls.some(x => x.name === 'updateRegistration'), 'one call only');

  await a.bulkDelete(api, { webinar: 'W100', registrant_ids: ['7', '8'] });
  c = api.calls.pop();
  assert.strictEqual(c.name, 'deleteRegistrants');
  assert.deepStrictEqual([...c.body.registrant_ids], [7, 8]);

  await a.resendRegistrant(api, { webinar: 'W100', registrant_id: '7' });
  assert.strictEqual(api.calls.pop().name, 'resendRegistrantEmail');

  const imp = await a.importRegistrants(api, { webinar: 'W100', csv: 'email,first_name\nbob@example.test,Bob', contact_group_id: '3' });
  c = api.calls.pop();
  assert.strictEqual(c.name, 'importRegistrants');
  assert.strictEqual(c.body.contact_group_id, 3);
  assert.match(imp.notice, /2 added, 1 already registered/);

  await a.exportRegistrants(api, { webinar: 'W100' });
  assert.strictEqual(api.calls.pop().name, 'exportRegistrants');
  assert.deepStrictEqual(api.downloads.pop(), { name: 'registrants-W100.csv', content: 'email\nada@example.test\n', type: 'text/csv' });

  await assert.rejects(a.addParticipant(api, { webinar: 'W100', name: 'Pat', role: 'panelist', initial_destination: 'backstage', notify: '1' }), e => e.info && /#1581/.test(e.message));
  c = api.calls.pop();
  assert.strictEqual(c.name, 'addParticipant');
  assert.strictEqual(c.body.initial_destination, 'backstage');

  await a.scheduleWebinar(api, { title: 'Launch', start_at: '2027-01-10T10:00', end_at: '2027-01-10T11:00', visitors: '1', registration_mode: 'page', registration_capacity: '200', notify: '1' });
  c = api.calls.pop();
  assert.strictEqual(c.name, 'scheduleWebinar');
  assert.deepStrictEqual(JSON.parse(JSON.stringify(c.body.registration)), { mode: 'page', capacity: 200 });
  assert.strictEqual(c.body.notify, 1);
});
