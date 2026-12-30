'use strict';
// Webinar registration, registrants, payments and people: request bodies built from the page's forms and the
// API's answers read back into rows. Plain functions, so every stack builds the same requests.
const u = require('./util');

const ROLES = ['moderator', 'panelist', 'presenter', 'participant', 'visitor'];
const FIELD_KEYS = [['phone', 'Phone'], ['org', 'Organisation'], ['job_title', 'Job title'], ['country', 'Country']];
const QUESTION_TYPES = ['text', 'textarea', 'number', 'select', 'checkbox'];
const REMINDERS = [[1440, '1 day before'], [60, '1 hour before'], [15, '15 minutes before']];
const QUESTION_ROWS = 3;

const lines = v => String(v || '').split(/\r?\n/).map(s => s.trim()).filter(Boolean);
const flag = v => (u.bool(v) ? 1 : 0);

// Schedule form → `registration` and `notify` for scheduleWebinar.
function scheduleRegistration(f) {
  const mode = ['page', 'external'].includes(f.registration_mode) ? f.registration_mode : 'none';
  const registration = { mode };
  if (mode !== 'none' && u.num(f.registration_capacity, 0) > 0) registration.capacity = u.num(f.registration_capacity);
  if (mode === 'external') registration.external_url = f.registration_url || '';
  return { registration, notify: flag(f.notify) };
}

// Registration tab form → updateRegistration body. A chosen banner file is added by the caller (multipart).
function registrationBody(f) {
  const mode = ['none', 'page', 'external'].includes(f.mode) ? f.mode : 'none';
  const fields = {};
  FIELD_KEYS.forEach(([k]) => { fields[k] = ['optional', 'required'].includes(f[`field_${k}`]) ? f[`field_${k}`] : 'off'; });
  const questions = [];
  for (let i = 0; i < QUESTION_ROWS; i++) {
    const label = String(f[`q_label_${i}`] || '').trim();
    if (!label) continue;
    const type = QUESTION_TYPES.includes(f[`q_type_${i}`]) ? f[`q_type_${i}`] : 'text';
    const q = { label, type, required: u.bool(f[`q_required_${i}`]) };
    if (type === 'select') q.options = String(f[`q_options_${i}`] || '').split(',').map(s => s.trim()).filter(Boolean);
    questions.push(q);
  }
  const amount = Number(f.price_amount);
  const body = {
    mode,
    open: flag(f.open),
    capacity: u.num(f.capacity, 0) > 0 ? u.num(f.capacity) : null,
    closes_at: f.closes_at ? String(f.closes_at).replace('T', ' ') : null,
    fields,
    questions,
    highlights: lines(f.highlights),
    show_speakers: flag(f.show_speakers),
    show_host: flag(f.show_host),
    show_seats_left: flag(f.show_seats_left),
    // Free webinars send price null; the API takes the amount in major units.
    price: u.bool(f.free) || !(amount > 0) ? null : { amount, currency: String(f.price_currency || 'usd').toLowerCase() },
    reminders: u.arr(f.reminder).map(Number).filter(n => REMINDERS.some(([m]) => m === n))
  };
  if (mode === 'external') body.external_url = f.external_url || '';
  if (u.bool(f.remove_banner)) body.remove_banner = 1;
  return body;
}

// viewRegistration answer → values for the Registration form.
function registrationValues(resp) {
  const r = u.objFrom(resp, ['registration']);
  const price = r.price && typeof r.price === 'object' ? r.price : null;
  const fields = r.fields && typeof r.fields === 'object' ? r.fields : {};
  const qs = Array.isArray(r.questions) ? r.questions : [];
  const values = {
    mode: r.mode || (u.bool(r.open) ? 'page' : 'none'),
    open: u.bool(r.open),
    external_url: r.external_url || '',
    capacity: r.capacity || '',
    closes_at: r.closes_at ? String(r.closes_at).replace(' ', 'T').slice(0, 16) : '',
    highlights: (Array.isArray(r.highlights) ? r.highlights : []).join('\n'),
    show_speakers: u.bool(r.show_speakers),
    show_host: u.bool(r.show_host),
    show_seats_left: u.bool(r.show_seats_left),
    free: !price,
    // The detail answers in minor units (cents); the form edits major units.
    price_amount: price ? Number(price.amount) / 100 : '',
    price_currency: price ? String(price.currency || 'usd').toLowerCase() : 'usd',
    reminders: (Array.isArray(r.reminders) ? r.reminders : []).map(Number),
    banner_url: r.banner_url || '',
    registered: u.num(u.first(r, ['registered', 'registrants_count', 'count'], 0), 0)
  };
  FIELD_KEYS.forEach(([k]) => { values[`field_${k}`] = fields[k] || 'off'; });
  for (let i = 0; i < QUESTION_ROWS; i++) {
    const q = qs[i] || {};
    values[`q_label_${i}`] = q.label || '';
    values[`q_type_${i}`] = q.type || 'text';
    values[`q_required_${i}`] = u.bool(q.required);
    values[`q_options_${i}`] = Array.isArray(q.options) ? q.options.join(', ') : '';
  }
  return values;
}

function registrantRows(resp) {
  return u.listFrom(resp, ['registrants']).map(x => ({
    id: u.first(x, ['id', 'registrant_id'], ''),
    name: [x.first_name, x.last_name].filter(Boolean).join(' ') || u.text(x.name),
    email: u.text(x.email, ''),
    at: u.text(u.first(x, ['registered_at', 'created_at'], null)),
    status: u.text(u.first(x, ['status', 'payment_status'], null), '')
  }));
}

// Pasted or uploaded CSV → registrants for importRegistrants. A header row is optional.
function parseRegistrantsCsv(csv) {
  const rows = lines(csv).map(l => l.split(',').map(s => s.trim()));
  if (!rows.length) return [];
  const alias = { firstname: 'first_name', first: 'first_name', lastname: 'last_name', last: 'last_name', organisation: 'org', organization: 'org', company: 'org', job: 'job_title', title: 'job_title' };
  const head = rows[0].map(h => h.toLowerCase().replace(/\s+/g, '_'));
  const hasHeader = head.includes('email');
  const cols = (hasHeader ? head : ['email', 'first_name', 'last_name']).map(h => alias[h] || h);
  return (hasHeader ? rows.slice(1) : rows).map(cells => {
    const r = {};
    cols.forEach((k, i) => { if (cells[i]) r[k] = cells[i]; });
    return r;
  }).filter(r => r.email);
}

function importSummary(resp) {
  const d = resp || {};
  return {
    added: u.num(d.added, 0), already: u.num(d.already, 0), skipped: u.num(d.skipped, 0),
    errors: (Array.isArray(d.errors) ? d.errors : []).map(e => `${e.email || '?'}: ${e.message || 'error'}`)
  };
}

function formatAmount(minor, currency) {
  const cur = String(currency || 'usd').toUpperCase();
  const major = Number(minor || 0) / 100;
  try {
    return new Intl.NumberFormat('en', { style: 'currency', currency: cur }).format(major);
  } catch (e) {
    return `${major.toFixed(2)} ${cur}`;
  }
}

function paymentRows(resp) {
  return u.listFrom(resp, ['payments']).map(p => ({
    name: u.text(p.name), email: u.text(p.email, ''), amount: formatAmount(p.amount, p.currency),
    gateway: u.text(p.gateway), status: u.text(p.status), paidAt: u.text(p.paid_at)
  }));
}

function participantRows(resp) {
  return u.listFrom(resp, ['participants']).map(p => ({
    id: u.first(p, ['id'], ''), name: u.text(p.name), email: u.text(p.email, ''), role: u.text(p.role, 'participant'),
    destination: u.text(u.first(p, ['initialDestination', 'initial_destination'], null), 'main'),
    joinUrl: u.first(p, ['joinUrl', 'join_url', 'mainJoinUrl'], '')
  }));
}

function participantBody(f) {
  const body = { name: f.name, role: ROLES.includes(f.role) ? f.role : 'participant', notify: flag(f.notify) };
  if (f.email) body.email = f.email;
  body.initial_destination = f.initial_destination === 'backstage' ? 'backstage' : 'main';
  return body;
}

// updateRegistration request(s) for a save. Multipart leaves empty lists out, so when a banner is uploaded in the
// same save as a cleared list (reminders, questions, highlights), the settings go first as JSON and the banner in
// a second call.
function registrationRequests(body, banner) {
  if (!banner) return [body];
  const hasEmptyList = Object.values(body).some(v => Array.isArray(v) && !v.length);
  if (!hasEmptyList) return [{ ...body, banner }];
  const second = { banner };
  for (const k of ['room', 'meeting_id']) if (body[k] !== undefined) second[k] = body[k];
  return [body, second];
}

const exportFilename = id => `registrants-${id}.csv`;

// The participants endpoints arrive with portal PR #1581; until it is deployed the API answers 404.
const PEOPLE_NOT_DEPLOYED = 'Managing people on an existing webinar needs portal PR #1581, which isn\'t deployed on this API yet. Role links on the Overview tab still work.';
const isNotDeployed = err => Boolean(err && (err.status === 404 || /HTTP 404/.test(err.message || '')));

module.exports = {
  ROLES, FIELD_KEYS, QUESTION_TYPES, REMINDERS, QUESTION_ROWS, PEOPLE_NOT_DEPLOYED,
  scheduleRegistration, registrationBody, registrationValues, registrantRows, parseRegistrantsCsv, importSummary,
  formatAmount, paymentRows, participantRows, participantBody, isNotDeployed, registrationRequests, exportFilename
};
