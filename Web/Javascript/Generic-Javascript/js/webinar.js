/*
 * Webinar registration, registrants, payments and people: request bodies built from the page's forms and the
 * API's answers read back into rows. Same functions as the Node.js example's lib/webinar.js, so every stack
 * builds the same requests. Works in the browser (window.MeetHourWebinar) and in Node (tests).
 */
(function (root) {
  'use strict';
  function arr(v) { return v === undefined || v === null || v === '' ? [] : Array.isArray(v) ? v : [v]; }
  function bool(v) { return v === true || v === 1 || v === '1' || v === 'on' || v === 'true'; }
  function num(v, f) { var n = Number(v); return v !== '' && v !== null && isFinite(n) ? n : (f === undefined ? 0 : f); }
  function text(v, f) { if (f === undefined) f = '—'; if (v === undefined || v === null) return f; var s = String(v).trim(); return s === '' || s === 'null' ? f : s; }
  function first(o, keys, f) { for (var i = 0; i < keys.length; i++) if (o && o[keys[i]] !== undefined && o[keys[i]] !== null && o[keys[i]] !== '') return o[keys[i]]; return f; }
  function listFrom(json, keys) {
    if (!json || typeof json !== 'object') return [];
    for (var i = 0; i < keys.length; i++) {
      if (Array.isArray(json[keys[i]])) return json[keys[i]];
      if (json.data && Array.isArray(json.data[keys[i]])) return json.data[keys[i]];
    }
    return Array.isArray(json.data) ? json.data : [];
  }
  function objFrom(json, key) { return json && json[key] && typeof json[key] === 'object' ? json[key] : (json && json.data && json.data[key]) || {}; }
  function lines(v) { return String(v || '').split(/\r?\n/).map(function (s) { return s.trim(); }).filter(Boolean); }
  function flag(v) { return bool(v) ? 1 : 0; }

  var ROLES = ['moderator', 'panelist', 'presenter', 'participant', 'visitor'];
  var FIELD_KEYS = [['phone', 'Phone'], ['org', 'Organisation'], ['job_title', 'Job title'], ['country', 'Country']];
  var QUESTION_TYPES = ['text', 'textarea', 'number', 'select', 'checkbox'];
  var REMINDERS = [[1440, '1 day before'], [60, '1 hour before'], [15, '15 minutes before']];
  var QUESTION_ROWS = 3;

  function scheduleRegistration(f) {
    var mode = ['page', 'external'].indexOf(f.registration_mode) !== -1 ? f.registration_mode : 'none';
    var registration = { mode: mode };
    if (mode !== 'none' && num(f.registration_capacity, 0) > 0) registration.capacity = num(f.registration_capacity);
    if (mode === 'external') registration.external_url = f.registration_url || '';
    return { registration: registration, notify: flag(f.notify) };
  }

  function registrationBody(f) {
    var mode = ['none', 'page', 'external'].indexOf(f.mode) !== -1 ? f.mode : 'none';
    var fields = {};
    FIELD_KEYS.forEach(function (k) { var v = f['field_' + k[0]]; fields[k[0]] = v === 'optional' || v === 'required' ? v : 'off'; });
    var questions = [];
    for (var i = 0; i < QUESTION_ROWS; i++) {
      var label = String(f['q_label_' + i] || '').trim();
      if (!label) continue;
      var type = QUESTION_TYPES.indexOf(f['q_type_' + i]) !== -1 ? f['q_type_' + i] : 'text';
      var q = { label: label, type: type, required: bool(f['q_required_' + i]) };
      if (type === 'select') q.options = String(f['q_options_' + i] || '').split(',').map(function (s) { return s.trim(); }).filter(Boolean);
      questions.push(q);
    }
    var amount = Number(f.price_amount);
    var body = {
      mode: mode, open: flag(f.open), capacity: num(f.capacity, 0) > 0 ? num(f.capacity) : null,
      closes_at: f.closes_at ? String(f.closes_at).replace('T', ' ') : null, fields: fields, questions: questions, highlights: lines(f.highlights),
      show_speakers: flag(f.show_speakers), show_host: flag(f.show_host), show_seats_left: flag(f.show_seats_left),
      // Free webinars send price null; the API takes the amount in major units.
      price: bool(f.free) || !(amount > 0) ? null : { amount: amount, currency: String(f.price_currency || 'usd').toLowerCase() },
      reminders: arr(f.reminder).map(Number).filter(function (n) { return REMINDERS.some(function (r) { return r[0] === n; }); })
    };
    if (mode === 'external') body.external_url = f.external_url || '';
    if (bool(f.remove_banner)) body.remove_banner = 1;
    return body;
  }

  function registrationValues(resp) {
    var r = objFrom(resp, 'registration');
    var price = r.price && typeof r.price === 'object' ? r.price : null;
    var fields = r.fields && typeof r.fields === 'object' ? r.fields : {};
    var qs = Array.isArray(r.questions) ? r.questions : [];
    var v = {
      mode: r.mode || (bool(r.open) ? 'page' : 'none'), open: bool(r.open), external_url: r.external_url || '', capacity: r.capacity || '',
      closes_at: r.closes_at ? String(r.closes_at).replace(' ', 'T').slice(0, 16) : '', highlights: (Array.isArray(r.highlights) ? r.highlights : []).join('\n'),
      show_speakers: bool(r.show_speakers), show_host: bool(r.show_host), show_seats_left: bool(r.show_seats_left), free: !price,
      // The detail answers in minor units (cents); the form edits major units.
      price_amount: price ? Number(price.amount) / 100 : '', price_currency: price ? String(price.currency || 'usd').toLowerCase() : 'usd',
      reminders: (Array.isArray(r.reminders) ? r.reminders : []).map(Number), banner_url: r.banner_url || ''
    };
    FIELD_KEYS.forEach(function (k) { v['field_' + k[0]] = fields[k[0]] || 'off'; });
    for (var i = 0; i < QUESTION_ROWS; i++) {
      var q = qs[i] || {};
      v['q_label_' + i] = q.label || ''; v['q_type_' + i] = q.type || 'text'; v['q_required_' + i] = bool(q.required);
      v['q_options_' + i] = Array.isArray(q.options) ? q.options.join(', ') : '';
    }
    return v;
  }

  function registrantRows(resp) {
    return listFrom(resp, ['registrants']).map(function (x) {
      return { id: first(x, ['id', 'registrant_id'], ''), name: [x.first_name, x.last_name].filter(Boolean).join(' ') || text(x.name),
        email: text(x.email, ''), at: text(first(x, ['registered_at', 'created_at'], null)) };
    });
  }

  function parseRegistrantsCsv(csv) {
    var rows = lines(csv).map(function (l) { return l.split(',').map(function (s) { return s.trim(); }); });
    if (!rows.length) return [];
    var alias = { firstname: 'first_name', first: 'first_name', lastname: 'last_name', last: 'last_name', organisation: 'org', organization: 'org', company: 'org', job: 'job_title', title: 'job_title' };
    var head = rows[0].map(function (h) { return h.toLowerCase().replace(/\s+/g, '_'); });
    var hasHeader = head.indexOf('email') !== -1;
    var cols = (hasHeader ? head : ['email', 'first_name', 'last_name']).map(function (h) { return alias[h] || h; });
    return (hasHeader ? rows.slice(1) : rows).map(function (cells) {
      var r = {};
      cols.forEach(function (k, i) { if (cells[i]) r[k] = cells[i]; });
      return r;
    }).filter(function (r) { return r.email; });
  }

  function importSummary(d) {
    d = d || {};
    var errors = (Array.isArray(d.errors) ? d.errors : []).map(function (e) { return (e.email || '?') + ': ' + (e.message || 'error'); });
    return 'Import: ' + num(d.added, 0) + ' added, ' + num(d.already, 0) + ' already registered, ' + num(d.skipped, 0) + ' skipped' + (errors.length ? '. Errors: ' + errors.join('; ') : '.');
  }

  function formatAmount(minor, currency) {
    var cur = String(currency || 'usd').toUpperCase(), major = Number(minor || 0) / 100;
    try { return new Intl.NumberFormat('en', { style: 'currency', currency: cur }).format(major); } catch (e) { return major.toFixed(2) + ' ' + cur; }
  }

  function paymentRows(resp) {
    return listFrom(resp, ['payments']).map(function (p) {
      return { name: text(p.name), email: text(p.email, ''), amount: formatAmount(p.amount, p.currency), gateway: text(p.gateway), status: text(p.status), paidAt: text(p.paid_at) };
    });
  }

  function participantRows(resp) {
    return listFrom(resp, ['participants']).map(function (p) {
      return { id: first(p, ['id'], ''), name: text(p.name), email: text(p.email, ''), role: text(p.role, 'participant'),
        destination: text(first(p, ['initialDestination', 'initial_destination'], null), 'main'), joinUrl: first(p, ['joinUrl', 'join_url', 'mainJoinUrl'], '') };
    });
  }

  function participantBody(f) {
    var body = { name: f.name, role: ROLES.indexOf(f.role) !== -1 ? f.role : 'participant', notify: flag(f.notify), initial_destination: f.initial_destination === 'backstage' ? 'backstage' : 'main' };
    if (f.email) body.email = f.email;
    return body;
  }

  // updateRegistration request(s) for a save. Multipart leaves empty lists out, so when a banner is uploaded in
  // the same save as a cleared list (reminders, questions, highlights), the settings go first as JSON and the
  // banner in a second call.
  function registrationRequests(body, banner) {
    if (!banner) return [body];
    var hasEmptyList = Object.keys(body).some(function (k) { return Array.isArray(body[k]) && !body[k].length; });
    if (!hasEmptyList) return [Object.assign({}, body, { banner: banner })];
    var second = { banner: banner };
    ['room', 'meeting_id'].forEach(function (k) { if (body[k] !== undefined) second[k] = body[k]; });
    return [body, second];
  }

  function exportFilename(id) { return 'registrants-' + id + '.csv'; }

  var PEOPLE_NOT_DEPLOYED = 'Managing people on an existing webinar needs portal PR #1581, which isn\'t deployed on this API yet. Role links on the Overview tab still work.';
  function isNotDeployed(err) { return Boolean(err && (err.status === 404 || /HTTP 404/.test(err.message || ''))); }

  var api = {
    ROLES: ROLES, FIELD_KEYS: FIELD_KEYS, QUESTION_TYPES: QUESTION_TYPES, REMINDERS: REMINDERS, QUESTION_ROWS: QUESTION_ROWS, PEOPLE_NOT_DEPLOYED: PEOPLE_NOT_DEPLOYED,
    scheduleRegistration: scheduleRegistration, registrationBody: registrationBody, registrationValues: registrationValues, registrantRows: registrantRows,
    parseRegistrantsCsv: parseRegistrantsCsv, importSummary: importSummary, formatAmount: formatAmount, paymentRows: paymentRows,
    participantRows: participantRows, participantBody: participantBody, isNotDeployed: isNotDeployed,
    registrationRequests: registrationRequests, exportFilename: exportFilename
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.MeetHourWebinar = api;
})(typeof window !== 'undefined' ? window : this);
