/*
 * Meet Hour browser example: every page, as plain functions. No framework, no build step.
 *
 * Each page is { title, subtitle, nav, methods, load(api, params), render(data, params), actions, after }.
 * `api` is supplied by app.js: api.call(name, body) sends the request through the Node.js example's /api
 * backend with the access token kept in memory. This file is shared by the Generic JavaScript and jQuery
 * examples; only app.js differs.
 */
(function (global) {
  'use strict';

  // ---------- helpers ----------
  function esc(v) {
    return String(v === undefined || v === null ? '' : v)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }
  function listFrom(json, keys) {
    if (!json || typeof json !== 'object') return [];
    for (var i = 0; i < keys.length; i++) {
      var k = keys[i];
      if (Array.isArray(json[k])) return json[k];
      if (json.data && typeof json.data === 'object' && Array.isArray(json.data[k])) return json.data[k];
      if (json[k] && typeof json[k] === 'object' && Array.isArray(json[k].data)) return json[k].data;
    }
    return Array.isArray(json.data) ? json.data : [];
  }
  function objFrom(json, keys) {
    if (!json || typeof json !== 'object') return {};
    for (var i = 0; i < keys.length; i++) {
      var k = keys[i];
      if (json[k] && typeof json[k] === 'object' && !Array.isArray(json[k])) return json[k];
      if (json.data && json.data[k] && typeof json.data[k] === 'object') return json.data[k];
    }
    if (json.data && typeof json.data === 'object' && !Array.isArray(json.data)) return json.data;
    return json;
  }
  function first(obj, keys, fallback) {
    for (var i = 0; i < keys.length; i++) {
      if (obj && obj[keys[i]] !== undefined && obj[keys[i]] !== null && obj[keys[i]] !== '') return obj[keys[i]];
    }
    return fallback;
  }
  function text(v, fallback) {
    if (fallback === undefined) fallback = '—';
    if (v === undefined || v === null) return fallback;
    if (typeof v === 'object') return JSON.stringify(v);
    var s = String(v).trim();
    return s === '' || s === 'null' ? fallback : s;
  }
  function num(v, fallback) { var n = Number(v); return isFinite(n) && v !== '' && v !== null ? n : (fallback === undefined ? 0 : fallback); }
  function bool(v) { return v === true || v === 1 || v === '1' || v === 'on' || v === 'true'; }
  function yesNo(v) { return v === undefined || v === null || v === '' ? '—' : bool(v) ? 'On' : 'Off'; }
  function arr(v) { return v === undefined || v === null || v === '' ? [] : Array.isArray(v) ? v : [v]; }
  function to12h(hhmm) {
    var p = String(hhmm || '00:00').split(':');
    var h = Number(p[0]) || 0;
    var meridiem = h >= 12 ? 'PM' : 'AM';
    h = h % 12 || 12;
    return { time: (h < 10 ? '0' : '') + h + ':' + (p[1] || '00'), meridiem: meridiem };
  }
  function toDmy(ymd) { var p = String(ymd || '').split('-'); return p.length === 3 ? p[2] + '-' + p[1] + '-' + p[0] : ymd; }
  function timezones(resp) {
    var out = listFrom(resp, ['timezones', 'timezone', 'data']).map(function (t) {
      return typeof t === 'string' ? t : first(t, ['value', 'name', 'timezone', 'tz'], '');
    }).filter(Boolean);
    if (out.length) return out;
    try { return Intl.supportedValuesOf('timeZone'); } catch (e) { return ['UTC']; }
  }
  function browserTz() { try { return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'; } catch (e) { return 'UTC'; } }
  function contactName(c) {
    var n = [first(c, ['firstname', 'first_name'], ''), first(c, ['lastname', 'last_name'], '')].join(' ').trim();
    return n || text(c.email);
  }
  // Minutes of a meeting: duration_hr/duration_min, or "H:M" in `duration` (what the list and view endpoints return).
  function minutesOf(m) {
    var hm = /^(\d+):(\d+)$/.exec(String(first(m, ['duration'], '')));
    if (hm) return Number(hm[1]) * 60 + Number(hm[2]);
    return num(m.duration_hr, 0) * 60 + num(m.duration_min, 0);
  }
  function duration(m) {
    var total = minutesOf(m), h = Math.floor(total / 60), mi = total % 60;
    if (total) return ((h ? h + ' h ' : '') + (mi ? mi + ' min' : '')).trim();
    return text(m.duration);
  }
  // Lists return recurrence_type as 1/2/3, view and schedule as "Daily"/"Weekly"/"Monthly".
  function recurrence(m) {
    if (!bool(m.is_recurring)) return '';
    var t = m.recurrence_type || m.recurring_type;
    return { 1: 'Daily', 2: 'Weekly', 3: 'Monthly' }[t] || text(t, 'Recurring');
  }
  // Recurrence of a saved meeting as form values, so editing a series keeps it a series.
  function recurrenceValues(m) {
    var type = recurrence(m).toLowerCase();
    if (['daily', 'weekly', 'monthly'].indexOf(type) === -1) return { recurring_type: 'none' };
    var endDate = String(m.end_date_time || '').slice(0, 10);
    var byDate = String(m.end_by || '').toUpperCase() === 'END_DATETIME' || (!m.end_times && endDate);
    return { recurring_type: type, repeat_interval: num(m.repeat_interval, 1) || 1, weekdays: String(m.weekly_days || '').split(',').filter(Boolean),
      end_by: byDate ? 'date' : 'count', end_date: endDate, end_times: num(m.end_times, 0) || num(m.total_occurrences, 5) || 5 };
  }
  // meeting.settings holds upper-case keys (WHITE_BOARD, PRESENTATION_MODE, ...): an object in viewMeeting, a JSON string in the lists.
  function setting(m, key) {
    var s = parseMaybeJson(m.settings || m.meeting_settings), keys = [key, key.toLowerCase()];
    for (var i = 0; i < keys.length; i++) {
      if (s[keys[i]] !== undefined && s[keys[i]] !== null) return s[keys[i]];
      if (m[keys[i]] !== undefined && m[keys[i]] !== null) return m[keys[i]];
    }
    var options = arr(s.options || m.options).map(String);
    return options.length ? options.indexOf(key) !== -1 : undefined;
  }
  function meetingRow(m) {
    return {
      id: first(m, ['id'], ''), meetingId: first(m, ['meeting_id'], ''),
      topic: text(first(m, ['topic', 'meeting_name', 'title'], null), 'Untitled meeting'),
      starts: text(first(m, ['meeting_at', 'start_time', 'meeting_date'], null)), timezone: text(m.timezone, ''),
      duration: duration(m), recurring: recurrence(m),
      // "When" column in the meeting's time zone (start_time is UTC), with MH.when from meethour-ui.js.
      when: global.MH ? MH.when(first(m, ['start_time', 'meeting_at'], ''), text(m.timezone, '') || undefined) : { day: text(first(m, ['meeting_at', 'start_time'], null)), time: '' },
      initials: global.MH ? MH.initials(first(m, ['topic', 'meeting_name', 'title'], '')) : '',
      passcode: first(m, ['passcode'], ''),
      // pcode is the conference's passcode hash (also in joinURL), not the passcode people type.
      pcode: first(m, ['pcode'], ''),
      // is_editable is 1 when the signed-in user organizes the meeting. Organizers edit, archive and delete;
      // invitees can only decline (cancelMeeting answers 403 to the organizer).
      organizer: m.is_editable === undefined || m.is_editable === null ? true : bool(m.is_editable)
    };
  }
  function parseMaybeJson(v) { if (typeof v !== 'string') return v || {}; try { return JSON.parse(v); } catch (e) { return {}; } }
  function has(list, v) { return arr(list).map(String).indexOf(String(v)) !== -1; }
  function sel(a, b) { return String(a) === String(b) ? ' selected' : ''; }
  function chk(on) { return on ? ' checked' : ''; }
  function dis(on) { return on ? ' disabled' : ''; }
  function qs(params) {
    var parts = [];
    Object.keys(params).forEach(function (k) { if (params[k] !== undefined && params[k] !== '') parts.push(encodeURIComponent(k) + '=' + encodeURIComponent(params[k])); });
    return parts.length ? '?' + parts.join('&') : '';
  }

  // ---------- shared markup ----------
  function empty(heading, txt) { return '<div class="mh-empty"><h3>' + esc(heading) + '</h3>' + (txt ? '<p>' + esc(txt) + '</p>' : '') + '</div>'; }
  function notConnected(what) { return empty('Connect to see ' + what, 'Start the Node.js example with credentials in its .env, then press Connect in Settings.'); }
  function hidden(name, value) { return '<input type="hidden" name="' + esc(name) + '" value="' + esc(value) + '">'; }
  function form(op, inner, opts) {
    opts = opts || {};
    return '<form class="' + (opts.cls || '') + '" data-op="' + op + '"' + (opts.confirm ? ' data-mh-confirm="' + esc(opts.confirm) + '"' : '') +
      (opts.style ? ' style="' + opts.style + '"' : '') + '>' + inner + '</form>';
  }
  function pager(route, params, pageNo, totalPages) {
    var prev = pageNo > 1 ? '<a class="mh-btn mh-btn-sm mh-btn-secondary" href="#/' + route + qs(Object.assign({}, params, { page: pageNo - 1 })) + '">Previous</a>' : '<button class="mh-btn mh-btn-sm mh-btn-secondary" disabled>Previous</button>';
    var next = pageNo < totalPages ? '<a class="mh-btn mh-btn-sm mh-btn-secondary" href="#/' + route + qs(Object.assign({}, params, { page: pageNo + 1 })) + '">Next</a>' : '<button class="mh-btn mh-btn-sm mh-btn-secondary" disabled>Next</button>';
    return '<div class="mh-pagination"><span>Page ' + pageNo + ' of ' + totalPages + '</span><span class="mh-btn-group">' + prev + next + '</span></div>';
  }
  function tabs(items, current) {
    return '<div class="mh-tabs" role="tablist" aria-label="Lists">' + items.map(function (t) {
      return '<a role="tab" href="' + t[2] + '" aria-selected="' + (t[0] === current ? 'true' : 'false') + '">' + esc(t[1]) + '</a>';
    }).join('') + '</div>';
  }
  function kv(rows) {
    return '<dl class="mh-kv">' + rows.map(function (r) { return '<dt>' + esc(r[0]) + '</dt><dd' + (r[2] ? ' class="' + r[2] + '"' : '') + '>' + (r[3] ? r[1] : esc(r[1] || '—')) + '</dd>'; }).join('') + '</dl>';
  }
  function copyBtn(v) { return ' <button type="button" class="mh-btn mh-btn-sm mh-btn-ghost" data-mh-copy="' + esc(v) + '">Copy</button>'; }
  function settled(promise) { return promise.then(function (d) { return { data: d }; }, function (e) { return { error: e }; }); }
  function firstError() { for (var i = 0; i < arguments.length; i++) if (arguments[i] && arguments[i].error) return arguments[i].error; return null; }

  var WEBINAR_ROLES = ['moderator', 'panelist', 'presenter', 'participant', 'visitor'];
  var HOST_PERMISSIONS = [
    ['create_contact', 'Create contacts'], ['get_own_contacts', 'See own contacts'], ['get_all_contacts', 'See all contacts'],
    ['get_own_recordings', 'See own recordings'], ['get_all_recordings', 'See all recordings'],
    ['get_own_analytics', 'See own analytics'], ['get_all_analytics', 'See all analytics'],
    ['get_own_invoice', 'See own invoices'], ['get_all_invoices', 'See all invoices'],
    ['config_settings', 'Conference settings'], ['ui_settings', 'UI settings'], ['theme_settings', 'Theme settings'],
    ['developer_settings', 'Developer settings']
  ];
  var LISTS = { upcoming: 'upcomingMeetings', completed: 'completedMeetings', missed: 'missedMeetings', archived: 'archivedMeetings' };

  // ---------- pages ----------
  var P = {};

  function nextMeetingCard(next) {
    if (!next) {
      return '<section class="mh-next-meeting" aria-label="Next meeting"><div><div class="mh-next-meeting-label">Next meeting</div><div class="mh-next-meeting-title">No upcoming meetings</div>' +
        '<div class="mh-next-meeting-meta mh-empty-next">Schedule one and it shows here.</div></div><div class="mh-btn-group"><a class="mh-btn mh-btn-light" href="#/schedule"><i class="mh-ico mh-ico-plus" aria-hidden="true"></i>Schedule a meeting</a>' +
        '<a class="mh-btn mh-btn-secondary" href="#/meetings">All meetings</a></div></section>';
    }
    return '<section class="mh-next-meeting" aria-label="Next meeting"><div><div class="mh-next-meeting-label">Next meeting</div><div class="mh-next-meeting-title">' + esc(next.topic) + '</div>' +
      '<div class="mh-next-meeting-meta">' + esc([next.when.day, next.when.time, next.duration, next.meetingId].filter(Boolean).join(' · ')) + '</div></div>' +
      '<div class="mh-btn-group"><a class="mh-btn mh-btn-light" href="#/join?meeting_id=' + encodeURIComponent(next.meetingId) + '"><i class="mh-ico mh-ico-join" aria-hidden="true"></i>Join now</a>' +
      '<a class="mh-btn mh-btn-secondary" href="#/meetings">All meetings</a></div></section>';
  }
  function quickActions() {
    return '<div class="mh-quick-actions">' + [['#/schedule', 'schedule', 'light', 'Schedule a meeting', 'Now or for later'], ['#/join', 'join', 'warning', 'Join a meeting', 'By meeting ID'],
      ['#/contacts', 'contacts', 'success', 'Contacts', 'People you invite'], ['#/recordings', 'recordings', 'violet', 'Recordings', 'Cloud recordings']].map(function (q) {
      return '<a class="mh-quick" href="' + q[0] + '"><span class="mh-icon-chip mh-icon-chip-sm mh-icon-chip-' + q[2] + '"><i class="mh-ico mh-ico-' + q[1] + '" aria-hidden="true"></i></span><span>' + q[3] + '<small>' + q[4] + '</small></span></a>';
    }).join('') + '</div>';
  }
  function byStart(a, b) { return String(first(a, ['start_time', 'meeting_at'], '')).localeCompare(String(first(b, ['start_time', 'meeting_at'], ''))); }

  P.home = {
    nav: 'Home', title: 'Welcome', subtitle: 'Connect your Meet Hour developer account, then schedule your first meeting.',
    methods: ['account.getUserDetails', 'account.getDashboard', 'meetings.upcomingMeetings'],
    load: function (api) {
      if (!api.connected) return Promise.resolve({});
      return Promise.all([settled(api.call('getUserDetails', {})), settled(api.call('getDashboard', {})), settled(api.call('upcomingMeetings', { limit: 10, page: 1 }))]).then(function (r) {
        var d = objFrom(r[1].data, ['data']);
        // "Next meeting" card: the earliest of the first page of upcoming meetings.
        var next = listFrom(r[2].data, ['meetings']).slice().sort(byStart)[0];
        return { error: firstError(r[0], r[1], r[2]), next: next ? meetingRow(next) : null, stats: {
          upcoming: num(first(d, ['total_upcoming_meeting', 'upcoming_meetings'], 0)),
          contacts: num(first(d, ['total_user_contacts', 'contacts'], 0)),
          recordings: num(first(d, ['total_user_recordings', 'recordings'], 0)) } };
      });
    },
    render: function (d, p, api) {
      var h = '';
      if (api.connected) h += nextMeetingCard(d.next);
      else {
        h += '<section class="mh-card"><div class="mh-card-header"><h2>Connect your account</h2><span class="mh-badge mh-badge-muted">Not connected</span></div>' +
          '<p class="mh-muted">This page runs in the browser. It asks the Node.js example (' + esc(api.backend) + ') for an access token and keeps it in memory; the client secret and password stay on that server.</p>' +
          '<div class="mh-form-actions mh-mt"><a class="mh-btn" href="#/settings"><i class="mh-ico mh-ico-settings" aria-hidden="true"></i>Open Settings</a></div></section>';
      }
      h += quickActions();
      if (d.stats) {
        h += '<div class="mh-grid mh-grid-3">' + [['Upcoming meetings', d.stats.upcoming], ['Contacts', d.stats.contacts], ['Recordings', d.stats.recordings]].map(function (s) {
          return '<div class="mh-card mh-stat"><span class="mh-stat-label">' + s[0] + '</span><span class="mh-stat-value">' + esc(s[1]) + '</span></div>';
        }).join('') + '</div>';
      }
      h += '<section class="mh-card"><div class="mh-card-header"><h2>Next steps</h2></div><ol>' +
        '<li><a href="#/settings">Connect</a> through the Node.js backend.</li>' +
        '<li><a href="#/schedule">Schedule a meeting</a>, then <a href="#/join">join it</a> as moderator, participant or guest.</li>' +
        '<li>See <a href="#/webhooks">webhooks</a> the backend received.</li><li>Try any endpoint in the <a href="#/explorer">API Explorer</a>.</li></ol>' +
        '<div class="mh-form-actions mh-mt"><a class="mh-btn" href="#/schedule">Next: schedule a meeting</a></div></section>';
      return h;
    }
  };

  P.settings = {
    nav: 'Settings', title: 'Settings', subtitle: 'Your Meet Hour developer credentials. They stay on this server.', noConnectWarning: true,
    methods: ['auth.login (on the backend, POST /api/token)', 'auth.refreshToken (on the backend)'],
    load: function (api) { return api.loadConfig().then(function (c) { return { config: c }; }, function (e) { return { error: e }; }); },
    render: function (d, p, api) {
      var c = d.config || {};
      return '<section class="mh-card"><div class="mh-card-header"><h2>Token backend</h2>' +
        (api.connected ? '<span class="mh-badge mh-badge-success">Connected as ' + esc(api.user.email) + '</span>' : '<span class="mh-badge mh-badge-muted">Not connected</span>') + '</div>' +
        '<p class="mh-muted">The client ID, client secret, username and password live in the Node.js example\'s <code>.env</code>. This page never sees them: it asks that server for an access token and keeps it in memory until you reload.</p>' +
        kv([['Backend URL', api.backend, 'mh-mono'], ['Credentials on the backend', d.config ? (c.configured ? 'Yes' : 'No: fill in NodeJS/.env') : 'Backend not reachable'],
          ['API key (conference script)', c.api_key ? 'Set' : 'Not set'], ['API base URL', c.base_url || '—', 'mh-mono']]) +
        '<div class="mh-form-actions mh-mt">' +
        form('connect', '<button class="mh-btn"' + dis(d.config && !c.configured) + '>' + (api.connected ? 'Reconnect' : 'Save &amp; connect') + '</button>') +
        (api.connected ? form('disconnect', '<button class="mh-btn mh-btn-secondary">Disconnect</button>') : '') + '</div></section>';
    },
    actions: {
      connect: function (api) { return api.connect().then(function () { return { notice: 'Connected as ' + api.user.email }; }); },
      disconnect: function (api) { api.disconnect(); return Promise.resolve({ notice: 'Disconnected. The access token was dropped from memory.' }); }
    }
  };

  P.meetings = {
    nav: 'Meetings', title: 'Meetings', subtitle: 'Upcoming, past, missed and archived meetings.', headerLink: ['#/schedule', 'Schedule a meeting', 'plus'],
    methods: ['meetings.upcomingMeetings', 'meetings.completedMeetings', 'meetings.missedMeetings', 'meetings.archivedMeetings', 'meetings.archiveMeeting', 'meetings.deleteMeeting', 'meetings.cancelMeeting (Decline, invitees only)'],
    load: function (api, p) {
      var tab = LISTS[p.tab] ? p.tab : 'upcoming';
      var pageNo = Math.max(1, num(p.page, 1));
      if (!api.connected) return Promise.resolve({ tab: tab, pageNo: pageNo, rows: [], totalPages: 1 });
      return settled(api.call(LISTS[tab], { limit: 10, page: pageNo })).then(function (r) {
        return { tab: tab, pageNo: pageNo, error: r.error, rows: listFrom(r.data, ['meetings', 'archived_meetings']).map(meetingRow),
          totalPages: Math.max(1, num(first(r.data || {}, ['total_pages'], first((r.data || {}).data || {}, ['total_pages'], 1)), 1)) };
      });
    },
    render: function (d, p, api) {
      var h = '<section class="mh-card">' + tabs([['upcoming', 'Upcoming', '#/meetings?tab=upcoming'], ['completed', 'Completed', '#/meetings?tab=completed'], ['missed', 'Missed', '#/meetings?tab=missed'], ['archived', 'Archived', '#/meetings?tab=archived']], d.tab);
      if (!api.connected) h += notConnected('your meetings');
      else if (!d.rows.length) h += empty('No ' + d.tab + ' meetings', d.tab === 'upcoming' ? 'Schedule one to see it here.' : '');
      else {
        h += '<div class="mh-list-toolbar"><span class="mh-muted" style="font-size:.8125rem">Times in each meeting\'s time zone</span></div>' +
          '<div class="mh-meetings"><div class="mh-meeting-head"><span>When</span><span>Meeting</span><span>Your role</span><span>Actions</span></div>';
        d.rows.forEach(function (m) {
          var id = encodeURIComponent(m.meetingId);
          h += '<div class="mh-meeting-row"><div class="mh-when"><span class="mh-when-day">' + esc(m.when.day) + '</span><span class="mh-when-time">' + esc([m.when.time, m.duration].filter(Boolean).join(' · ')) + '</span></div>' +
            '<div class="mh-meeting-main"><span class="mh-meeting-initials" aria-hidden="true">' + esc(m.initials) + '</span><div class="mh-meeting-text">' +
            '<a class="mh-meeting-title" href="#/meeting?meeting_id=' + id + '">' + esc(m.topic) + '</a>' +
            '<span class="mh-meeting-meta"><span class="mh-mono">' + esc(m.meetingId) + '</span><button type="button" class="mh-link-btn" data-mh-copy="' + esc(m.meetingId) + '" aria-label="Copy meeting ID">Copy</button>' +
            (m.recurring ? '<span class="mh-badge">Recurring · ' + esc(m.recurring) + '</span>' : '') + (m.timezone ? '<span class="mh-muted">' + esc(m.timezone) + '</span>' : '') + '</span></div></div>' +
            '<div class="mh-meeting-role">' + (m.organizer ? '<span class="mh-badge mh-badge-success">Organizer</span>' : '<span class="mh-badge mh-badge-violet">Invited</span>') + '</div>' +
            '<div class="mh-meeting-actions">';
          if (d.tab === 'upcoming') h += '<a class="mh-btn mh-btn-sm" href="#/join?meeting_id=' + id + '">Join</a>';
          h += '<a class="mh-btn mh-btn-sm mh-btn-secondary" href="#/meeting?meeting_id=' + id + '">View</a>';
          if (m.organizer) {
            if (d.tab === 'upcoming') h += '<a class="mh-btn mh-btn-sm mh-btn-secondary" href="#/schedule?meeting_id=' + id + '">Edit</a>';
            if (d.tab !== 'archived') h += form('archive', hidden('meeting_id', m.meetingId) + hidden('id', m.id) + '<button class="mh-btn mh-btn-sm mh-btn-secondary">Archive</button>', { confirm: 'Archive "' + m.topic + '"? It moves to the Archived tab.' });
            h += form('delete', hidden('meeting_id', m.meetingId) + '<button class="mh-btn mh-btn-sm mh-btn-danger-outline">Delete</button>', { confirm: 'Delete "' + m.topic + '" (' + m.meetingId + ') and all its occurrences? This can\'t be undone.' });
          } else if (d.tab === 'upcoming') {
            h += form('decline', hidden('meeting_id', m.meetingId) + '<button class="mh-btn mh-btn-sm mh-btn-danger-outline">Decline</button>', { confirm: 'Decline "' + m.topic + '"? The organizer is told you won\'t attend.' });
          }
          h += '</div></div>';
        });
        h += '</div>';
      }
      return h + pager('meetings', { tab: d.tab }, d.pageNo, d.totalPages) + '</section>';
    },
    actions: {
      decline: function (api, f) { return api.call('cancelMeeting', { meeting_id: f.meeting_id }).then(function () { return { notice: 'Meeting declined.' }; }); },
      archive: function (api, f) { return api.call('archiveMeeting', { id: num(f.id, 0) || f.id, meeting_id: f.meeting_id }).then(function () { return { notice: 'Meeting archived.' }; }); },
      'delete': function (api, f) { return api.call('deleteMeeting', { meeting_id: f.meeting_id }).then(function () { return { notice: 'Meeting deleted.', go: '#/meetings' }; }); }
    }
  };

  var TOOL_KEYS = [['Whiteboard', 'WHITE_BOARD'], ['LivePad', 'LIVEPAD'], ['Presentation mode', 'PRESENTATION_MODE'], ['Share audio', 'SHARE_AUDIO'],
    ['Share video', 'SHARE_VIDEO'], ['Guest join', 'ALLOW_GUEST'], ['Lobby', 'ENABLE_LOBBY'], ['Join anytime', 'JOIN_ANYTIME']];
  function tools(m) { return TOOL_KEYS.map(function (r) { return [r[0], yesNo(setting(m, r[1]))]; }); }

  P.meeting = {
    nav: 'Meetings', title: 'Meeting details', subtitle: 'What the meeting is, who is invited, and its occurrences.',
    methods: ['meetings.viewMeeting', 'meetings.archiveMeeting', 'meetings.deleteMeeting', 'meetings.cancelMeeting (Decline, invitees only)', 'meetings.updateOccurrence', 'meetings.deleteOccurrence'],
    load: function (api, p) {
      if (!api.connected || !p.meeting_id) return Promise.resolve({});
      return settled(api.call('viewMeeting', { meeting_id: p.meeting_id })).then(function (r) {
        if (r.error) return { error: r.error };
        var m = objFrom(r.data, ['meeting']);
        return { m: m, row: meetingRow(m), occurrences: listFrom(r.data, ['occurrences']), attendees: listFrom(r.data, ['meeting_attendees']) };
      });
    },
    render: function (d, p, api) {
      if (!d.m) return api.connected ? '<section class="mh-card">' + empty('Meeting not loaded', 'Open a meeting from the Meetings page.') + '<a class="mh-btn mh-btn-secondary" href="#/meetings">Back to meetings</a></section>' : '<section class="mh-card">' + notConnected('this meeting') + '</section>';
      var m = d.m, row = d.row, id = p.meeting_id, enc = encodeURIComponent(id);
      var link = text(m.joinURL || m.join_url || m.meeting_link, '');
      var h = '<section class="mh-card"><div class="mh-card-header"><h2>' + esc(row.topic) + '</h2><span class="mh-btn-group"><a class="mh-btn mh-btn-sm" href="#/join?meeting_id=' + enc + '">Join</a>' + (row.organizer ? '<a class="mh-btn mh-btn-sm mh-btn-secondary" href="#/schedule?meeting_id=' + enc + '">Edit</a>' : '') + '</span></div>' +
        kv([['Topic', row.topic], ['Meeting ID', esc(id) + copyBtn(id), 'mh-mono', true], ['Passcode', text(m.passcode)], ['Starts', row.starts], ['Time zone', text(m.timezone)],
          ['Duration', row.duration], ['Agenda', text(m.agenda || m.meeting_agenda)], ['Recurring', row.recurring || 'No'],
          ['Join link', link ? '<a href="' + esc(link) + '" target="_blank" rel="noopener">' + esc(link) + '</a>' + copyBtn(link) : '—', '', true]].concat(tools(m))) +
        '<div class="mh-form-actions mh-mt">' + (row.organizer
          ? form('archive', hidden('id', m.id) + '<button class="mh-btn mh-btn-secondary">Archive meeting</button>', { confirm: 'Archive this meeting? It moves to the Archived tab.' }) +
            form('delete', '<button class="mh-btn mh-btn-danger">Delete meeting</button>', { confirm: 'Delete ' + id + ' and all its occurrences? This can\'t be undone.' })
          : form('decline', '<button class="mh-btn mh-btn-secondary">Decline</button>', { confirm: 'Decline this meeting? The organizer is told you won\'t attend.' })) + '</div></section>';
      h += '<section class="mh-card"><div class="mh-card-header"><h2>Invitees</h2></div>' + (d.attendees.length ? '<div class="mh-table-wrap"><table class="mh-table"><thead><tr><th>Name</th><th>Email</th><th>Role</th></tr></thead><tbody>' +
        d.attendees.map(function (a) { return '<tr><td>' + esc(contactName(a)) + '</td><td>' + esc(text(a.email)) + '</td><td>' + (bool(a.is_host) ? 'Moderator' : 'Participant') + '</td></tr>'; }).join('') + '</tbody></table></div>' : '<p class="mh-muted">Nobody is invited yet.</p>') + '</section>';
      if (row.organizer && (row.recurring || d.occurrences.length > 1)) {
        h += '<section class="mh-card"><div class="mh-card-header"><h2>Occurrences</h2><span class="mh-muted">Change or remove one date of the series.</span></div>' + (d.occurrences.length ? '' : '<p class="mh-muted">No occurrences left.</p>');
        d.occurrences.forEach(function (o) {
          var oid = first(o, ['occurrence_id', 'id'], '');
          h += '<div class="mh-card"><div class="mh-row mh-between"><strong>' + esc(text(first(o, ['meeting_at', 'start_time'], null))) + '</strong><span class="mh-muted mh-mono">#' + esc(oid) + '</span></div>' +
            form('updateOccurrence', hidden('occurrence_id', oid) + hidden('timezone', text(m.timezone, 'UTC')) + '<div class="mh-form-row"><div class="mh-field"><label for="od-' + esc(oid) + '">Date</label><input class="mh-input" id="od-' + esc(oid) + '" name="date" type="date" required></div><div class="mh-field"><label for="ot-' + esc(oid) + '">Time</label><input class="mh-input" id="ot-' + esc(oid) + '" name="time" type="time" required></div></div><div class="mh-form-actions"><button class="mh-btn mh-btn-sm">Edit this occurrence</button></div>', { cls: 'mh-form mh-mt' }) +
            form('deleteOccurrence', hidden('occurrence_id', oid) + '<button class="mh-btn mh-btn-sm mh-btn-ghost">Delete this occurrence</button>', { confirm: 'Remove this occurrence from the series? The other occurrences stay.' }) + '</div>';
        });
        h += '</section>';
      }
      return h;
    },
    actions: {
      decline: function (api, f, p) { return api.call('cancelMeeting', { meeting_id: p.meeting_id }).then(function () { return { notice: 'Meeting declined.' }; }); },
      archive: function (api, f, p) { return api.call('archiveMeeting', { id: num(f.id, 0) || f.id, meeting_id: p.meeting_id }).then(function () { return { notice: 'Meeting archived.', go: '#/meetings?tab=archived' }; }); },
      'delete': function (api, f, p) { return api.call('deleteMeeting', { meeting_id: p.meeting_id }).then(function () { return { notice: 'Meeting deleted.', go: '#/meetings' }; }); },
      updateOccurrence: function (api, f, p) {
        var t = to12h(f.time);
        return api.call('updateOccurrence', { meeting_id: p.meeting_id, occurrence_id: num(f.occurrence_id, 0) || f.occurrence_id, meeting_date: toDmy(f.date), meeting_time: t.time, meeting_meridiem: t.meridiem, timezone: f.timezone })
          .then(function () { return { notice: 'Occurrence updated.' }; });
      },
      deleteOccurrence: function (api, f, p) { return api.call('deleteOccurrence', { meeting_id: p.meeting_id, occurrence_id: num(f.occurrence_id, 0) || f.occurrence_id }).then(function () { return { notice: 'Occurrence deleted.' }; }); }
    }
  };

  function scheduleDefaults(m) {
    var t = new Date(Date.now() + 3600000);
    var pad = function (n) { return (n < 10 ? '0' : '') + n; };
    var d = { meeting_name: '', passcode: String(Math.floor(100000 + Math.random() * 900000)), agenda: '', date: t.getFullYear() + '-' + pad(t.getMonth() + 1) + '-' + pad(t.getDate()),
      time: pad(t.getHours()) + ':00', duration: 60, timezone: browserTz(), attend: [], hostusers: [], options: ['ALLOW_GUEST', 'JOIN_ANYTIME', 'WHITE_BOARD', 'LIVEPAD'],
      presentation_mode: true, share_audio: true, share_video: true, send_calendar_invite: true, recurring_type: 'none', repeat_interval: 1,
      weekdays: [], end_by: 'date', end_date: '', end_times: 5, default_recording_storage: '' };
    if (!m) return d;
    function on(k) { var v = setting(m, k); return v === undefined || bool(v); }
    var start = String(m.start_time || '').split(' ');
    return Object.assign(d, { meeting_name: text(m.topic || m.meeting_name, ''), passcode: text(m.passcode, ''), agenda: text(m.agenda, ''), timezone: text(m.timezone, d.timezone),
      date: start[0] || d.date, time: (start[1] || d.time).slice(0, 5), duration: minutesOf(m) || 60,
      options: ['ALLOW_GUEST', 'ENABLE_LOBBY', 'JOIN_ANYTIME', 'WHITE_BOARD', 'LIVEPAD'].filter(function (k) { return bool(setting(m, k)); }),
      presentation_mode: on('PRESENTATION_MODE'), share_audio: on('SHARE_AUDIO'), share_video: on('SHARE_VIDEO') }, recurrenceValues(m));
  }

  function scheduleBody(f) {
    var t = to12h(f.time), minutes = Math.max(15, num(f.duration, 60));
    var body = { meeting_name: (f.meeting_name || '').trim(), passcode: (f.passcode || '').trim(), agenda: f.agenda || '', meeting_date: toDmy(f.date), meeting_time: t.time, meeting_meridiem: t.meridiem,
      duration_hr: Math.floor(minutes / 60), duration_min: minutes % 60, timezone: f.timezone || 'UTC', attend: arr(f.attend).map(Number).filter(Boolean), hostusers: arr(f.hostusers).map(Number).filter(Boolean),
      options: arr(f.options), presentation_mode: bool(f.presentation_mode) ? 1 : 0, share_audio: bool(f.share_audio) ? 1 : 0, share_video: bool(f.share_video) ? 1 : 0,
      send_calendar_invite: bool(f.send_calendar_invite) ? 1 : 0, is_show_portal: 1 };
    if (f.default_recording_storage) body.default_recording_storage = f.default_recording_storage;
    // The API treats the presence of is_recurring as "recurring", so it is only sent for a series.
    if (f.recurring_type && f.recurring_type !== 'none') {
      body.is_recurring = 1; body.recurring_type = f.recurring_type; body.repeat_interval = Math.max(1, num(f.repeat_interval, 1));
      if (f.recurring_type === 'weekly') body.weeklyWeekDays = arr(f.weekdays).map(Number);
      if (f.recurring_type === 'monthly') { body.monthlyBy = 'BYMONTHDAY'; body.monthlyByDay = num(String(f.date || '').split('-')[2], 1); }
      if (f.end_by === 'count') { body.endBy = 'END_TIMES'; body.end_times = Math.max(1, num(f.end_times, 1)); } else { body.endBy = 'END_DATETIME'; body.end_date_time = f.end_date || f.date; }
    }
    return body;
  }

  P.schedule = {
    nav: 'Schedule', title: 'Schedule', subtitle: 'Create a meeting now, or schedule one for later.',
    methods: ['utility.getTimezones', 'contacts.listContacts', 'meetings.scheduleMeeting', 'meetings.editMeeting', 'meetings.viewMeeting'],
    load: function (api, p) {
      var base = { tz: timezones(null), contacts: [], values: scheduleDefaults(null), editId: p.meeting_id || '' };
      if (!api.connected) return Promise.resolve(base);
      return Promise.all([settled(api.call('getTimezones', {})), settled(api.call('listContacts', { limit: 100, page: 1, exclude_hosts: 0 })),
        p.meeting_id ? settled(api.call('viewMeeting', { meeting_id: p.meeting_id })) : Promise.resolve({})]).then(function (r) {
        base.tz = timezones(r[0].data);
        base.contacts = listFrom(r[1].data, ['contacts']);
        if (r[2].data) base.values = scheduleDefaults(objFrom(r[2].data, ['meeting']));
        base.error = r[2].error || null;
        return base;
      });
    },
    render: function (d, p, api) {
      var v = d.values, e = (d.error && d.error.errors) || {}, h = '';
      function fe(k) { return e[k] ? '<span class="mh-error-text">' + esc([].concat(e[k]).join(' ')) + '</span>' : ''; }
      function inv(k) { return e[k] ? ' aria-invalid="true"' : ''; }
      if (d.created) {
        var c = d.created;
        h += '<section class="mh-card"><div class="mh-alert mh-alert-success"><strong>' + (c.edited ? 'Meeting saved' : 'Meeting scheduled') + '</strong>Share the link or choose how to join.</div>' +
          kv([['Meeting name', c.name], ['Meeting ID', esc(c.meetingId) + copyBtn(c.meetingId), 'mh-mono', true], ['Passcode', c.passcode, 'mh-mono'],
            ['Join link', c.joinUrl ? '<a href="' + esc(c.joinUrl) + '" target="_blank" rel="noopener">' + esc(c.joinUrl) + '</a>' + copyBtn(c.joinUrl) : '—', '', true]]) +
          '<div class="mh-form-actions mh-mt"><a class="mh-btn mh-btn-secondary" href="#/meeting?meeting_id=' + encodeURIComponent(c.meetingId) + '">View meeting</a><a class="mh-btn" href="#/join?meeting_id=' + encodeURIComponent(c.meetingId) + '">Choose how to join</a></div></section>';
      }
      var people = d.contacts.length ? '<div class="mh-form-row">' + [['attend', 'Participants'], ['hostusers', 'Moderators']].map(function (x) {
        return '<div class="mh-field"><label for="f-' + x[0] + '">' + x[1] + '</label><select class="mh-select" id="f-' + x[0] + '" name="' + x[0] + '" multiple size="6">' +
          d.contacts.map(function (c) { return '<option value="' + esc(c.id) + '"' + (has(v[x[0]], c.id) ? ' selected' : '') + '>' + esc(contactName(c)) + (c.email ? ' · ' + esc(c.email) : '') + '</option>'; }).join('') + '</select></div>';
      }).join('') + '</div><p class="mh-hint">Hold Ctrl or Cmd to pick several.</p>' : '<p class="mh-hint">' + (api.connected ? 'No contacts yet. Add some on the Contacts page.' : 'Contacts load once you are connected.') + '</p>';
      var tz = d.tz.indexOf(v.timezone) === -1 ? [v.timezone].concat(d.tz) : d.tz;
      function step(n, title) { return '<fieldset class="mh-section"><legend class="mh-section-title"><span class="mh-step">' + n + '</span>' + title + '</legend>'; }
      function tool(mark, cls, label, name, value, on) { return '<label class="mh-tool"><span class="mh-tool-mark' + (cls ? ' mh-tool-mark-' + cls : '') + '">' + mark + '</span><span>' + label + '</span><input type="checkbox" name="' + name + '" value="' + value + '"' + chk(on) + '></label>'; }
      if (d.editId) h += '<div class="mh-alert mh-alert-info" role="status">Editing meeting <span class="mh-mono">' + esc(d.editId) + '</span>. Saving updates it for everyone invited.</div>';
      h += '<div class="mh-schedule-layout"><form class="mh-form mh-schedule-main" data-op="save" data-schedule>' +
        step(1, 'Basics') +
        '<div class="mh-form-row"><div class="mh-field"><label for="f-name">Meeting name</label><input class="mh-input" id="f-name" name="meeting_name" required placeholder="Weekly sync" value="' + esc(v.meeting_name) + '"' + inv('meeting_name') + '>' + fe('meeting_name') + '</div>' +
        '<div class="mh-field"><label for="f-pass">Passcode</label><input class="mh-input" id="f-pass" name="passcode" required minlength="6" value="' + esc(v.passcode) + '"' + inv('passcode') + '>' + fe('passcode') + '</div></div>' +
        '<div class="mh-field"><label for="f-agenda">Agenda</label><textarea class="mh-textarea" id="f-agenda" name="agenda" rows="2">' + esc(v.agenda) + '</textarea></div></fieldset>' +
        step(2, 'When') +
        '<div class="mh-form-row"><div class="mh-field"><label for="f-date">Date</label><input class="mh-input" id="f-date" name="date" type="date" required value="' + esc(v.date) + '"></div>' +
        '<div class="mh-field"><label for="f-time">Time</label><input class="mh-input" id="f-time" name="time" type="time" required value="' + esc(v.time) + '"></div>' +
        '<div class="mh-field"><label for="f-dur">Duration</label><select class="mh-select" id="f-dur" name="duration">' + [[15, '15 min'], [30, '30 min'], [45, '45 min'], [60, '1 h'], [90, '1 h 30 min'], [120, '2 h'], [180, '3 h']].map(function (x) { return '<option value="' + x[0] + '"' + sel(v.duration, x[0]) + '>' + x[1] + '</option>'; }).join('') + '</select></div>' +
        '<div class="mh-field"><label for="f-tz">Time zone</label><select class="mh-select" id="f-tz" name="timezone">' + tz.map(function (z) { return '<option' + sel(z, v.timezone) + '>' + esc(z) + '</option>'; }).join('') + '</select></div></div>' +
        '<fieldset class="mh-fieldset"><legend>Repeat</legend><div class="mh-form-row">' +
        '<div class="mh-field"><label for="f-rep">Repeats</label><select class="mh-select" id="f-rep" name="recurring_type">' + [['none', 'Does not repeat'], ['daily', 'Daily'], ['weekly', 'Weekly'], ['monthly', 'Monthly']].map(function (x) { return '<option value="' + x[0] + '"' + sel(v.recurring_type, x[0]) + '>' + x[1] + '</option>'; }).join('') + '</select></div>' +
        '<div class="mh-field" data-rec><label for="f-int">Every</label><input class="mh-input" id="f-int" name="repeat_interval" type="number" min="1" max="15" value="' + esc(v.repeat_interval) + '"></div>' +
        '<div class="mh-field" data-rec><label for="f-endby">Ends</label><select class="mh-select" id="f-endby" name="end_by"><option value="date"' + sel(v.end_by, 'date') + '>On a date</option><option value="count"' + sel(v.end_by, 'count') + '>After a number of times</option></select></div>' +
        '<div class="mh-field" data-rec data-end="date"><label for="f-end">End date</label><input class="mh-input" id="f-end" name="end_date" type="date" value="' + esc(v.end_date) + '"></div>' +
        '<div class="mh-field" data-rec data-end="count"><label for="f-times">Times</label><input class="mh-input" id="f-times" name="end_times" type="number" min="1" max="60" value="' + esc(v.end_times) + '"></div></div>' +
        '<div class="mh-checks mh-mt" data-weekdays>' + ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map(function (x, i) { return '<label class="mh-check"><input type="checkbox" name="weekdays" value="' + (i + 1) + '"' + chk(has(v.weekdays, i + 1)) + '> ' + x + '</label>'; }).join('') + '</div>' +
        '<p class="mh-hint mh-mt">Weekdays apply to weekly meetings. Monthly meetings repeat on the same day of the month.</p></fieldset></fieldset>' +
        step(3, 'People') + people + '</fieldset>' +
        step(4, 'Meeting tools') + '<div class="mh-tools">' +
        tool('W', '', 'Whiteboard', 'options', 'WHITE_BOARD', has(v.options, 'WHITE_BOARD')) +
        tool('L', 'warning', 'LivePad', 'options', 'LIVEPAD', has(v.options, 'LIVEPAD')) +
        tool('P', 'success', 'Presentation mode', 'presentation_mode', '1', v.presentation_mode) +
        tool('A', 'violet', 'Share audio', 'share_audio', '1', v.share_audio) +
        tool('V', '', 'Share video', 'share_video', '1', v.share_video) + '</div>' +
        '<div class="mh-checks">' +
        '<label class="mh-check"><input type="checkbox" name="options" value="ALLOW_GUEST"' + chk(has(v.options, 'ALLOW_GUEST')) + '> Guest join</label>' +
        '<label class="mh-check"><input type="checkbox" name="options" value="ENABLE_LOBBY"' + chk(has(v.options, 'ENABLE_LOBBY')) + '> Lobby</label>' +
        '<label class="mh-check"><input type="checkbox" name="options" value="JOIN_ANYTIME"' + chk(has(v.options, 'JOIN_ANYTIME')) + '> Join anytime</label>' +
        '<label class="mh-check"><input type="checkbox" name="send_calendar_invite" value="1"' + chk(v.send_calendar_invite) + '> Send calendar invite</label></div>' +
        '<div class="mh-field"><label for="f-storage">Recording storage</label><select class="mh-select" id="f-storage" name="default_recording_storage">' + [['', 'Account default'], ['Local', 'Meet Hour cloud'], ['Dropbox', 'Dropbox'], ['OneDrive', 'OneDrive'], ['Custom', 'Custom storage']].map(function (x) { return '<option value="' + x[0] + '"' + sel(v.default_recording_storage, x[0]) + '>' + x[1] + '</option>'; }).join('') + '</select></div>' +
        '<p class="mh-hint">Unchecked tools are sent as 0. Moderators always have Presentation mode, Share audio and Share video in the meeting.</p></fieldset>' +
        '<div class="mh-form-actions"><a class="mh-btn mh-btn-secondary" href="#/meetings">Cancel</a><button type="submit" class="mh-btn"' + dis(!api.connected) + '>' + (d.editId ? 'Save meeting' : 'Schedule a meeting') + '</button></div></form></div>';
      return h;
    },
    after: function (root) {
      var f = root.querySelector('form[data-schedule]');
      if (!f) return;
      function sync() {
        var r = f.elements.recurring_type.value, end = f.elements.end_by.value;
        f.querySelector('[data-weekdays]').classList.toggle('mh-hidden', r !== 'weekly');
        Array.prototype.forEach.call(f.querySelectorAll('[data-rec]'), function (el) {
          var which = el.getAttribute('data-end');
          el.classList.toggle('mh-hidden', r === 'none' || (which && which !== end));
        });
      }
      f.elements.recurring_type.addEventListener('change', sync);
      f.elements.end_by.addEventListener('change', sync);
      sync();
    },
    actions: {
      save: function (api, f, p, d) {
        var body = scheduleBody(f);
        if (d.editId) body.meeting_id = d.editId;
        d.values = Object.assign(scheduleDefaults(null), f, { options: arr(f.options), attend: arr(f.attend), hostusers: arr(f.hostusers), weekdays: arr(f.weekdays),
          presentation_mode: bool(f.presentation_mode), share_audio: bool(f.share_audio), share_video: bool(f.share_video), send_calendar_invite: bool(f.send_calendar_invite) });
        return api.call(d.editId ? 'editMeeting' : 'scheduleMeeting', body).then(function (r) {
          var m = objFrom(r, ['meeting', 'data']);
          d.created = { edited: Boolean(d.editId), name: text(m.topic || m.meeting_name || body.meeting_name), meetingId: text(m.meeting_id || d.editId),
            passcode: text(m.passcode || m.pcode || body.passcode), joinUrl: text(m.joinURL || m.join_url || m.meeting_link, '') };
          return { keep: true };
        });
      }
    }
  };

  P.join = {
    nav: 'Join', title: 'Join', subtitle: 'Choose a meeting and how you want to join.', methods: ['meetings.viewMeeting', 'meetings.generateJwt'],
    load: function (api, p) {
      var d = { meetingId: p.meeting_id || '', as: 'moderator', meeting: null, attendees: [] };
      return api.loadConfig().then(function (c) { d.apiKey = c.api_key; }, function () { d.apiKey = ''; }).then(function () {
        if (!api.connected || !d.meetingId) return d;
        return settled(api.call('viewMeeting', { meeting_id: d.meetingId })).then(function (r) {
          d.error = r.error;
          if (r.data) { d.meeting = meetingRow(objFrom(r.data, ['meeting'])); d.attendees = listFrom(r.data, ['meeting_attendees']); }
          return d;
        });
      });
    },
    render: function (d, p, api) {
      var m = d.meeting;
      var summary = m ? [m.when.day, m.when.time, m.duration, m.meetingId].filter(Boolean).join(' · ') : '';
      var stageEmpty = '<section class="mh-stage" aria-label="Conference"><div class="mh-stage-empty"><span class="mh-stage-icon"><i class="mh-ico mh-ico-join" aria-hidden="true"></i></span>' +
        '<strong>Your meeting opens here</strong><p>Pick who you join as, then Join. The conference loads in this panel.</p><span class="mh-stage-note">Embedded with the Meet Hour web SDK</span></div></section>';
      if (d.conference) {
        return '<div class="mh-join-layout"><section class="mh-card mh-join-side"><div class="mh-meeting-summary"><span class="mh-eyebrow">Meeting</span><strong>' + esc(m ? m.topic : d.conference.roomName) + '</strong>' +
          (summary ? '<span class="mh-muted">' + esc(summary) + '</span>' : '') + '<a href="#/join" data-reset>Join another meeting</a></div>' +
          '<p class="mh-muted">Joined as <strong>' + ({ moderator: 'moderator (JWT)', participant: 'participant (contact JWT)', guest: 'guest (no JWT)' })[d.as] + '</strong>.</p></section>' +
          '<section class="mh-stage" aria-label="Conference"><div id="conference" class="mh-conference"></div></section></div>';
      }
      var you = api.user && api.user.email ? api.user.email : '';
      var people = [['moderator', '', global.MH ? MH.initials(you || 'You') : 'Y', 'You' + (you ? ' (' + you + ')' : ''), 'Moderator · JWT from meetings.generateJwt'],
        ['participant', 'success', 'P', 'Participant', 'An invitee · contact JWT'], ['guest', 'warning', 'G', 'Guest', 'No JWT · name below or asked in the meeting']];
      return '<div class="mh-join-layout"><form class="mh-card mh-form mh-join-side" data-op="join">' +
        (m ? '<div class="mh-meeting-summary"><span class="mh-eyebrow">Meeting</span><strong>' + esc(m.topic) + '</strong><span class="mh-muted">' + esc(summary + (m.timezone ? ' · ' + m.timezone : '')) + '</span></div>' : '') +
        '<div class="mh-field"><label for="j-id">Meeting ID</label><input class="mh-input mh-mono" id="j-id" name="meeting_id" required value="' + esc(d.meetingId) + '" placeholder="MH1234567890"></div>' +
        '<h2>Join as</h2><div class="mh-people" role="radiogroup" aria-label="Join as">' +
        people.map(function (x) {
          return '<label class="mh-person"><input type="radio" name="as" value="' + x[0] + '"' + chk(d.as === x[0]) + '><span class="mh-avatar' + (x[1] ? ' mh-avatar-' + x[1] : '') + '" aria-hidden="true">' + esc(x[2]) + '</span>' +
            '<span class="mh-person-text"><span class="mh-person-name">' + esc(x[3]) + '</span><span class="mh-person-role">' + esc(x[4]) + '</span></span></label>';
        }).join('') + '</div>' +
        '<div class="mh-field"><label for="j-contact">Participant</label><select class="mh-select" id="j-contact" name="contact_id"><option value="">Choose an invitee</option>' +
        d.attendees.map(function (a) { return '<option value="' + esc(first(a, ['contact_id', 'id'], '')) + '">' + esc(contactName(a)) + '</option>'; }).join('') +
        '</select><span class="mh-hint">' + (m ? 'Invitees of this meeting.' : 'Press Load meeting to list invitees.') + '</span></div>' +
        '<div class="mh-field"><label for="j-name">Your name (guest)</label><input class="mh-input" id="j-name" name="name" placeholder="Guest"></div>' +
        '<div class="mh-form-actions"><button type="submit" class="mh-btn mh-btn-secondary" name="load" value="1"' + dis(!api.connected) + '>Load meeting</button><button type="submit" class="mh-btn mh-btn-lg">Join</button></div>' +
        (d.apiKey ? '' : '<p class="mh-hint">Set <code>MEETHOUR_API_KEY</code> in the Node.js example to load the conference.</p>') + '</form>' + stageEmpty + '</div>';
    },
    actions: {
      join: function (api, f, p, d) {
        d.meetingId = (f.meeting_id || '').trim();
        if (f.load) return Promise.resolve({ go: '#/join?meeting_id=' + encodeURIComponent(d.meetingId) });
        d.as = f.as || 'guest';
        if (!d.apiKey) return Promise.reject({ message: 'Set MEETHOUR_API_KEY in the Node.js example to load the conference script.' });
        var conf = { roomName: d.meetingId, pcode: d.meeting ? d.meeting.pcode : '', jwt: '', name: f.name || '' };
        if (d.as === 'guest') { d.conference = conf; return Promise.resolve({ keep: true }); }
        if (!api.connected) return Promise.reject({ message: 'Joining with a token needs a connection. Join as a guest, or connect in Settings.' });
        var body = { meeting_id: d.meetingId };
        if (d.as === 'participant' && f.contact_id) body.contact_id = num(f.contact_id, 0) || f.contact_id;
        return api.call('generateJwt', body).then(function (r) {
          conf.jwt = first(r, ['jwt'], first(r.data || {}, ['jwt'], ''));
          d.conference = conf;
          return { keep: true };
        });
      }
    },
    after: function (root, d, api) { if (d.conference) api.mountConference(root.querySelector('#conference'), d.conference, d.apiKey); }
  };

  P.contacts = {
    nav: 'Contacts', title: 'Contacts', subtitle: 'People you can invite to meetings.',
    methods: ['contacts.listContacts', 'contacts.searchContacts', 'contacts.addContact', 'contacts.editContact', 'contacts.deleteContact', 'contacts.listGroups', 'contacts.addGroup',
      'contacts.editGroup', 'contacts.deleteGroup', 'contacts.listGroupContacts', 'contacts.addContactsToGroup', 'contacts.removeContactsFromGroup', 'contacts.importGroupContacts'],
    load: function (api, p) {
      var d = { tab: p.tab === 'groups' ? 'groups' : 'contacts', pageNo: Math.max(1, num(p.page, 1)), totalPages: 1, search: p.q || '', contacts: [], groups: [], members: [], group: null };
      if (!api.connected) return Promise.resolve(d);
      var list = d.search ? api.call('searchContacts', { search_string: d.search }) : api.call('listContacts', { limit: 20, page: d.pageNo, exclude_hosts: 0 });
      return Promise.all([settled(list), settled(api.call('listGroups', {})), p.group_id ? settled(api.call('listGroupContacts', { group_id: num(p.group_id, 0) || p.group_id, limit: 100, page: 1 })) : Promise.resolve({})]).then(function (r) {
        d.error = firstError(r[0], r[1], r[2]);
        d.contacts = listFrom(r[0].data, ['usercontacts', 'contacts', 'data']);
        d.totalPages = Math.max(1, num(first(r[0].data || {}, ['total_pages'], 1), 1));
        d.groups = listFrom(r[1].data, ['groups', 'contact_groups']);
        d.members = listFrom(r[2].data, ['contacts', 'group_contacts']);
        if (p.group_id) d.group = d.groups.filter(function (g) { return String(g.id) === String(p.group_id); })[0] || { id: p.group_id, name: 'Group ' + p.group_id };
        d.editing = p.edit ? d.contacts.filter(function (c) { return String(c.id) === String(p.edit); })[0] : null;
        return d;
      });
    },
    render: function (d, p, api) {
      var h = '<section class="mh-card">' + tabs([['contacts', 'Contacts', '#/contacts'], ['groups', 'Groups', '#/contacts?tab=groups']], d.tab);
      if (d.tab === 'contacts') {
        var e = d.editing;
        h += '<div class="mh-row mh-between mh-mb"><form class="mh-row" data-op="search" role="search"><label class="mh-sr-only" for="c-q">Search contacts</label><input class="mh-input" id="c-q" name="q" type="search" placeholder="Search by name or email" value="' + esc(d.search) + '"><button class="mh-btn mh-btn-secondary">Search</button></form>' +
          '<button type="button" class="mh-btn" data-open="contact-modal"' + dis(!api.connected) + '>Add contact</button></div>';
        if (!api.connected) h += notConnected('your contacts');
        else if (!d.contacts.length) h += empty(d.search ? 'No contact matches "' + d.search + '"' : 'No contacts yet', 'Add people you invite often.');
        else {
          h += '<form data-op="addToGroup"><div class="mh-table-wrap"><table class="mh-table"><thead><tr><th><span class="mh-sr-only">Select</span></th><th>Name</th><th>Email</th><th>Phone</th><th><span class="mh-sr-only">Actions</span></th></tr></thead><tbody>' +
            d.contacts.map(function (c) {
              return '<tr><td><input type="checkbox" name="contact_ids" value="' + esc(c.id) + '" aria-label="Select ' + esc(contactName(c)) + '"></td><td>' + esc(contactName(c)) + '</td><td>' + esc(text(c.email, '')) + '</td><td>' + esc(text(c.phone)) + '</td>' +
                '<td class="mh-actions"><a class="mh-btn mh-btn-sm mh-btn-secondary" href="#/contacts?edit=' + esc(c.id) + '">Edit</a> <button type="button" class="mh-btn mh-btn-sm mh-btn-ghost" data-submit="del-' + esc(c.id) + '">Delete</button></td></tr>';
            }).join('') + '</tbody></table></div>' +
            '<div class="mh-row mh-mt"><label for="bulk-group">Add selected to group</label><select class="mh-select" id="bulk-group" name="group_id" required>' + d.groups.map(function (g) { return '<option value="' + esc(g.id) + '">' + esc(text(g.name)) + '</option>'; }).join('') + '</select><button class="mh-btn mh-btn-secondary"' + dis(!d.groups.length) + '>Add to group</button></div></form>' +
            d.contacts.map(function (c) { return form('deleteContact', hidden('contact_id', c.id), { cls: 'mh-hidden', confirm: 'Delete ' + contactName(c) + '?' }).replace('<form ', '<form id="del-' + esc(c.id) + '" '); }).join('') +
            (d.search ? '' : pager('contacts', {}, d.pageNo, d.totalPages));
        }
        h += '<dialog class="mh-modal" id="contact-modal"' + (e ? ' data-open-now' : '') + '><form data-op="' + (e ? 'editContact' : 'addContact') + '"><div class="mh-modal-body mh-form"><h2>' + (e ? 'Edit contact' : 'Add contact') + '</h2>' + (e ? hidden('contact_id', e.id) : '') +
          '<div class="mh-form-row"><div class="mh-field"><label for="m-first">First name</label><input class="mh-input" id="m-first" name="firstname" required value="' + esc(e ? first(e, ['firstname', 'first_name'], '') : '') + '"></div>' +
          '<div class="mh-field"><label for="m-last">Last name</label><input class="mh-input" id="m-last" name="lastname" value="' + esc(e ? first(e, ['lastname', 'last_name'], '') : '') + '"></div></div>' +
          '<div class="mh-field"><label for="m-email">Email</label><input class="mh-input" id="m-email" name="email" type="email" required value="' + esc(e ? e.email : '') + '"></div>' +
          '<div class="mh-field"><label for="m-phone">Phone</label><input class="mh-input" id="m-phone" name="phone" value="' + esc(e ? text(e.phone, '') : '') + '"></div></div>' +
          '<div class="mh-modal-footer"><button type="button" class="mh-btn mh-btn-secondary" data-close>Cancel</button><button type="submit" class="mh-btn">Save</button></div></form></dialog>';
      } else {
        h += '<div class="mh-grid mh-grid-2"><div>';
        if (!api.connected) h += notConnected('your groups');
        else if (!d.groups.length) h += empty('No groups yet', 'Groups let you invite several people at once.');
        else h += '<div class="mh-table-wrap"><table class="mh-table"><thead><tr><th>Group</th><th>Contacts</th><th><span class="mh-sr-only">Actions</span></th></tr></thead><tbody>' + d.groups.map(function (g) {
          return '<tr><td><strong>' + esc(text(g.name)) + '</strong>' + (g.description ? '<br><span class="mh-muted">' + esc(g.description) + '</span>' : '') + '</td><td>' + esc(text(first(g, ['contacts_count', 'total_contacts'], null))) + '</td><td class="mh-actions">' +
            '<a class="mh-btn mh-btn-sm mh-btn-secondary" href="#/contacts?tab=groups&group_id=' + esc(g.id) + '">Open</a> ' + form('deleteGroup', hidden('group_id', g.id) + '<button class="mh-btn mh-btn-sm mh-btn-ghost">Delete</button>', { confirm: 'Delete the group ' + g.name + '? Its contacts stay.', style: 'display:inline' }) + '</td></tr>';
        }).join('') + '</tbody></table></div>';
        h += form('addGroup', '<h3>Add group</h3><div class="mh-field"><label for="g-name">Name</label><input class="mh-input" id="g-name" name="name" required></div><div class="mh-field"><label for="g-desc">Description</label><input class="mh-input" id="g-desc" name="description"></div><div class="mh-form-actions"><button class="mh-btn"' + dis(!api.connected) + '>Add group</button></div>', { cls: 'mh-form mh-card mh-mt' }) + '</div><div>';
        if (d.group) {
          var g = d.group;
          h += '<div class="mh-card"><div class="mh-card-header"><h3>' + esc(text(g.name)) + '</h3></div>' +
            form('editGroup', hidden('group_id', g.id) + '<div class="mh-form-row"><div class="mh-field"><label for="eg-name">Name</label><input class="mh-input" id="eg-name" name="name" required value="' + esc(g.name) + '"></div><div class="mh-field"><label for="eg-desc">Description</label><input class="mh-input" id="eg-desc" name="description" value="' + esc(g.description || '') + '"></div></div><div class="mh-form-actions"><button class="mh-btn mh-btn-secondary mh-btn-sm">Rename</button></div>', { cls: 'mh-form' }) +
            form('removeFromGroup', hidden('group_id', g.id) + (d.members.length ? '<div class="mh-checks">' + d.members.map(function (m) { return '<label class="mh-check"><input type="checkbox" name="contact_ids" value="' + esc(m.id || m.contact_id) + '"> ' + esc(contactName(m)) + ' <span class="mh-muted">' + esc(text(m.email, '')) + '</span></label>'; }).join('') + '</div><div class="mh-form-actions"><button class="mh-btn mh-btn-sm mh-btn-ghost">Remove selected</button></div>' : '<p class="mh-muted">No contacts in this group.</p>'), { cls: 'mh-mt' }) +
            form('importCsv', hidden('group_id', g.id) + '<div class="mh-field"><label for="csv">Import CSV into this group</label><textarea class="mh-textarea mh-mono" id="csv" name="csv" rows="4" placeholder="first_name,last_name,email&#10;Ada,Lovelace,ada@example.com,"></textarea><span class="mh-hint">Paste rows, or pick a file: <input type="file" accept=".csv,text/csv" data-csv-into="csv" aria-label="CSV file"></span></div><div class="mh-form-actions"><button class="mh-btn mh-btn-sm">Import</button></div>', { cls: 'mh-form mh-mt' }) + '</div>';
        } else h += empty('Open a group', 'See its contacts, rename it, remove contacts or import a CSV.');
        h += '</div></div>';
      }
      return h + '</section>';
    },
    actions: {
      search: function (api, f) { return Promise.resolve({ go: '#/contacts' + qs({ q: f.q }) }); },
      addContact: function (api, f) { return api.call('addContact', { firstname: f.firstname, lastname: f.lastname, email: f.email, phone: f.phone, is_show_portal: 1 }).then(function () { return { notice: 'Contact added.', go: '#/contacts' }; }); },
      editContact: function (api, f) { return api.call('editContact', { contact_id: num(f.contact_id), firstname: f.firstname, lastname: f.lastname, email: f.email, phone: f.phone }).then(function () { return { notice: 'Contact saved.', go: '#/contacts' }; }); },
      deleteContact: function (api, f) { return api.call('deleteContact', { contact_id: num(f.contact_id) }).then(function () { return { notice: 'Contact deleted.' }; }); },
      addToGroup: function (api, f) {
        var ids = arr(f.contact_ids).map(Number).filter(Boolean);
        if (!ids.length) return Promise.reject({ message: 'Select at least one contact.' });
        return api.call('addContactsToGroup', { group_id: num(f.group_id, 0) || f.group_id, contact_id: ids }).then(function () { return { notice: ids.length + ' contact(s) added to the group.' }; });
      },
      removeFromGroup: function (api, f) {
        var ids = arr(f.contact_ids).map(Number).filter(Boolean);
        if (!ids.length) return Promise.reject({ message: 'Select at least one contact.' });
        return api.call('removeContactsFromGroup', { group_id: num(f.group_id, 0) || f.group_id, contact_id: ids }).then(function () { return { notice: ids.length + ' contact(s) removed from the group.' }; });
      },
      addGroup: function (api, f) { return api.call('addGroup', { name: f.name, description: f.description }).then(function () { return { notice: 'Group added.' }; }); },
      editGroup: function (api, f) { return api.call('editGroup', { group_id: num(f.group_id, 0) || f.group_id, name: f.name, description: f.description }).then(function () { return { notice: 'Group saved.' }; }); },
      deleteGroup: function (api, f) { return api.call('deleteGroup', { group_id: num(f.group_id, 0) || f.group_id }).then(function () { return { notice: 'Group deleted.', go: '#/contacts?tab=groups' }; }); },
      importCsv: function (api, f) { return api.call('importGroupContacts', { group_id: num(f.group_id, 0) || f.group_id, contacts: parseCsv(f.csv) }).then(function () { return { notice: 'Contacts imported.' }; }); }
    }
  };

  function parseCsv(csv) {
    var lines = String(csv || '').split(/\r?\n/).map(function (l) { return l.trim(); }).filter(Boolean);
    if (!lines.length) return [];
    var head = lines[0].split(',').map(function (h) { return h.trim().toLowerCase(); });
    var hasHeader = head.indexOf('email') !== -1, cols = (hasHeader ? head : ['first_name', 'last_name', 'email']).map(function (h) { return ({ firstname: 'first_name', lastname: 'last_name' })[h] || h; });
    return (hasHeader ? lines.slice(1) : lines).map(function (line) {
      var cells = line.split(','), row = {};
      cols.forEach(function (k, i) { row[k] = (cells[i] || '').trim(); });
      return row;
    });
  }

  P.hosts = {
    nav: 'Hosts', title: 'Hosts', subtitle: 'Licensed hosts on your subscription and what they may do.',
    methods: ['hosts.listHosts', 'hosts.addHost', 'hosts.editHost', 'hosts.deleteHost', 'hosts.listHostPermissions', 'hosts.getHostPermissions', 'hosts.saveHostPermissions', 'contacts.listContacts', 'subscriptions.mySubscription'],
    load: function (api, p) {
      var d = { hosts: [], contacts: [], granted: {}, subscriptionId: '', selected: null };
      if (!api.connected) return Promise.resolve(d);
      return Promise.all([settled(api.call('listHosts', {})), settled(api.call('listContacts', { limit: 100, page: 1, exclude_hosts: 1 })), settled(api.call('mySubscription', {})),
        settled(api.call('listHostPermissions', {})), p.host_id ? settled(api.call('getHostPermissions', { host_id: num(p.host_id, 0) || p.host_id })) : Promise.resolve({})]).then(function (r) {
        d.error = firstError(r[0], r[4]);
        d.hosts = listFrom(r[0].data, ['hosts']).map(function (x) { return { id: first(x, ['host_id', 'id'], ''), name: contactName(x), email: text(x.email, '') }; });
        d.contacts = listFrom(r[1].data, ['contacts']);
        d.subscriptionId = first(objFrom(r[2].data, ['subscription', 'data']), ['subscription_id', 'id'], '');
        if (p.host_id) {
          d.selected = d.hosts.filter(function (h) { return String(h.id) === String(p.host_id); })[0] || { id: p.host_id, name: 'Host ' + p.host_id };
          var perms = objFrom(r[4].data, ['permissions', 'host_permissions', 'data']);
          HOST_PERMISSIONS.forEach(function (x) { d.granted[x[0]] = bool(perms[x[0]]); });
        }
        return d;
      });
    },
    render: function (d, p, api) {
      var h = '<div class="mh-grid mh-grid-2"><section class="mh-card"><div class="mh-card-header"><h2>Hosts</h2></div>';
      if (!api.connected) h += notConnected('your hosts');
      else if (!d.hosts.length) h += empty('No hosts yet', 'Hosts are contacts with a licence on your subscription.');
      else h += '<div class="mh-table-wrap"><table class="mh-table"><thead><tr><th>Host</th><th><span class="mh-sr-only">Actions</span></th></tr></thead><tbody>' + d.hosts.map(function (x) {
        return '<tr><td><strong>' + esc(x.name) + '</strong><br><span class="mh-muted">' + esc(x.email) + '</span></td><td class="mh-actions"><a class="mh-btn mh-btn-sm mh-btn-secondary" href="#/hosts?host_id=' + esc(x.id) + '">Permissions</a> ' +
          form('deleteHost', hidden('host_id', x.id) + '<button class="mh-btn mh-btn-sm mh-btn-ghost">Remove</button>', { confirm: 'Remove ' + x.name + ' as a host? The licence becomes free.', style: 'display:inline' }) + '</td></tr>';
      }).join('') + '</tbody></table></div>';
      h += form('addHost', '<h3>Add host from contacts</h3><div class="mh-form-row"><div class="mh-field"><label for="h-contact">Contact</label><select class="mh-select" id="h-contact" name="usercontact_id" required>' +
        d.contacts.map(function (c) { return '<option value="' + esc(c.id) + '">' + esc(contactName(c)) + (c.email ? ' · ' + esc(c.email) : '') + '</option>'; }).join('') + '</select></div>' +
        '<div class="mh-field"><label for="h-sub">Subscription ID</label><input class="mh-input" id="h-sub" name="subscription_id" required value="' + esc(d.subscriptionId) + '"></div></div><div class="mh-form-actions"><button class="mh-btn"' + dis(!api.connected || !d.contacts.length) + '>Add host</button></div>', { cls: 'mh-form mh-mt' });
      h += '</section><section class="mh-card"><div class="mh-card-header"><h2>Permissions</h2>' + (d.selected ? '<span class="mh-muted">' + esc(d.selected.name) + '</span>' : '') + '</div>';
      h += d.selected ? form('savePermissions', hidden('host_id', d.selected.id) + '<div class="mh-checks">' + HOST_PERMISSIONS.map(function (x) { return '<label class="mh-check"><input type="checkbox" name="' + x[0] + '" value="1"' + chk(d.granted[x[0]]) + '> ' + x[1] + '</label>'; }).join('') + '</div><div class="mh-form-actions"><button class="mh-btn">Save permissions</button></div>', { cls: 'mh-form' })
        : empty('Pick a host', 'Choose Permissions next to a host to see what they may do.');
      return h + '</section></div>';
    },
    actions: {
      addHost: function (api, f) { return api.call('addHost', { subscription_id: num(f.subscription_id, 0) || f.subscription_id, usercontact_id: num(f.usercontact_id) }).then(function () { return { notice: 'Host added.' }; }); },
      deleteHost: function (api, f) { return api.call('deleteHost', { host_id: num(f.host_id) }).then(function () { return { notice: 'Host removed.', go: '#/hosts' }; }); },
      savePermissions: function (api, f) {
        var body = { host_id: num(f.host_id) };
        HOST_PERMISSIONS.forEach(function (x) { body[x[0]] = bool(f[x[0]]) ? 1 : 0; });
        return api.call('saveHostPermissions', body).then(function () { return { notice: 'Permissions saved.' }; });
      }
    }
  };

  P.recordings = {
    nav: 'Recordings', title: 'Recordings', subtitle: 'Cloud recordings of your meetings.',
    methods: ['recordings.listRecordings', 'recordings.getRecording', 'recordings.deleteRecording', 'storage.saveDefaultStorage'],
    load: function (api, p) {
      var d = { pageNo: Math.max(1, num(p.page, 1)), rows: [], playing: null };
      if (!api.connected) return Promise.resolve(d);
      return Promise.all([settled(api.call('listRecordings', { limit: 20, page: d.pageNo, filter_by: 'Local' })), p.recording_id ? settled(api.call('getRecording', { recording_id: num(p.recording_id, 0) || p.recording_id })) : Promise.resolve({})]).then(function (r) {
        d.error = firstError(r[0], r[1]);
        var seen = {};
        ['meethour_recordings', 'dropbox_recordings', 'onedrive_recordings', 'custom_recordings', 'recordings'].forEach(function (k) {
          listFrom(r[0].data, [k]).forEach(function (x) {
            var id = first(x, ['recording_id', 'id'], '');
            if (seen[id]) return;
            seen[id] = 1;
            d.rows.push({ id: id, name: text(first(x, ['recording_name', 'topic', 'meeting_name'], null)), meetingId: text(x.meeting_id, ''), date: text(first(x, ['recording_date', 'created_at'], null)),
              size: text(first(x, ['recording_size', 'size'], null)), duration: text(first(x, ['duration', 'recording_duration'], null)), storage: text(x.recording_type || x.storage, k.replace('_recordings', '')),
              url: first(x, ['recording_path', 'video_share_url', 'download_url'], '') });
          });
        });
        if (r[1].data) {
          var rec = objFrom(r[1].data, ['recording', 'data']);
          d.playing = { name: text(rec.recording_name, 'Recording ' + p.recording_id), url: first(rec, ['recording_path', 'video_share_url', 'download_url', 'url'], ''), download: first(rec, ['download_url', 'recording_path'], '') };
        }
        return d;
      });
    },
    render: function (d, p, api) {
      var h = '<section class="mh-card"><div class="mh-card-header"><h2>Default storage</h2><span class="mh-muted">Where new recordings are saved.</span></div>' +
        form('storage', '<label for="r-storage" class="mh-sr-only">Default storage</label><select class="mh-select" id="r-storage" name="default_recording_storage"><option value="Local">Meet Hour cloud</option><option value="Dropbox">Dropbox</option><option value="OneDrive">OneDrive</option><option value="Custom">Custom storage</option></select><button class="mh-btn mh-btn-secondary"' + dis(!api.connected) + '>Save</button>', { cls: 'mh-row' }) + '</section>';
      if (d.playing) {
        h += '<section class="mh-card"><div class="mh-card-header"><h2>' + esc(d.playing.name) + '</h2><a class="mh-btn mh-btn-sm mh-btn-secondary" href="#/recordings">Close</a></div>' + (d.playing.url ?
          '<video controls preload="metadata" style="width:100%;max-height:60vh;border-radius:12px;background:#000" src="' + esc(d.playing.url) + '"></video><div class="mh-form-actions mh-mt"><a class="mh-btn" href="' + esc(d.playing.download || d.playing.url) + '" download target="_blank" rel="noopener">Download</a></div>'
          : '<p class="mh-muted">This recording has no playable URL yet.</p>') + '</section>';
      }
      h += '<section class="mh-card">';
      if (!api.connected) h += notConnected('your recordings');
      else if (!d.rows.length) h += empty('No recordings yet', 'Record a meeting and it appears here.');
      else h += '<div class="mh-table-wrap"><table class="mh-table"><thead><tr><th>Meeting</th><th>Date</th><th>Size</th><th>Duration</th><th>Storage</th><th><span class="mh-sr-only">Actions</span></th></tr></thead><tbody>' + d.rows.map(function (r) {
        return '<tr><td><strong>' + esc(r.name) + '</strong><br><span class="mh-muted mh-mono">' + esc(r.meetingId) + '</span></td><td>' + esc(r.date) + '</td><td>' + esc(r.size) + '</td><td>' + esc(r.duration) + '</td><td><span class="mh-badge mh-badge-muted">' + esc(r.storage) + '</span></td>' +
          '<td class="mh-actions"><a class="mh-btn mh-btn-sm" href="#/recordings?recording_id=' + esc(r.id) + '">Play</a> ' + (r.url ? '<a class="mh-btn mh-btn-sm mh-btn-secondary" href="' + esc(r.url) + '" download target="_blank" rel="noopener">Download</a> ' : '') +
          form('deleteRecording', hidden('recording_id', r.id) + '<button class="mh-btn mh-btn-sm mh-btn-ghost">Delete</button>', { confirm: 'Delete the recording "' + r.name + '"? This cannot be undone.', style: 'display:inline' }) + '</td></tr>';
      }).join('') + '</tbody></table></div>' + pager('recordings', {}, d.pageNo, d.rows.length >= 20 ? d.pageNo + 1 : d.pageNo);
      return h + '</section>';
    },
    actions: {
      storage: function (api, f) { return api.call('saveDefaultStorage', { default_recording_storage: f.default_recording_storage }).then(function () { return { notice: 'New recordings go to ' + f.default_recording_storage + '.' }; }); },
      deleteRecording: function (api, f) { return api.call('deleteRecording', { recording_id: num(f.recording_id, 0) || f.recording_id }).then(function () { return { notice: 'Recording deleted.', go: '#/recordings' }; }); }
    }
  };

  P.transcriptions = {
    nav: 'Transcriptions', title: 'Transcriptions', subtitle: 'Meeting transcripts and your transcription quota.',
    methods: ['recordings.getTranscriptionQuota', 'recordings.listTranscriptions', 'recordings.viewTranscription'],
    load: function (api, p) {
      var d = { rows: [], quota: null, transcript: null };
      if (!api.connected) return Promise.resolve(d);
      return Promise.all([settled(api.call('getTranscriptionQuota', {})), settled(api.call('listTranscriptions', { limit: 20, page: 1 })),
        p.transcription_id ? settled(api.call('viewTranscription', { transcription_id: num(p.transcription_id, 0) || p.transcription_id })) : Promise.resolve({})]).then(function (r) {
        d.error = firstError(r[0], r[1], r[2]);
        var q = objFrom(r[0].data, ['quota', 'data']);
        d.quota = { used: text(first(q, ['used_min', 'used_minutes', 'used'], null), '0'), total: text(first(q, ['max_transcription_min', 'total_minutes', 'total'], null)), remaining: text(first(q, ['remaining_min', 'remaining_minutes', 'remaining'], null)) };
        d.rows = listFrom(r[1].data, ['transcriptions']);
        if (r[2].data) {
          var t = objFrom(r[2].data, ['transcription', 'data']), lines = listFrom(t, ['transcript', 'segments', 'lines']);
          d.transcript = { id: p.transcription_id, lines: lines.length ? lines.map(function (x) { return { who: text(first(x, ['speaker', 'name', 'participant'], null), ''), at: text(first(x, ['time', 'start', 'timestamp'], null), ''), text: text(first(x, ['text', 'content'], null), '') }; })
            : [{ who: '', at: '', text: text(first(t, ['transcript', 'text', 'content'], null), 'No transcript text.') }] };
        }
        return d;
      });
    },
    render: function (d, p, api) {
      var h = '';
      if (d.quota) h += '<div class="mh-grid mh-grid-3 mh-mb">' + [['Used', d.quota.used], ['Quota', d.quota.total], ['Remaining', d.quota.remaining]].map(function (s) { return '<div class="mh-card mh-stat"><span class="mh-stat-label">' + s[0] + '</span><span class="mh-stat-value">' + esc(s[1]) + '</span></div>'; }).join('') + '</div>';
      if (d.transcript) h += '<section class="mh-card"><div class="mh-card-header"><h2>Transcript #' + esc(d.transcript.id) + '</h2><a class="mh-btn mh-btn-sm mh-btn-secondary" href="#/transcriptions">Close</a></div>' +
        d.transcript.lines.map(function (l) { return '<p>' + (l.at ? '<span class="mh-muted mh-mono">' + esc(l.at) + '</span> ' : '') + (l.who ? '<strong>' + esc(l.who) + ':</strong> ' : '') + esc(l.text) + '</p>'; }).join('') + '</section>';
      h += '<section class="mh-card">';
      if (!api.connected) h += notConnected('your transcriptions');
      else if (!d.rows.length) h += empty('No transcripts yet', 'Turn on transcription in a meeting to get one.');
      else h += '<div class="mh-table-wrap"><table class="mh-table"><thead><tr><th>Meeting</th><th>Date</th><th>Language</th><th><span class="mh-sr-only">Actions</span></th></tr></thead><tbody>' + d.rows.map(function (t) {
        return '<tr><td>' + esc(text(first(t, ['topic', 'meeting_name', 'meeting_id'], null))) + '</td><td>' + esc(text(first(t, ['created_at', 'date'], null))) + '</td><td>' + esc(text(t.language)) + '</td><td class="mh-actions"><a class="mh-btn mh-btn-sm" href="#/transcriptions?transcription_id=' + esc(first(t, ['transcription_id', 'id'], '')) + '">View</a></td></tr>';
      }).join('') + '</tbody></table></div>';
      return h + '</section>';
    }
  };

  P.analytics = {
    nav: 'Analytics', title: 'Analytics', subtitle: 'How your meetings are used.',
    methods: ['analytics.usageAnalytics', 'analytics.listAnalytics', 'analytics.meetingAnalytics', 'analytics.meetingAnalyticsV13', 'analytics.meetingFeedback'],
    load: function (api, p) {
      var now = new Date();
      var d = { from: p.from || new Date(now.getTime() - 30 * 86400000).toISOString().slice(0, 10), to: p.to || now.toISOString().slice(0, 10), rows: [], feedback: [], stats: null, detail: null };
      if (!api.connected) return Promise.resolve(d);
      return Promise.all([settled(api.call('usageAnalytics', { from_date: d.from, to_date: d.to })), settled(api.call('listAnalytics', { limit: 20, page: 1 })), settled(api.call('meetingFeedback', { from_date: d.from, to_date: d.to, limit: 20, page: 1 })),
        p.meeting_id ? settled(api.call('meetingAnalytics', { meeting_id: p.meeting_id })) : Promise.resolve({}), p.meeting_id ? settled(api.call('meetingAnalyticsV13', { meeting_id: p.meeting_id })) : Promise.resolve({})]).then(function (r) {
        // Usage analytics and feedback need a higher plan: show the API's message as a notice, not an error.
        d.plans = [r[0].error, r[2].error].filter(function (e) { return planMessage(e); }).map(function (e) { return e.message; });
        d.error = [r[0].error, r[1].error, r[2].error].filter(function (e) { return e && !planMessage(e); })[0] || null;
        var u = objFrom(r[0].data, ['usage', 'data']);
        d.stats = { meetings: num(first(u, ['total_meetings', 'meetings', 'meetings_count'], 0)), minutes: num(first(u, ['total_minutes', 'minutes', 'meeting_minutes'], 0)), participants: num(first(u, ['total_participants', 'participants', 'participants_count'], 0)) };
        d.rows = listFrom(r[1].data, ['meeting_analytics', 'analytics', 'meetings']);
        d.feedback = listFrom(r[2].data, ['feedback', 'ratings']);
        if (p.meeting_id) d.detail = { meetingId: p.meeting_id, v12: r[3].data || r[3].error, v13: r[4].data || r[4].error };
        return d;
      });
    },
    render: function (d, p, api) {
      var h = (d.plans || []).map(function (m) { return '<div class="mh-alert mh-alert-warning" role="status"><strong>Not in your plan</strong>' + esc(m) + ' <a href="https://meethour.io/pricing" target="_blank" rel="noopener">See plans</a></div>'; }).join('') + '<section class="mh-card">' + form('range', '<label for="a-from">From</label><input class="mh-input" id="a-from" name="from" type="date" value="' + esc(d.from) + '"><label for="a-to">To</label><input class="mh-input" id="a-to" name="to" type="date" value="' + esc(d.to) + '"><button class="mh-btn mh-btn-secondary">Apply</button>', { cls: 'mh-row' }) + '</section>';
      if (d.stats) h += '<div class="mh-grid mh-grid-3 mh-mb">' + [['Meetings', d.stats.meetings], ['Minutes', d.stats.minutes], ['Participants', d.stats.participants]].map(function (s) { return '<div class="mh-card mh-stat"><span class="mh-stat-label">' + s[0] + '</span><span class="mh-stat-value">' + esc(s[1]) + '</span></div>'; }).join('') + '</div>';
      if (d.detail) h += '<section class="mh-card"><div class="mh-card-header"><h2>Meeting ' + esc(d.detail.meetingId) + '</h2><a class="mh-btn mh-btn-sm mh-btn-secondary" href="#/analytics' + qs({ from: d.from, to: d.to }) + '">Close</a></div><div class="mh-grid mh-grid-2">' +
        '<div><h3>meetingAnalytics (v1.2)</h3><pre class="mh-code">' + esc(JSON.stringify(d.detail.v12, null, 2)) + '</pre></div><div><h3>meetingAnalyticsV13 (v1.3)</h3><pre class="mh-code">' + esc(JSON.stringify(d.detail.v13, null, 2)) + '</pre></div></div></section>';
      h += '<section class="mh-card"><div class="mh-card-header"><h2>Per meeting</h2></div>';
      if (!api.connected) h += notConnected('analytics');
      else if (!d.rows.length) h += empty('No meeting analytics yet');
      else h += '<div class="mh-table-wrap"><table class="mh-table"><thead><tr><th>Meeting</th><th>Date</th><th>Participants</th><th>Duration</th><th><span class="mh-sr-only">Actions</span></th></tr></thead><tbody>' + d.rows.map(function (x) {
        var mid = text(x.meeting_id, '');
        return '<tr><td><strong>' + esc(text(first(x, ['topic', 'meeting_name'], null))) + '</strong><br><span class="mh-muted mh-mono">' + esc(mid) + '</span></td><td>' + esc(text(first(x, ['meeting_date', 'start_time', 'date'], null))) + '</td><td>' + esc(text(first(x, ['participants', 'participants_count', 'total_participants'], null))) + '</td><td>' + esc(text(first(x, ['duration', 'minutes'], null))) + '</td>' +
          '<td class="mh-actions">' + (mid ? '<a class="mh-btn mh-btn-sm mh-btn-secondary" href="#/analytics' + qs({ from: d.from, to: d.to, meeting_id: mid }) + '">Details</a>' : '') + '</td></tr>';
      }).join('') + '</tbody></table></div>';
      h += '</section><section class="mh-card"><div class="mh-card-header"><h2>Feedback</h2></div>' + (d.feedback.length ? '<div class="mh-table-wrap"><table class="mh-table"><thead><tr><th>Meeting</th><th>Rating</th><th>Comment</th><th>From</th></tr></thead><tbody>' + d.feedback.map(function (f) {
        return '<tr><td>' + esc(text(first(f, ['topic', 'meeting_id'], null))) + '</td><td><span class="mh-badge">' + esc(text(f.rating)) + '</span></td><td>' + esc(text(first(f, ['comment', 'comments'], null))) + '</td><td>' + esc(text(first(f, ['name', 'participant', 'email'], null))) + '</td></tr>';
      }).join('') + '</tbody></table></div>' : '<p class="mh-muted">No ratings in this period.</p>') + '</section>';
      return h;
    },
    actions: { range: function (api, f) { return Promise.resolve({ go: '#/analytics' + qs({ from: f.from, to: f.to }) }); } }
  };

  function planMessage(err) { return err && /plan|upgrade|webinar.*(not|isn)|not (available|allowed|enabled)|subscription/i.test(err.message || '') ? err.message : null; }

  var W = global.MeetHourWebinar;
  var WEBINAR_TABS = [['overview', 'Overview'], ['registration', 'Registration'], ['registrants', 'Registrants'], ['payments', 'Payments'], ['people', 'People']];
  function webinarHash(id, tab) { return '#/webinars?webinar=' + encodeURIComponent(id) + (tab && tab !== 'overview' ? '&tab=' + tab : ''); }
  // Hidden fields every webinar form carries, so actions know the webinar and the tab to return to.
  function wHidden(d, tab) { return hidden('webinar', d.id) + hidden('tab', tab); }
  function opts(list, current) { return list.map(function (o) { var v = Array.isArray(o) ? o[0] : o, l = Array.isArray(o) ? o[1] : o; return '<option value="' + esc(v) + '"' + sel(v, current) + '>' + esc(l) + '</option>'; }).join(''); }

  P.webinars = {
    nav: 'Webinars', title: 'Webinars', subtitle: 'Webinars with registration, panelists and an audience.',
    methods: ['webinars.listWebinars', 'webinars.scheduleWebinar', 'webinars.viewWebinar', 'webinars.deleteWebinar', 'webinars.webinarToken',
      'webinars.viewRegistration', 'webinars.updateRegistration', 'webinars.uploadRegistrationMedia', 'webinars.createRegistrant', 'webinars.listRegistrants',
      'webinars.viewRegistrant', 'webinars.resendRegistrantEmail', 'webinars.deleteRegistrants', 'webinars.importRegistrants', 'webinars.exportRegistrants',
      'webinars.listWebinarPayments', 'webinars.listParticipants', 'webinars.addParticipant', 'webinars.updateParticipant', 'webinars.removeParticipant', 'contacts.listGroups'],
    load: function (api, p) {
      var d = { id: p.webinar || p.room || '', tab: WEBINAR_TABS.some(function (t) { return t[0] === p.tab; }) ? p.tab : 'overview', rows: [], links: [], tz: timezones(null),
        registration: null, registrants: [], registrant: null, groups: [], payments: [], participants: [], peopleNotice: '' };
      if (!api.connected) return Promise.resolve(d);
      return api.loadEndpoints().then(function () { return settled(api.call('listWebinars', {})); }).then(function (l) {
        d.plan = planMessage(l.error);
        d.error = d.plan ? null : l.error;
        d.rows = listFrom(l.data, ['schedules', 'webinars', 'meetings', 'items']).map(function (w) {
          return { id: text(first(w, ['meeting_id', 'room'], null), ''), title: text(first(w, ['title', 'topic'], null)), startAt: text(first(w, ['startAt', 'start_time', 'start_at'], null)), timezone: text(w.timezone, '') };
        });
        if (!d.id) return d;
        var room = { room: d.id };
        return settled(api.call('viewWebinar', room)).then(function (v) {
          var w = objFrom(v.data, ['webinar', 'data']);
          d.webinar = { title: text(first(w, ['title', 'topic'], null), 'Webinar ' + d.id), startAt: text(first(w, ['startAt', 'start_time'], null)), endAt: text(first(w, ['endAt', 'end_time'], null)), timezone: text(w.timezone) };
          d.error = d.error || v.error;
          if (d.tab === 'overview') {
            return Promise.all(W.ROLES.map(function (role) { return settled(api.call('webinarToken', { room: d.id, role: role, name: role === 'visitor' ? 'Audience' : 'Example ' + role })); })).then(function (t) {
              d.links = W.ROLES.map(function (role, i) { var td = t[i].data || {}; return { role: role, url: first(td, ['url', 'join_url', 'link'], first(td.data || {}, ['url', 'join_url', 'link'], '')), error: t[i].error ? t[i].error.message : '' }; });
            });
          }
          if (d.tab === 'registration') return settled(api.call('viewRegistration', room)).then(function (r) { d.error = d.error || r.error; d.registration = W.registrationValues(r.data || {}); });
          if (d.tab === 'registrants') {
            return Promise.all([settled(api.call('listRegistrants', { room: d.id, limit: 100, offset: 0 })), settled(api.call('listGroups', {})),
              p.registrant ? settled(api.call('viewRegistrant', { room: d.id, registrant_id: num(p.registrant, 0) || p.registrant })) : Promise.resolve({})]).then(function (r) {
              d.error = d.error || r[0].error || r[2].error;
              d.registrants = W.registrantRows(r[0].data);
              d.groups = listFrom(r[1].data, ['groups', 'contact_groups']);
              if (r[2].data) { var x = objFrom(r[2].data, ['registrant']); d.registrant = { name: [x.first_name, x.last_name].filter(Boolean).join(' ') || text(x.name), email: text(x.email, ''), joinUrl: text(x.join_url, '') }; }
            });
          }
          if (d.tab === 'payments') return settled(api.call('listWebinarPayments', room)).then(function (r) { d.error = d.error || r.error; d.payments = W.paymentRows(r.data); });
          if (d.tab === 'people') {
            return settled(api.call('listParticipants', room)).then(function (r) {
              if (W.isNotDeployed(r.error)) d.peopleNotice = W.PEOPLE_NOT_DEPLOYED; else d.error = d.error || r.error;
              d.participants = W.participantRows(r.data);
            });
          }
          return null;
        }).then(function () { return d; });
      });
    },
    render: function (d, p, api) {
      var h = d.plan ? '<div class="mh-alert mh-alert-warning" role="status"><strong>Webinars need the Webinar plan</strong>' + esc(d.plan) + ' <a href="https://meethour.io/pricing" target="_blank" rel="noopener">See plans</a></div>' : '';
      if (d.id && d.webinar) h += this.webinar(d);
      h += '<section class="mh-card"><div class="mh-card-header"><h2>Webinars</h2></div>';
      if (!api.connected) h += notConnected('your webinars');
      else if (!d.rows.length) h += empty('No webinars yet', d.plan ? '' : 'Schedule one below.');
      else h += '<div class="mh-table-wrap"><table class="mh-table"><thead><tr><th>Title</th><th>Starts</th><th><span class="mh-sr-only">Actions</span></th></tr></thead><tbody>' + d.rows.map(function (w) {
        return '<tr><td><strong>' + esc(w.title) + '</strong><br><span class="mh-muted mh-mono">' + esc(w.id) + '</span></td><td>' + esc(w.startAt) + ' <span class="mh-muted">' + esc(w.timezone) + '</span></td><td class="mh-actions"><a class="mh-btn mh-btn-sm mh-btn-secondary" href="' + webinarHash(w.id) + '">Open</a></td></tr>';
      }).join('') + '</tbody></table></div>';
      var tz = browserTz();
      h += '</section><section class="mh-card"><div class="mh-card-header"><h2>Schedule a webinar</h2></div>' + form('scheduleWebinar',
        '<div class="mh-field"><label for="w-title">Title</label><input class="mh-input" id="w-title" name="title" required placeholder="Product launch"></div><div class="mh-form-row">' +
        '<div class="mh-field"><label for="w-start">Starts</label><input class="mh-input" id="w-start" name="start_at" type="datetime-local" required></div><div class="mh-field"><label for="w-end">Ends</label><input class="mh-input" id="w-end" name="end_at" type="datetime-local" required></div>' +
        '<div class="mh-field"><label for="w-tz">Time zone</label><select class="mh-select" id="w-tz" name="timezone">' + d.tz.map(function (z) { return '<option' + sel(z, tz) + '>' + esc(z) + '</option>'; }).join('') + '</select></div></div>' +
        '<label class="mh-check"><input type="checkbox" name="visitors" value="1" checked> Audience (viewers watch, panelists can promote them)</label><fieldset class="mh-fieldset"><legend>People</legend>' +
        [0, 1, 2].map(function (i) { return '<div class="mh-form-row"><div class="mh-field"><label for="p-name-' + i + '">Name</label><input class="mh-input" id="p-name-' + i + '" name="person_name"></div><div class="mh-field"><label for="p-email-' + i + '">Email</label><input class="mh-input" id="p-email-' + i + '" name="person_email" type="email"></div><div class="mh-field"><label for="p-role-' + i + '">Role</label><select class="mh-select" id="p-role-' + i + '" name="person_role">' + opts(W.ROLES, i === 0 ? 'moderator' : 'panelist') + '</select></div></div>'; }).join('') +
        '</fieldset><fieldset class="mh-fieldset"><legend>Registration</legend><div class="mh-form-row">' +
        '<div class="mh-field"><label for="w-reg">Registration</label><select class="mh-select" id="w-reg" name="registration_mode">' + opts([['none', 'No registration'], ['page', 'Meet Hour registration page'], ['external', 'External page']], 'none') + '</select></div>' +
        '<div class="mh-field"><label for="w-cap">Capacity</label><input class="mh-input" id="w-cap" name="registration_capacity" type="number" min="0" placeholder="No limit"></div>' +
        '<div class="mh-field"><label for="w-regurl">External URL</label><input class="mh-input" id="w-regurl" name="registration_url" type="url" placeholder="https://…"></div></div></fieldset>' +
        '<div class="mh-field"><label for="w-video">Pre-recorded video URL (optional)</label><input class="mh-input" id="w-video" name="video_url" type="url" placeholder="https://…/video.mp4"></div>' +
        '<label class="mh-check"><input type="checkbox" name="notify" value="1"> Notify people (e-mail their role links)</label>' +
        '<div class="mh-form-actions"><button class="mh-btn"' + dis(!api.connected) + '>Schedule webinar</button></div>', { cls: 'mh-form' }) + '</section>';
      return h;
    },
    webinar: function (d) {
      var base = webinarHash(d.id), h = '<section class="mh-card"><div class="mh-card-header"><h2>' + esc(d.webinar.title) + '</h2><a class="mh-btn mh-btn-sm mh-btn-secondary" href="#/webinars">All webinars</a></div>' +
        tabs(WEBINAR_TABS.map(function (t) { return [t[0], t[1], webinarHash(d.id, t[0])]; }), d.tab);
      if (d.tab === 'overview') {
        h += kv([['Webinar ID', esc(d.id) + copyBtn(d.id), 'mh-mono', true], ['Starts', d.webinar.startAt], ['Ends', d.webinar.endAt], ['Time zone', d.webinar.timezone]]) +
          '<h3 class="mh-mt">Role links</h3><div class="mh-table-wrap"><table class="mh-table"><thead><tr><th>Role</th><th>Link</th><th><span class="mh-sr-only">Copy</span></th></tr></thead><tbody>' + d.links.map(function (l) {
            return '<tr><td><span class="mh-badge">' + l.role + '</span></td><td>' + (l.url ? '<a class="mh-mono" href="' + esc(l.url) + '" target="_blank" rel="noopener">' + esc(l.url) + '</a>' : '<span class="mh-muted">' + esc(l.error || 'No link returned') + '</span>') + '</td><td class="mh-actions">' + (l.url ? copyBtn(l.url) : '') + '</td></tr>';
          }).join('') + '</tbody></table></div>' + form('deleteWebinar', wHidden(d, 'overview') + '<button class="mh-btn mh-btn-danger">Delete webinar</button>', { cls: 'mh-mt', confirm: 'Delete this webinar? Registrants lose their links.' });
      }
      if (d.tab === 'registration') {
        var r = d.registration || W.registrationValues({});
        var q = '';
        for (var i = 0; i < W.QUESTION_ROWS; i++) {
          q += '<div class="mh-form-row"><div class="mh-field"><label for="r-q-' + i + '">Question ' + (i + 1) + '</label><input class="mh-input" id="r-q-' + i + '" name="q_label_' + i + '" value="' + esc(r['q_label_' + i]) + '"></div>' +
            '<div class="mh-field"><label for="r-qt-' + i + '">Type</label><select class="mh-select" id="r-qt-' + i + '" name="q_type_' + i + '">' + opts(W.QUESTION_TYPES, r['q_type_' + i]) + '</select></div>' +
            '<div class="mh-field"><label for="r-qo-' + i + '">Options (select)</label><input class="mh-input" id="r-qo-' + i + '" name="q_options_' + i + '" value="' + esc(r['q_options_' + i]) + '" placeholder="Yes, No"></div>' +
            '<label class="mh-check"><input type="checkbox" name="q_required_' + i + '" value="1"' + chk(r['q_required_' + i]) + '> Required</label></div>';
        }
        h += form('saveRegistration', wHidden(d, 'registration') + '<div class="mh-form-row">' +
          '<div class="mh-field"><label for="r-mode">Registration</label><select class="mh-select" id="r-mode" name="mode">' + opts([['none', 'No registration'], ['page', 'Meet Hour registration page'], ['external', 'External page']], r.mode) + '</select></div>' +
          '<div class="mh-field"><label for="r-url">External URL</label><input class="mh-input" id="r-url" name="external_url" type="url" value="' + esc(r.external_url) + '" placeholder="https://…"></div>' +
          '<div class="mh-field"><label for="r-cap">Capacity</label><input class="mh-input" id="r-cap" name="capacity" type="number" min="0" value="' + esc(r.capacity) + '"><span class="mh-hint">Empty for no limit.</span></div>' +
          '<div class="mh-field"><label for="r-close">Closes at</label><input class="mh-input" id="r-close" name="closes_at" type="datetime-local" value="' + esc(r.closes_at) + '"></div></div>' +
          '<label class="mh-check"><input type="checkbox" name="open" value="1"' + chk(r.open) + '> Registration open</label>' +
          '<fieldset class="mh-fieldset"><legend>Fields</legend><div class="mh-form-row">' + W.FIELD_KEYS.map(function (f) {
            return '<div class="mh-field"><label for="r-f-' + f[0] + '">' + f[1] + '</label><select class="mh-select" id="r-f-' + f[0] + '" name="field_' + f[0] + '">' + opts(['off', 'optional', 'required'], r['field_' + f[0]]) + '</select></div>';
          }).join('') + '</div></fieldset><fieldset class="mh-fieldset"><legend>Custom questions</legend>' + q + '</fieldset>' +
          '<div class="mh-field"><label for="r-hl">Highlights (one per line)</label><textarea class="mh-textarea" id="r-hl" name="highlights" rows="3">' + esc(r.highlights) + '</textarea></div>' +
          '<div class="mh-checks"><label class="mh-check"><input type="checkbox" name="show_speakers" value="1"' + chk(r.show_speakers) + '> Show speakers</label><label class="mh-check"><input type="checkbox" name="show_host" value="1"' + chk(r.show_host) + '> Show host</label><label class="mh-check"><input type="checkbox" name="show_seats_left" value="1"' + chk(r.show_seats_left) + '> Show seats left</label></div>' +
          '<fieldset class="mh-fieldset"><legend>Price</legend><label class="mh-check"><input type="checkbox" name="free" value="1"' + chk(r.free) + '> Free</label><div class="mh-form-row mh-mt">' +
          '<div class="mh-field"><label for="r-amt">Amount</label><input class="mh-input" id="r-amt" name="price_amount" type="number" min="0" step="0.01" value="' + esc(r.price_amount) + '"></div>' +
          '<div class="mh-field"><label for="r-cur">Currency</label><select class="mh-select" id="r-cur" name="price_currency">' + opts(['usd', 'eur', 'gbp', 'inr', 'aud', 'cad'].map(function (c) { return [c, c.toUpperCase()]; }), r.price_currency) + '</select></div></div></fieldset>' +
          '<fieldset class="mh-fieldset"><legend>Reminders</legend><div class="mh-checks">' + W.REMINDERS.map(function (m) { return '<label class="mh-check"><input type="checkbox" name="reminder" value="' + m[0] + '"' + chk(r.reminders.indexOf(m[0]) !== -1) + '> ' + m[1] + '</label>'; }).join('') + '</div></fieldset>' +
          '<fieldset class="mh-fieldset"><legend>Banner</legend>' + (r.banner_url ? '<p><img src="' + esc(r.banner_url) + '" alt="Current banner" style="max-width:100%;max-height:160px;border-radius:8px"></p><label class="mh-check"><input type="checkbox" name="remove_banner" value="1"> Remove the banner</label>' : '') +
          '<div class="mh-field mh-mt"><label for="r-banner">Upload a banner</label><input class="mh-input" id="r-banner" name="banner" type="file" accept="image/*"></div></fieldset>' +
          '<div class="mh-form-actions"><button class="mh-btn">Save registration</button></div>', { cls: 'mh-form' });
      }
      if (d.tab === 'registrants') {
        h += '<div class="mh-row mh-between mh-mb"><span class="mh-muted">' + d.registrants.length + ' registrant(s)</span>' + form('exportRegistrants', wHidden(d, 'registrants') + '<button class="mh-btn mh-btn-secondary mh-btn-sm">Export CSV</button>') + '</div>';
        if (d.registrant) h += '<div class="mh-card"><div class="mh-card-header"><h3>' + esc(d.registrant.name) + '</h3><a class="mh-btn mh-btn-sm mh-btn-secondary" href="' + webinarHash(d.id, 'registrants') + '">Close</a></div>' +
          kv([['Email', d.registrant.email], ['Join link', d.registrant.joinUrl ? '<a class="mh-mono" href="' + esc(d.registrant.joinUrl) + '" target="_blank" rel="noopener">' + esc(d.registrant.joinUrl) + '</a>' + copyBtn(d.registrant.joinUrl) : '—', '', true]]) + '</div>';
        if (!d.registrants.length) h += empty('Nobody has registered yet', 'Add registrants below, or import a list.');
        else {
          h += form('bulkDelete', wHidden(d, 'registrants') + '<div class="mh-table-wrap"><table class="mh-table"><thead><tr><th><span class="mh-sr-only">Select</span></th><th>Name</th><th>Email</th><th>Registered</th><th><span class="mh-sr-only">Actions</span></th></tr></thead><tbody>' + d.registrants.map(function (x) {
            return '<tr><td><input type="checkbox" name="registrant_ids" value="' + esc(x.id) + '" aria-label="Select ' + esc(x.name) + '"></td><td>' + esc(x.name) + '</td><td>' + esc(x.email) + '</td><td>' + esc(x.at) + '</td><td class="mh-actions">' +
              '<a class="mh-btn mh-btn-sm mh-btn-secondary" href="' + webinarHash(d.id, 'registrants') + '&registrant=' + encodeURIComponent(x.id) + '">View</a> <button type="button" class="mh-btn mh-btn-sm mh-btn-ghost" data-submit="resend-' + esc(x.id) + '">Resend e-mail</button> <button type="button" class="mh-btn mh-btn-sm mh-btn-ghost" data-submit="del-reg-' + esc(x.id) + '">Delete</button></td></tr>';
          }).join('') + '</tbody></table></div><div class="mh-form-actions"><button class="mh-btn mh-btn-sm mh-btn-danger">Delete selected</button></div>', { confirm: 'Delete the selected registrants? They lose their join links.' }) +
            d.registrants.map(function (x) {
              return form('resendRegistrant', wHidden(d, 'registrants') + hidden('registrant_id', x.id), { cls: 'mh-hidden' }).replace('<form ', '<form id="resend-' + esc(x.id) + '" ') +
                form('deleteRegistrant', wHidden(d, 'registrants') + hidden('registrant_id', x.id), { cls: 'mh-hidden', confirm: 'Delete ' + x.name + '? They lose their join link.' }).replace('<form ', '<form id="del-reg-' + esc(x.id) + '" ');
            }).join('');
        }
        h += '<div class="mh-grid mh-grid-2 mh-mt">' + form('registrant', wHidden(d, 'registrants') + '<h3>Add registrant</h3><div class="mh-form-row"><div class="mh-field"><label for="a-first">First name</label><input class="mh-input" id="a-first" name="first_name" required></div><div class="mh-field"><label for="a-last">Last name</label><input class="mh-input" id="a-last" name="last_name"></div></div><div class="mh-field"><label for="a-email">Email</label><input class="mh-input" id="a-email" name="email" type="email" required></div><div class="mh-form-actions"><button class="mh-btn">Add registrant</button></div>', { cls: 'mh-form mh-card' }) +
          form('importRegistrants', wHidden(d, 'registrants') + '<h3>Import</h3><div class="mh-field"><label for="imp-csv">CSV or pasted rows</label><textarea class="mh-textarea mh-mono" id="imp-csv" name="csv" rows="4" placeholder="email,first_name,last_name&#10;ada@example.com,Ada,Lovelace"></textarea><span class="mh-hint">Or pick a file: <input type="file" accept=".csv,text/csv" data-csv-into="imp-csv" aria-label="CSV file"></span></div>' +
            '<div class="mh-field"><label for="imp-group">Or a contact group</label><select class="mh-select" id="imp-group" name="contact_group_id"><option value="">None</option>' + d.groups.map(function (g) { return '<option value="' + esc(g.id) + '">' + esc(text(g.name)) + '</option>'; }).join('') + '</select></div><div class="mh-form-actions"><button class="mh-btn">Import</button></div>', { cls: 'mh-form mh-card' }) + '</div>';
      }
      if (d.tab === 'payments') {
        h += d.payments.length ? '<div class="mh-table-wrap"><table class="mh-table"><thead><tr><th>Name</th><th>Email</th><th>Amount</th><th>Gateway</th><th>Status</th><th>Paid at</th></tr></thead><tbody>' + d.payments.map(function (x) {
          return '<tr><td>' + esc(x.name) + '</td><td>' + esc(x.email) + '</td><td>' + esc(x.amount) + '</td><td>' + esc(x.gateway) + '</td><td><span class="mh-badge">' + esc(x.status) + '</span></td><td>' + esc(x.paidAt) + '</td></tr>';
        }).join('') + '</tbody></table></div>' : empty('No payments', 'Free webinars have no payments. Paid registrations appear here.');
      }
      if (d.tab === 'people') {
        if (d.peopleNotice) h += '<div class="mh-alert mh-alert-info" role="status"><strong>Not deployed yet</strong>' + esc(d.peopleNotice) + '</div>';
        else {
          h += d.participants.length ? '<div class="mh-table-wrap"><table class="mh-table"><thead><tr><th>Name</th><th>Email</th><th>Role and destination</th><th>Join link</th><th><span class="mh-sr-only">Actions</span></th></tr></thead><tbody>' + d.participants.map(function (x) {
            return '<tr><td>' + esc(x.name) + '</td><td>' + esc(x.email) + '</td><td>' + form('updateParticipant', wHidden(d, 'people') + hidden('participant_id', x.id) +
              '<label class="mh-sr-only" for="pr-' + esc(x.id) + '">Role</label><select class="mh-select" id="pr-' + esc(x.id) + '" name="role">' + opts(W.ROLES, x.role) + '</select>' +
              '<label class="mh-sr-only" for="pd-' + esc(x.id) + '">Destination</label><select class="mh-select" id="pd-' + esc(x.id) + '" name="initial_destination">' + opts(['main', 'backstage'], x.destination) + '</select><button class="mh-btn mh-btn-sm mh-btn-secondary">Change</button>', { cls: 'mh-row' }) + '</td>' +
              '<td>' + (x.joinUrl ? '<button type="button" class="mh-btn mh-btn-sm mh-btn-ghost" data-mh-copy="' + esc(x.joinUrl) + '">Copy link</button>' : '—') + '</td><td class="mh-actions">' +
              form('removeParticipant', wHidden(d, 'people') + hidden('participant_id', x.id) + '<button class="mh-btn mh-btn-sm mh-btn-ghost">Remove</button>', { confirm: 'Remove ' + x.name + ' from this webinar? They are told by e-mail.' }) + '</td></tr>';
          }).join('') + '</tbody></table></div>' : empty('No people yet', 'Add moderators, panelists, presenters and participants.');
          h += form('addParticipant', wHidden(d, 'people') + '<h3>Add a person</h3><div class="mh-form-row"><div class="mh-field"><label for="np-name">Name</label><input class="mh-input" id="np-name" name="name" required></div><div class="mh-field"><label for="np-email">Email</label><input class="mh-input" id="np-email" name="email" type="email"></div>' +
            '<div class="mh-field"><label for="np-role">Role</label><select class="mh-select" id="np-role" name="role">' + opts(W.ROLES, 'panelist') + '</select></div><div class="mh-field"><label for="np-dest">Starts in</label><select class="mh-select" id="np-dest" name="initial_destination">' + opts(['main', 'backstage'], 'main') + '</select></div></div>' +
            '<label class="mh-check"><input type="checkbox" name="notify" value="1" checked> E-mail them their link</label><div class="mh-form-actions"><button class="mh-btn">Add person</button></div>', { cls: 'mh-form mh-mt' });
        }
      }
      return h + '</section>';
    },
    actions: {
      scheduleWebinar: function (api, f) {
        var names = arr(f.person_name), emails = arr(f.person_email), roles = arr(f.person_role), people = [];
        names.forEach(function (n, i) { if (n || emails[i]) people.push({ name: n, email: emails[i] || '', role: roles[i] || 'participant' }); });
        var body = Object.assign({ title: f.title, topic: f.title, startAt: f.start_at, endAt: f.end_at, timezone: f.timezone || 'UTC', setup: { visitors: bool(f.visitors) }, people: people }, W.scheduleRegistration(f));
        if (f.video_url) { body.videoSource = 'url'; body.videoUrl = f.video_url; }
        return api.call('scheduleWebinar', body).then(function (r) {
          var id = first(r, ['room', 'meeting_id'], first((r && r.data) || {}, ['room', 'meeting_id'], ''));
          return { notice: 'Webinar scheduled.', go: id ? webinarHash(id) : '#/webinars' };
        });
      },
      deleteWebinar: function (api, f) { return api.call('deleteWebinar', { room: f.webinar }).then(function () { return { notice: 'Webinar deleted.', go: '#/webinars' }; }); },
      saveRegistration: function (api, f) {
        // A chosen banner is a File, sent as multipart/form-data. If the save also clears a list, the banner goes in a
        // second call (multipart leaves empty lists out).
        var requests = W.registrationRequests(Object.assign({ room: f.webinar }, W.registrationBody(f)), f.banner && f.banner.size ? f.banner : null);
        return requests.reduce(function (p, body) { return p.then(function () { return api.call('updateRegistration', body); }); }, Promise.resolve())
          .then(function () { return { notice: 'Registration saved.' }; });
      },
      registrant: function (api, f) { return api.call('createRegistrant', { room: f.webinar, first_name: f.first_name, last_name: f.last_name, email: f.email }).then(function () { return { notice: 'Registrant added.' }; }); },
      resendRegistrant: function (api, f) { return api.call('resendRegistrantEmail', { room: f.webinar, registrant_id: num(f.registrant_id, 0) || f.registrant_id }).then(function () { return { notice: 'Registration e-mail sent again.' }; }); },
      deleteRegistrant: function (api, f) { return api.call('deleteRegistrants', { room: f.webinar, registrant_id: num(f.registrant_id, 0) || f.registrant_id }).then(function () { return { notice: 'Registrant deleted.' }; }); },
      bulkDelete: function (api, f) {
        var ids = arr(f.registrant_ids).map(function (x) { return num(x, 0) || x; }).filter(Boolean);
        if (!ids.length) return Promise.reject({ message: 'Select at least one registrant.' });
        return api.call('deleteRegistrants', { room: f.webinar, registrant_ids: ids }).then(function () { return { notice: ids.length + ' registrant(s) deleted.' }; });
      },
      importRegistrants: function (api, f) {
        var body = { room: f.webinar }, rows = W.parseRegistrantsCsv(f.csv);
        if (rows.length) body.registrants = rows;
        if (f.contact_group_id) body.contact_group_id = num(f.contact_group_id, 0) || f.contact_group_id;
        if (!rows.length && !f.contact_group_id) return Promise.reject({ message: 'Paste rows with an email column, or choose a contact group.' });
        return api.call('importRegistrants', body).then(function (r) { return { notice: W.importSummary(r) }; });
      },
      exportRegistrants: function (api, f) {
        // The SDK returns the CSV as a string; the browser saves it as a .csv file.
        return api.call('exportRegistrants', { room: f.webinar }).then(function (csv) {
          api.download(W.exportFilename(f.webinar), String(csv || ''), 'text/csv');
          return { notice: 'Registrants exported.', keep: true };
        });
      },
      addParticipant: function (api, f) { return people(api.call('addParticipant', Object.assign({ room: f.webinar }, W.participantBody(f))), 'Person added.'); },
      updateParticipant: function (api, f) {
        return people(api.call('updateParticipant', { room: f.webinar, participant_id: num(f.participant_id, 0) || f.participant_id, role: f.role, initial_destination: f.initial_destination === 'backstage' ? 'backstage' : 'main' }), 'Person updated.');
      },
      removeParticipant: function (api, f) { return people(api.call('removeParticipant', { room: f.webinar, participant_id: num(f.participant_id, 0) || f.participant_id, notify: 1 }), 'Person removed.'); }
    }
  };
  // People actions: a 404 means portal PR #1581 isn't deployed; show the notice, not an error.
  function people(promise, done) {
    return promise.then(function () { return { notice: done }; }, function (e) { if (W.isNotDeployed(e)) throw { info: true, message: W.PEOPLE_NOT_DEPLOYED }; throw e; });
  }

  P.subscription = {
    nav: 'Subscription', title: 'Subscription', subtitle: 'Your plan, licences and billing.',
    methods: ['subscriptions.mySubscription', 'account.getCurrentSubscriptionFeatures', 'subscriptions.listUserSubscriptions', 'subscriptions.refundPreview', 'subscriptions.updateLicenceQuantity',
      'subscriptions.pauseSubscription', 'subscriptions.resumeSubscription', 'subscriptions.cancelSubscription', 'subscriptions.cancelScheduledChange', 'subscriptions.switchSubscription'],
    load: function (api) {
      if (!api.connected) return Promise.resolve({});
      return Promise.all([settled(api.call('mySubscription', {})), settled(api.call('getCurrentSubscriptionFeatures', {})), settled(api.call('listUserSubscriptions', {})), settled(api.call('refundPreview', {}))]).then(function (r) {
        var s = objFrom(r[0].data, ['subscription', 'data']);
        var fd = (r[1].data && (r[1].data.features || (r[1].data.data && r[1].data.data.features) || r[1].data.data)) || {};
        return { error: firstError(r[0], r[1], r[2]), refund: r[3].data || null, subs: listFrom(r[2].data, ['subscriptions', 'user_subscriptions']),
          plan: { name: text(first(s, ['plan_name', 'name', 'plan'], null)), status: text(first(s, ['status', 'subscription_status'], null)), licences: text(first(s, ['quantity', 'licence_quantity', 'licenses', 'total_licenses'], null)),
            renews: text(first(s, ['next_billing_date', 'renews_at', 'end_date', 'expiry_date'], null)), price: text(first(s, ['price', 'amount'], null)), id: first(s, ['subscription_id', 'id'], '') },
          features: Array.isArray(fd) ? fd.map(function (x) { return [text(x.name || x.feature || x), text(x.value !== undefined ? x.value : 'Included')]; })
            : Object.keys(fd).filter(function (k) { return typeof fd[k] !== 'object'; }).map(function (k) { return [k.replace(/_/g, ' '), text(fd[k])]; }) };
      });
    },
    render: function (d, p, api) {
      if (!api.connected) return '<section class="mh-card">' + notConnected('your subscription') + '</section>';
      var pl = d.plan;
      return '<div class="mh-alert mh-alert-warning" role="note"><strong>These actions change real billing</strong>Each one asks first and says what happens.</div><div class="mh-grid mh-grid-2">' +
        '<section class="mh-card"><div class="mh-card-header"><h2>' + esc(pl.name) + '</h2><span class="mh-badge">' + esc(pl.status) + '</span></div>' +
        kv([['Subscription ID', text(pl.id), 'mh-mono'], ['Licences', pl.licences], ['Renews', pl.renews], ['Price', pl.price]]) + '<h3 class="mh-mt">Features</h3>' +
        (d.features.length ? kv(d.features) : '<p class="mh-muted">No feature list returned.</p>') +
        (d.refund ? '<details class="mh-mt"><summary>Refund preview</summary><pre class="mh-code">' + esc(JSON.stringify(d.refund, null, 2)) + '</pre></details>' : '') + '</section>' +
        '<section class="mh-card"><div class="mh-card-header"><h2>Change</h2></div>' +
        form('quantity', '<label for="s-qty">Licences</label><input class="mh-input" id="s-qty" name="qty" type="number" min="1" value="' + esc(num(pl.licences, 1) || 1) + '" style="max-width:7rem"><button class="mh-btn mh-btn-secondary">Update licences</button>', { cls: 'mh-row', confirm: 'Change the licence quantity? Your next invoice is prorated.' }) +
        form('pause', '<label for="s-months">Pause for</label><select class="mh-select" id="s-months" name="months" style="max-width:9rem"><option value="1">1 month</option><option value="2">2 months</option><option value="3">3 months</option></select><button class="mh-btn mh-btn-secondary">Pause</button>', { cls: 'mh-row mh-mt', confirm: 'Pause billing? Meetings stop working until you resume.' }) +
        '<div class="mh-row mh-mt">' + form('resume', '<button class="mh-btn mh-btn-secondary">Resume</button>', { confirm: 'Resume the subscription? Billing starts again today.' }) +
        form('cancelChange', '<button class="mh-btn mh-btn-secondary">Cancel scheduled change</button>', { confirm: 'Cancel the scheduled plan change? Your current plan continues.' }) +
        form('cancel', '<button class="mh-btn mh-btn-danger">Cancel subscription</button>', { confirm: 'Cancel the subscription at the end of the current term? You keep access until then.' }) + '</div>' +
        (d.subs.length > 1 ? form('switch', '<label for="s-switch">Switch to</label><select class="mh-select" id="s-switch" name="subscription_id">' + d.subs.map(function (s) { return '<option value="' + esc(first(s, ['subscription_id', 'id'], '')) + '">' + esc(text(first(s, ['plan_name', 'name'], null))) + (s.status ? ' (' + esc(s.status) + ')' : '') + '</option>'; }).join('') + '</select><button class="mh-btn mh-btn-secondary">Switch</button>', { cls: 'mh-row mh-mt', confirm: 'Switch the active subscription? Pages show the other subscription\'s data.' }) : '') +
        '</section></div>';
    },
    actions: {
      quantity: function (api, f) { return api.call('updateLicenceQuantity', { qty: num(f.qty, 1) }).then(function () { return { notice: 'Licence quantity updated.' }; }); },
      pause: function (api, f) { return api.call('pauseSubscription', { months: num(f.months, 1) }).then(function () { return { notice: 'Subscription paused.' }; }); },
      resume: function (api) { return api.call('resumeSubscription', {}).then(function () { return { notice: 'Subscription resumed.' }; }); },
      cancelChange: function (api) { return api.call('cancelScheduledChange', {}).then(function () { return { notice: 'Scheduled change cancelled.' }; }); },
      cancel: function (api) { return api.call('cancelSubscription', { cancel_type: 'end_of_term' }).then(function () { return { notice: 'Subscription cancelled.' }; }); },
      'switch': function (api, f) { return api.call('switchSubscription', { subscription_id: num(f.subscription_id, 0) || f.subscription_id }).then(function () { return { notice: 'Switched subscription.' }; }); }
    }
  };

  P.notifications = {
    nav: 'Notifications', title: 'Notifications', subtitle: 'What Meet Hour has told you.',
    methods: ['notifications.notificationCentre', 'notifications.markNotificationsRead', 'notifications.saveNotificationSettings'],
    load: function (api) {
      if (!api.connected) return Promise.resolve({ rows: [] });
      return settled(api.call('notificationCentre', { limit: 50, page: 1 })).then(function (r) { return { error: r.error, rows: listFrom(r.data, ['notifications']) }; });
    },
    render: function (d, p, api) {
      var unread = d.rows.filter(function (n) { return !bool(first(n, ['is_read', 'read'], 0)); }).length;
      var h = '<div class="mh-grid mh-grid-2"><section class="mh-card"><div class="mh-card-header"><h2>Inbox ' + (unread ? '<span class="mh-badge mh-badge-warning">' + unread + ' unread</span>' : '') + '</h2>' + form('read', '<button class="mh-btn mh-btn-sm mh-btn-secondary"' + dis(!api.connected || !unread) + '>Mark all read</button>') + '</div>';
      if (!api.connected) h += notConnected('notifications');
      else if (!d.rows.length) h += empty('Nothing new', 'Meet Hour tells you here about meetings, recordings and billing.');
      else h += d.rows.map(function (n) {
        var un = !bool(first(n, ['is_read', 'read'], 0)), body = text(first(n, ['message', 'body', 'description'], null), '');
        return '<div class="mh-card"><div class="mh-row mh-between"><strong>' + esc(text(first(n, ['title', 'subject', 'type'], null))) + '</strong>' + (un ? '<span class="mh-badge mh-badge-warning">Unread</span>' : '') + '</div>' + (body ? '<p>' + esc(body) + '</p>' : '') +
          '<div class="mh-row mh-between"><span class="mh-muted">' + esc(text(first(n, ['created_at', 'date'], null))) + '</span>' + (un ? form('read', hidden('ids', n.id) + '<button class="mh-btn mh-btn-sm mh-btn-ghost">Mark read</button>') : '') + '</div></div>';
      }).join('');
      h += '</section><section class="mh-card"><div class="mh-card-header"><h2>Settings</h2></div>' + form('settings',
        '<label class="mh-check"><input type="checkbox" name="email_notification" value="1" checked> Email notifications</label><label class="mh-check"><input type="checkbox" name="push_notification" value="1" checked> Push notifications</label>' +
        '<label class="mh-check"><input type="checkbox" name="sms_notification" value="1"> SMS notifications</label><label class="mh-check"><input type="checkbox" name="participant_notify_email" value="1" checked> Email me when participants join</label>' +
        '<div class="mh-form-actions"><button class="mh-btn"' + dis(!api.connected) + '>Save settings</button></div>', { cls: 'mh-form' }) + '</section></div>';
      return h;
    },
    actions: {
      read: function (api, f) { var ids = arr(f.ids).map(Number).filter(Boolean); return api.call('markNotificationsRead', { ids: ids, all: ids.length ? 0 : 1 }).then(function () { return { notice: 'Marked as read.' }; }); },
      settings: function (api, f) {
        return api.call('saveNotificationSettings', { email_notification: bool(f.email_notification) ? 1 : 0, sms_notification: bool(f.sms_notification) ? 1 : 0, push_notification: bool(f.push_notification) ? 1 : 0, participant_notify_email: bool(f.participant_notify_email) ? 1 : 0 })
          .then(function () { return { notice: 'Notification settings saved.' }; });
      }
    }
  };

  P.webhooks = {
    nav: 'Webhooks', title: 'Webhooks', subtitle: 'Events Meet Hour sends to this example.', noConnectWarning: true,
    methods: ['GET /api/webhooks/events (the Node.js example receives and verifies them with webhooks.verifySignature / parseEvent)'],
    load: function (api) { return api.webhookEvents().then(function (r) { return { events: r.events || [] }; }, function (e) { return { events: [], error: e }; }); },
    render: function (d, p, api) {
      var url = api.backend.replace(/\/api\/?$/, '') + '/webhooks/meethour';
      return '<section class="mh-card"><div class="mh-card-header"><h2>Receiver</h2></div><p>A browser cannot receive webhooks, so the Node.js example does it and checks the <code>X-Signature</code> header. Paste its URL in the portal under <strong>Developers &gt; Webhook Setup</strong>:</p>' +
        '<p class="mh-mono">' + esc(url) + copyBtn(url) + '</p><div class="mh-form-actions"><a class="mh-btn mh-btn-secondary" href="#/webhooks" data-refresh>Refresh</a></div></section>' +
        '<section class="mh-card"><div class="mh-card-header"><h2>Last ' + d.events.length + ' events</h2><span class="mh-muted">Newest first (up to 50).</span></div>' + (d.events.length ? '<div class="mh-table-wrap"><table class="mh-table"><thead><tr><th>Event</th><th>Received</th><th>Signature</th><th>Payload</th></tr></thead><tbody>' + d.events.map(function (e) {
          return '<tr><td><strong>' + esc(e.type) + '</strong><br><span class="mh-muted mh-mono">' + esc(e.id) + '</span></td><td>' + esc(e.receivedAt) + '</td><td><span class="mh-badge ' + (e.verified ? 'mh-badge-success' : e.signature === 'invalid' ? 'mh-badge-danger' : 'mh-badge-muted') + '">' + esc(e.signature) + '</span></td><td><details><summary>Show</summary><pre class="mh-code">' + esc(JSON.stringify(e.payload, null, 2)) + '</pre></details></td></tr>';
        }).join('') + '</tbody></table></div>' : empty('No events yet', 'Join or leave a meeting, or save a recording, to get one.')) + '</section>';
    }
  };

  P.explorer = {
    nav: 'API Explorer', title: 'API Explorer', subtitle: 'Call any endpoint and see the raw request and response.', methods: ['any endpoint by name, through POST /api/v1.2/<path>'],
    load: function (api, p) { return api.loadEndpoints().then(function (t) { return { table: t, name: p.name || 'upcomingMeetings' }; }, function (e) { return { error: e, table: null, name: 'upcomingMeetings' }; }); },
    render: function (d) {
      if (!d.table) return '<section class="mh-card">' + empty('Endpoint table not loaded', 'Start the Node.js example: it serves the SDK\'s endpoint table at /api/endpoints.') + '</section>';
      var def = d.table.endpoints[d.name] || { required: [], optional: [] }, sample = {};
      def.required.forEach(function (k) { sample[k] = ''; });
      var h = '<section class="mh-card">' + form('send', '<div class="mh-field"><label for="x-name">Endpoint</label><select class="mh-select" id="x-name" name="name" data-explorer-select>' + Object.keys(d.table.modules).map(function (m) {
        return '<optgroup label="' + esc(m) + '">' + d.table.modules[m].map(function (n) { return '<option value="' + esc(n) + '"' + sel(n, d.name) + '>' + esc(m + '.' + n) + '</option>'; }).join('') + '</optgroup>';
      }).join('') + '</select></div><p class="mh-hint mh-mono">' + esc(def.http + ' ' + (def.versioned ? '/api/v1.2/' : '/') + def.path) + '</p><p class="mh-hint">' + (def.optional.length ? 'Optional: ' + esc(def.optional.join(', ')) : 'No optional fields.') + '</p>' +
        '<div class="mh-field"><label for="x-body">JSON body</label><textarea class="mh-textarea mh-mono" id="x-body" name="body" rows="10" spellcheck="false">' + esc(d.bodyText !== undefined ? d.bodyText : JSON.stringify(sample, null, 2)) + '</textarea></div><div class="mh-form-actions"><button class="mh-btn">Send</button></div>', { cls: 'mh-form' }) + '</section>';
      if (d.result) h += '<section class="mh-card"><div class="mh-card-header"><h2>Response</h2><span class="mh-badge ' + (d.result.ok ? 'mh-badge-success' : 'mh-badge-danger') + '">' + esc(d.result.status) + '</span></div><pre class="mh-code">' + esc(JSON.stringify(d.result.data, null, 2)) + '</pre></section>';
      return h;
    },
    after: function (root) {
      var s = root.querySelector('[data-explorer-select]');
      if (s) s.addEventListener('change', function () { window.location.hash = '#/explorer?name=' + encodeURIComponent(s.value); });
    },
    actions: {
      send: function (api, f, p, d) {
        var body;
        d.bodyText = f.body;
        try { body = f.body && f.body.trim() ? JSON.parse(f.body) : {}; } catch (e) { return Promise.reject({ message: 'The body is not valid JSON: ' + e.message }); }
        if (f.name === 'login' || f.name === 'refreshToken') return Promise.reject({ message: f.name + ' runs on the backend (POST /api/token): the browser never holds the client secret.' });
        return api.call(f.name, body).then(function (r) { d.result = { ok: true, status: 200, data: r }; return { keep: true }; },
          function (e) { d.result = { ok: false, status: e.status || 'error', data: e.body || { message: e.message } }; throw e; });
      }
    }
  };

  // ---------- shell: breadcrumb and header card (app.js puts them in the page) ----------
  var ICONS = { Home: 'home', Settings: 'settings', Meetings: 'meetings', Schedule: 'schedule', Join: 'join', Contacts: 'contacts', Hosts: 'hosts', Recordings: 'recordings',
    Transcriptions: 'transcriptions', Analytics: 'analytics', Webinars: 'webinars', Subscription: 'subscription', Notifications: 'notifications', Webhooks: 'webhooks', 'API Explorer': 'explorer' };
  function breadcrumb(page, name) {
    var trail = name === 'home' ? ['Home'] : ['schedule', 'join', 'meeting'].indexOf(name) !== -1 ? ['<a href="#/meetings">Meetings</a>', esc(page.title)] : [esc(page.nav)];
    return '<li><a href="#/home">Meet Hour</a></li>' + trail.map(function (t, i) { return i === trail.length - 1 ? '<li aria-current="page">' + t + '</li>' : '<li>' + t + '</li>'; }).join('');
  }
  function pageHeader(page) {
    var link = page.headerLink;
    return '<div class="mh-page-header"><div class="mh-page-title"><span class="mh-icon-chip"><i class="mh-ico mh-ico-' + (ICONS[page.nav] || 'home') + '" aria-hidden="true"></i></span>' +
      '<div><h1>' + esc(page.title) + '</h1><p>' + esc(page.subtitle) + '</p></div></div>' +
      (link ? '<div class="mh-btn-group"><a class="mh-btn" href="' + link[0] + '">' + (link[2] ? '<i class="mh-ico mh-ico-' + link[2] + '" aria-hidden="true"></i>' : '') + esc(link[1]) + '</a></div>' : '') + '</div>';
  }

  global.MeetHourPages = { pages: P, esc: esc, breadcrumb: breadcrumb, pageHeader: pageHeader, NAV: [
    ['Start', [['Home', 'home'], ['Settings', 'settings']]], ['Meetings', [['Meetings', 'meetings'], ['Schedule', 'schedule'], ['Join', 'join']]],
    ['People', [['Contacts', 'contacts'], ['Hosts', 'hosts']]], ['Content', [['Recordings', 'recordings'], ['Transcriptions', 'transcriptions']]],
    ['Insights', [['Analytics', 'analytics']]], ['Webinars', [['Webinars', 'webinars']]], ['Account', [['Subscription', 'subscription'], ['Notifications', 'notifications']]],
    ['Developer', [['Webhooks', 'webhooks'], ['API Explorer', 'explorer']]]] };
})(window);
