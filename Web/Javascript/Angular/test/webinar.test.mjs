// Webinar request bodies and answers (src/webinar.ts) plus the page's SDK wiring. Run with: npm test (Angular)
import assert from 'node:assert';
import { readFileSync } from 'node:fs';
import test from 'node:test';

import * as W from '../src/app/webinar.ts';

const PAGE = new URL('../src/app/pages/webinars.ts', import.meta.url);

test('Registration form → updateRegistration body', () => {
  const body = W.registrationBody({ mode: 'external', external_url: 'https://e.example', open: '1', capacity: '50', closes_at: '2027-01-09T18:00', field_phone: 'required', field_org: 'optional',
    q_label_0: 'Size', q_type_0: 'select', q_options_0: '1-10, 11-50', q_required_0: '1', q_label_1: '', highlights: 'Demo\nQ&A', show_seats_left: '1',
    price_amount: '19.5', price_currency: 'EUR', reminder: ['1440', '15', '7'], remove_banner: '1' });
  assert.deepStrictEqual(body, { mode: 'external', open: 1, capacity: 50, closes_at: '2027-01-09 18:00', fields: { phone: 'required', org: 'optional', job_title: 'off', country: 'off' },
    questions: [{ label: 'Size', type: 'select', required: true, options: ['1-10', '11-50'] }], highlights: ['Demo', 'Q&A'], show_speakers: 0, show_host: 0, show_seats_left: 1,
    price: { amount: 19.5, currency: 'eur' }, reminders: [1440, 15], external_url: 'https://e.example', remove_banner: 1 });
  assert.strictEqual(W.registrationBody({ free: '1', price_amount: '10' }).price, null);
});

test('viewRegistration answer → form values (minor units back to major)', () => {
  const v = W.registrationValues({ registration: { mode: 'page', open: 1, capacity: 100, fields: { phone: 'required' }, questions: [{ label: 'Why?', type: 'text', required: true }],
    price: { amount: 2500, currency: 'USD' }, reminders: [60], closes_at: '2027-01-09 18:00:00' } });
  assert.strictEqual(v.price_amount, 25);
  assert.strictEqual(v.price_currency, 'usd');
  assert.strictEqual(v.field_phone, 'required');
  assert.strictEqual(v.field_org, 'off');
  assert.strictEqual(v.q_label_0, 'Why?');
  assert.strictEqual(v.closes_at, '2027-01-09T18:00');
  assert.deepStrictEqual(v.reminders, [60]);
});

test('schedule registration, import rows, people bodies, payments and 404', () => {
  assert.deepStrictEqual(W.scheduleRegistration({ registration_mode: 'page', registration_capacity: '200', notify: '1' }), { registration: { mode: 'page', capacity: 200 }, notify: 1 });
  assert.deepStrictEqual(W.scheduleRegistration({}), { registration: { mode: 'none' }, notify: 0 });
  assert.deepStrictEqual(W.parseRegistrantsCsv('Email,First Name,Company\nada@example.test,Ada,ACME\n,NoEmail,ACME'), [{ email: 'ada@example.test', first_name: 'Ada', org: 'ACME' }]);
  assert.deepStrictEqual(W.parseRegistrantsCsv('bob@example.test,Bob,Builder'), [{ email: 'bob@example.test', first_name: 'Bob', last_name: 'Builder' }]);
  assert.strictEqual(W.importSummary({ added: 2, already: 1, skipped: 1, errors: [{ email: 'x@y', message: 'invalid' }] }), 'Import: 2 added, 1 already registered, 1 skipped. Errors: x@y: invalid');
  assert.deepStrictEqual(W.participantBody({ name: 'Pat', role: 'cohost', initial_destination: 'backstage', notify: '1', email: 'p@example.test' }),
    { name: 'Pat', role: 'participant', notify: 1, initial_destination: 'backstage', email: 'p@example.test' });
  assert.strictEqual(W.paymentRows({ payments: [{ amount: 2500, currency: 'usd' }] })[0].amount, '$25.00');
  assert.ok(W.isNotDeployed({ status: 404 }));
  assert.ok(!W.isNotDeployed({ status: 500 }));
});

test('banner saves: one multipart call, or settings first and the banner second when a list is cleared', () => {
  const banner = new Blob(['PNG'], { type: 'image/png' });
  const full = { room: 'W1', mode: 'page', reminders: [60], questions: [{ label: 'Q' }], highlights: ['H'] };
  assert.deepStrictEqual(W.registrationRequests(full, null), [full]);
  assert.deepStrictEqual(W.registrationRequests(full, banner), [{ ...full, banner }]);
  const cleared = { ...full, reminders: [] };
  assert.deepStrictEqual(W.registrationRequests(cleared, banner), [cleared, { banner, room: 'W1' }]);
  assert.strictEqual(W.exportFilename('W1'), 'registrants-W1.csv');
});

test('the page calls every webinar SDK method from the spec', () => {
  const src = readFileSync(PAGE, 'utf8');
  for (const m of ['listWebinars', 'scheduleWebinar', 'viewWebinar', 'deleteWebinar', 'webinarToken', 'createRegistrant', 'listRegistrants',
    'viewRegistration', 'updateRegistration', 'viewRegistrant', 'deleteRegistrants', 'resendRegistrantEmail', 'importRegistrants', 'exportRegistrants',
    'listWebinarPayments', 'listParticipants', 'addParticipant', 'updateParticipant', 'removeParticipant']) {
      assert.match(src, new RegExp(`this\\.api\\.(webinars\\.)?${m}\\(`), m);
  }
  assert.doesNotMatch(src, /sdkCall|Waiting for the SDK/);
});
