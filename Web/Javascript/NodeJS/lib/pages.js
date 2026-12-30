'use strict';
// Page handlers shared by the Node.js (Express) and Sails.js examples.
// Each handler takes { method, query, body } and returns { view, locals } or { redirect }.
// The adapters (server.js for Express, api/controllers/PagesController.js for Sails) do the rest.
const mh = require('./meethour');
const u = require('./util');
const w = require('./webinar');
const webhooks = require('./webhooks');

const PAGES = {
  home: { nav: 'Home', title: 'Welcome', subtitle: 'Connect your Meet Hour developer account, then schedule your first meeting.' },
  settings: { nav: 'Settings', title: 'Settings', subtitle: 'Your Meet Hour developer credentials. They stay on this server.' },
  meetings: { nav: 'Meetings', title: 'Meetings', subtitle: 'Upcoming, past, missed and archived meetings.' },
  meeting: { nav: 'Meetings', title: 'Meeting details', subtitle: 'What the meeting is, who is invited, and its occurrences.' },
  schedule: { nav: 'Schedule', title: 'Schedule', subtitle: 'Create a meeting now, or schedule one for later.' },
  join: { nav: 'Join', title: 'Join', subtitle: 'Choose a meeting and how you want to join.' },
  contacts: { nav: 'Contacts', title: 'Contacts', subtitle: 'People you can invite to meetings.' },
  hosts: { nav: 'Hosts', title: 'Hosts', subtitle: 'Licensed hosts on your subscription and what they may do.' },
  recordings: { nav: 'Recordings', title: 'Recordings', subtitle: 'Cloud recordings of your meetings.' },
  transcriptions: { nav: 'Transcriptions', title: 'Transcriptions', subtitle: 'Meeting transcripts and your transcription quota.' },
  analytics: { nav: 'Analytics', title: 'Analytics', subtitle: 'How your meetings are used.' },
  webinars: { nav: 'Webinars', title: 'Webinars', subtitle: 'Webinars with registration, panelists and an audience.' },
  subscription: { nav: 'Subscription', title: 'Subscription', subtitle: 'Your plan, licences and billing.' },
  notifications: { nav: 'Notifications', title: 'Notifications', subtitle: 'What Meet Hour has told you.' },
  webhooks: { nav: 'Webhooks', title: 'Webhooks', subtitle: 'Events Meet Hour sends to this example.' },
  explorer: { nav: 'API Explorer', title: 'API Explorer', subtitle: 'Call any endpoint and see the raw request and response.' }
};

const METHODS = {
  home: ['account.getUserDetails', 'account.getDashboard', 'meetings.upcomingMeetings'],
  settings: ['auth.login', 'auth.refreshToken'],
  meetings: ['meetings.upcomingMeetings', 'meetings.completedMeetings', 'meetings.missedMeetings', 'meetings.archivedMeetings',
    'meetings.archiveMeeting', 'meetings.deleteMeeting', 'meetings.cancelMeeting (Decline, invitees only)'],
  meeting: ['meetings.viewMeeting', 'meetings.archiveMeeting', 'meetings.deleteMeeting', 'meetings.cancelMeeting (Decline, invitees only)', 'meetings.updateOccurrence', 'meetings.deleteOccurrence'],
  schedule: ['utility.getTimezones', 'contacts.listContacts', 'meetings.scheduleMeeting', 'meetings.editMeeting', 'meetings.viewMeeting'],
  join: ['meetings.viewMeeting', 'meetings.generateJwt'],
  contacts: ['contacts.listContacts', 'contacts.searchContacts', 'contacts.addContact', 'contacts.editContact', 'contacts.deleteContact',
    'contacts.listGroups', 'contacts.addGroup', 'contacts.editGroup', 'contacts.deleteGroup', 'contacts.listGroupContacts',
    'contacts.addContactsToGroup', 'contacts.removeContactsFromGroup', 'contacts.importGroupContacts'],
  hosts: ['hosts.listHosts', 'hosts.addHost', 'hosts.editHost', 'hosts.deleteHost', 'hosts.listHostPermissions',
    'hosts.getHostPermissions', 'hosts.saveHostPermissions', 'contacts.listContacts', 'subscriptions.mySubscription'],
  recordings: ['recordings.listRecordings', 'recordings.getRecording', 'recordings.deleteRecording', 'storage.saveDefaultStorage'],
  transcriptions: ['recordings.getTranscriptionQuota', 'recordings.listTranscriptions', 'recordings.viewTranscription'],
  analytics: ['analytics.usageAnalytics', 'analytics.listAnalytics', 'analytics.meetingAnalytics', 'analytics.meetingAnalyticsV13', 'analytics.meetingFeedback'],
  webinars: ['webinars.listWebinars', 'webinars.scheduleWebinar', 'webinars.viewWebinar', 'webinars.deleteWebinar', 'webinars.webinarToken',
    'webinars.viewRegistration', 'webinars.updateRegistration', 'webinars.uploadRegistrationMedia', 'webinars.createRegistrant', 'webinars.listRegistrants',
    'webinars.viewRegistrant', 'webinars.resendRegistrantEmail', 'webinars.deleteRegistrants', 'webinars.importRegistrants', 'webinars.exportRegistrants',
    'webinars.listWebinarPayments', 'webinars.listParticipants', 'webinars.addParticipant', 'webinars.updateParticipant', 'webinars.removeParticipant',
    'contacts.listGroups'],
  subscription: ['subscriptions.mySubscription', 'account.getCurrentSubscriptionFeatures', 'subscriptions.listUserSubscriptions',
    'subscriptions.refundPreview', 'subscriptions.updateLicenceQuantity', 'subscriptions.pauseSubscription',
    'subscriptions.resumeSubscription', 'subscriptions.cancelSubscription', 'subscriptions.cancelScheduledChange',
    'subscriptions.switchSubscription'],
  notifications: ['notifications.notificationCentre', 'notifications.markNotificationsRead', 'notifications.saveNotificationSettings'],
  webhooks: ['webhooks.verifySignature', 'webhooks.parseEvent'],
  explorer: ['client.call(name, body)']
};

const MEETING_LISTS = {
  upcoming: 'upcomingMeetings',
  completed: 'completedMeetings',
  missed: 'missedMeetings',
  archived: 'archivedMeetings'
};

const HOST_PERMISSIONS = [
  ['create_contact', 'Create contacts'], ['get_own_contacts', 'See own contacts'], ['get_all_contacts', 'See all contacts'],
  ['get_own_recordings', 'See own recordings'], ['get_all_recordings', 'See all recordings'],
  ['get_own_analytics', 'See own analytics'], ['get_all_analytics', 'See all analytics'],
  ['get_own_invoice', 'See own invoices'], ['get_all_invoices', 'See all invoices'],
  ['config_settings', 'Conference settings'], ['ui_settings', 'UI settings'], ['theme_settings', 'Theme settings'],
  ['developer_settings', 'Developer settings']
];

const WEBINAR_ROLES = ['moderator', 'panelist', 'presenter', 'participant', 'visitor'];

function view(name, page, locals = {}) {
  return { view: name, page, locals };
}

function back(path, notice, kind = 'success') {
  const sep = path.includes('?') ? '&' : '?';
  const key = { success: 'notice', danger: 'problem', info: 'info' }[kind] || 'notice';
  return { redirect: `${path}${sep}${key}=${encodeURIComponent(notice)}` };
}

// Redirect after an SDK call: the success notice or the API's error.
function after(path, r, done) {
  if (r.error) return back(path, r.error.message, 'danger');
  return back(path, done);
}

// Runs one SDK call and returns { data } or { error }.
async function attempt(name, body) {
  const client = await mh.ensureConnected();
  if (!client) return { error: { message: 'Not connected.', errors: {} }, notConnected: true };
  try {
    return { data: await client.call(name, body) };
  } catch (err) {
    return { error: mh.describe(err) };
  }
}

function timezonesFrom(resp) {
  const list = u.listFrom(resp, ['timezones', 'timezone', 'data']);
  const out = list.map(t => (typeof t === 'string' ? t : u.first(t, ['value', 'name', 'timezone', 'tz'], ''))).filter(Boolean);
  if (out.length) return out;
  try {
    return Intl.supportedValuesOf('timeZone');
  } catch (e) {
    return ['UTC'];
  }
}

function contactName(c) {
  return [u.first(c, ['firstname', 'first_name'], ''), u.first(c, ['lastname', 'last_name'], '')].join(' ').trim() || u.text(c.email);
}

function meetingRow(m) {
  return {
    id: u.first(m, ['id'], ''),
    meetingId: u.first(m, ['meeting_id'], ''),
    topic: u.text(u.first(m, ['topic', 'meeting_name', 'title'], null), 'Untitled meeting'),
    starts: u.text(u.first(m, ['meeting_at', 'start_time', 'meeting_date'], null)),
    timezone: u.text(m.timezone, ''),
    duration: u.duration(m),
    // "When" column: day and time in the meeting's time zone (start_time is UTC).
    when: u.when(u.first(m, ['start_time', 'meeting_at'], null), u.text(m.timezone, '') || undefined),
    initials: u.initials(u.first(m, ['topic', 'meeting_name', 'title'], '')),
    recurring: u.recurrence(m),
    passcode: u.first(m, ['passcode'], ''),
    // pcode is the conference's passcode hash (also in joinURL), not the passcode people type.
    pcode: u.first(m, ['pcode'], ''),
    // is_editable is 1 when the signed-in user organizes the meeting. Organizers edit, archive and delete;
    // invitees can only decline (cancelMeeting answers 403 to the organizer).
    organizer: m.is_editable === undefined || m.is_editable === null ? true : u.bool(m.is_editable)
  };
}

function parseMaybeJson(value) {
  if (typeof value !== 'string') return value || {};
  try {
    return JSON.parse(value);
  } catch (e) {
    return {};
  }
}

// meeting.settings holds upper-case keys (WHITE_BOARD, PRESENTATION_MODE, ...): an object in viewMeeting,
// a JSON string in the lists.
function setting(meeting, key) {
  const settings = parseMaybeJson(meeting.settings || meeting.meeting_settings);
  for (const k of [key, key.toLowerCase()]) {
    if (settings[k] !== undefined && settings[k] !== null) return settings[k];
    if (meeting[k] !== undefined && meeting[k] !== null) return meeting[k];
  }
  const options = u.arr(settings.options || meeting.options).map(String);
  return options.length ? options.includes(key) : undefined;
}

const TOOL_KEYS = [['Whiteboard', 'WHITE_BOARD'], ['LivePad', 'LIVEPAD'], ['Presentation mode', 'PRESENTATION_MODE'], ['Share audio', 'SHARE_AUDIO'],
  ['Share video', 'SHARE_VIDEO'], ['Guest join', 'ALLOW_GUEST'], ['Lobby', 'ENABLE_LOBBY'], ['Join anytime', 'JOIN_ANYTIME']];

function meetingTools(meeting) {
  return TOOL_KEYS.map(([label, key]) => [label, u.yesNo(setting(meeting, key))]);
}

// ---------- Home ----------
async function home() {
  const page = { connected: false, stats: null, user: null, next: null, error: null };
  const client = await mh.ensureConnected();
  if (client) {
    page.connected = true;
    const details = await attempt('getUserDetails', {});
    const dash = await attempt('getDashboard', {});
    // "Next meeting" card: the earliest of the first page of upcoming meetings.
    const upcoming = await attempt('upcomingMeetings', { limit: 10, page: 1 });
    const next = u.listFrom(upcoming.data, ['meetings'])
      .slice().sort((a, b) => String(u.first(a, ['start_time', 'meeting_at'], '')).localeCompare(String(u.first(b, ['start_time', 'meeting_at'], ''))))[0];
    page.next = next ? meetingRow(next) : null;
    page.error = details.error || dash.error || upcoming.error || null;
    page.user = mh.connection();
    const d = u.objFrom(dash.data, ['data']);
    page.stats = {
      upcoming: u.num(u.first(d, ['total_upcoming_meeting', 'upcoming_meetings', 'total_upcoming_meetings'], 0)),
      contacts: u.num(u.first(d, ['total_user_contacts', 'contacts'], 0)),
      recordings: u.num(u.first(d, ['total_user_recordings', 'recordings'], 0))
    };
  }
  return view('home', 'home', page);
}

// ---------- Settings ----------
async function settings(ctx) {
  if (ctx.method === 'POST') {
    const b = ctx.body || {};
    if (b.op === 'disconnect') {
      mh.disconnect();
      return back('/settings', 'Disconnected. The credentials are still in memory until you change them.');
    }
    mh.updateSettings({
      clientId: b.client_id, clientSecret: b.client_secret, username: b.username,
      password: b.password, apiKey: b.api_key, baseUrl: b.base_url
    });
    const ok = await mh.connect();
    if (ok) return back('/settings', `Connected as ${mh.connection().email}`);
    return view('settings', 'settings', { values: mh.publicSettings(), error: { message: mh.connection().error, errors: {} } });
  }
  return view('settings', 'settings', { values: mh.publicSettings(), error: null });
}

// ---------- Meetings ----------
async function meetings(ctx) {
  const q = ctx.query || {};
  const tab = MEETING_LISTS[q.tab] ? q.tab : 'upcoming';
  const pageNo = Math.max(1, u.num(q.page, 1));
  const locals = { tab, pageNo, rows: [], totalPages: 1, error: null, connected: Boolean(await mh.ensureConnected()) };
  if (locals.connected) {
    const r = await attempt(MEETING_LISTS[tab], { limit: 10, page: pageNo });
    locals.error = r.error || null;
    locals.rows = u.listFrom(r.data, ['meetings', 'archived_meetings']).map(meetingRow);
    locals.totalPages = Math.max(1, u.num(u.first(r.data || {}, ['total_pages'], u.first((r.data || {}).data || {}, ['total_pages'], 1)), 1));
  }
  return view('meetings', 'meetings', locals);
}

async function meetingAction(ctx) {
  const b = ctx.body || {};
  const ret = b.return_to && b.return_to.startsWith('/') ? b.return_to : '/meetings';
  let r;
  if (b.op === 'decline') r = await attempt('cancelMeeting', { meeting_id: b.meeting_id });
  else if (b.op === 'delete') r = await attempt('deleteMeeting', { meeting_id: b.meeting_id });
  else if (b.op === 'archive') r = await attempt('archiveMeeting', { id: u.num(b.id, 0) || b.id, meeting_id: b.meeting_id });
  else return back(ret, 'Unknown action.', 'danger');
  if (r.error) return back(ret, r.error.message, 'danger');
  const done = { decline: 'Meeting declined.', delete: 'Meeting deleted.', archive: 'Meeting archived.' }[b.op];
  return back(b.op === 'delete' ? '/meetings' : ret, done);
}

async function meeting(ctx) {
  const id = String((ctx.query || {}).meeting_id || '').trim();
  const locals = { meetingId: id, meeting: null, kv: [], tools: [], occurrences: [], attendees: [], error: null,
    connected: Boolean(await mh.ensureConnected()) };
  if (locals.connected && id) {
    const r = await attempt('viewMeeting', { meeting_id: id });
    locals.error = r.error || null;
    if (r.data) {
      const m = u.objFrom(r.data, ['meeting']);
      locals.meeting = m;
      const row = meetingRow(m);
      locals.kv = [
        ['Topic', row.topic], ['Meeting ID', u.text(m.meeting_id || id)], ['Passcode', u.text(m.passcode)],
        ['Starts', row.starts], ['Time zone', u.text(m.timezone)], ['Duration', row.duration],
        ['Agenda', u.text(m.agenda || m.meeting_agenda)], ['Recurring', row.recurring || 'No'],
        ['Join link', u.text(m.joinURL || m.join_url || m.meeting_link, '')]
      ];
      locals.tools = meetingTools(m);
      locals.recurring = Boolean(row.recurring);
      locals.organizer = row.organizer;
      locals.meetingRowId = row.id;
      locals.timezone = u.text(m.timezone, 'UTC');
      locals.occurrences = u.listFrom(r.data, ['occurrences']).map(o => ({
        id: u.first(o, ['occurrence_id', 'id'], ''), at: u.text(u.first(o, ['meeting_at', 'start_time'], null))
      }));
      locals.attendees = u.listFrom(r.data, ['meeting_attendees']).map(a => ({
        name: contactName(a), email: u.text(a.email), host: u.bool(a.is_host)
      }));
    }
  }
  return view('meeting', 'meeting', locals);
}

async function occurrence(ctx) {
  const b = ctx.body || {};
  const ret = `/meetings/view?meeting_id=${encodeURIComponent(b.meeting_id || '')}`;
  let r;
  if (b.op === 'delete') {
    r = await attempt('deleteOccurrence', { meeting_id: b.meeting_id, occurrence_id: u.num(b.occurrence_id, 0) || b.occurrence_id });
  } else {
    const t = u.to12h(b.time);
    r = await attempt('updateOccurrence', {
      meeting_id: b.meeting_id, occurrence_id: u.num(b.occurrence_id, 0) || b.occurrence_id,
      meeting_date: u.toDmy(b.date), meeting_time: t.time, meeting_meridiem: t.meridiem, timezone: b.timezone || 'UTC'
    });
  }
  if (r.error) return back(ret, r.error.message, 'danger');
  return back(ret, b.op === 'delete' ? 'Occurrence deleted.' : 'Occurrence updated.');
}

// ---------- Schedule ----------
function scheduleBody(b) {
  const t = u.to12h(b.time);
  const minutes = Math.max(15, u.num(b.duration, 60));
  const options = u.arr(b.options).map(String);
  const body = {
    meeting_name: (b.meeting_name || '').trim(),
    passcode: (b.passcode || '').trim(),
    agenda: b.agenda || '',
    meeting_date: u.toDmy(b.date),
    meeting_time: t.time,
    meeting_meridiem: t.meridiem,
    duration_hr: Math.floor(minutes / 60),
    duration_min: minutes % 60,
    timezone: b.timezone || 'UTC',
    attend: u.arr(b.attend).map(Number).filter(Boolean),
    hostusers: u.arr(b.hostusers).map(Number).filter(Boolean),
    options,
    presentation_mode: u.bool(b.presentation_mode) ? 1 : 0,
    share_audio: u.bool(b.share_audio) ? 1 : 0,
    share_video: u.bool(b.share_video) ? 1 : 0,
    send_calendar_invite: u.bool(b.send_calendar_invite) ? 1 : 0,
    is_show_portal: 1
  };
  if (b.default_recording_storage) body.default_recording_storage = b.default_recording_storage;
  // The API treats the presence of is_recurring as "recurring", so it is only sent for a series.
  if (b.recurring_type && b.recurring_type !== 'none') {
    body.is_recurring = 1;
    body.recurring_type = b.recurring_type;
    body.repeat_interval = Math.max(1, u.num(b.repeat_interval, 1));
    if (b.recurring_type === 'weekly') body.weeklyWeekDays = u.arr(b.weekdays).map(Number);
    if (b.recurring_type === 'monthly') {
      body.monthlyBy = 'BYMONTHDAY';
      body.monthlyByDay = u.num(String(b.date || '').split('-')[2], 1);
    }
    if (b.end_by === 'count') {
      body.endBy = 'END_TIMES';
      body.end_times = Math.max(1, u.num(b.end_times, 1));
    } else {
      body.endBy = 'END_DATETIME';
      body.end_date_time = b.end_date || b.date;
    }
  }
  return body;
}

function scheduleDefaults(meetingObj) {
  const today = new Date(Date.now() + 3600 * 1000);
  const ymd = today.toISOString().slice(0, 10);
  const defaults = {
    meeting_name: '', passcode: String(Math.floor(100000 + Math.random() * 900000)), agenda: '', date: ymd,
    time: `${String(today.getHours()).padStart(2, '0')}:00`, duration: 60, timezone: 'UTC',
    attend: [], hostusers: [], options: ['ALLOW_GUEST', 'JOIN_ANYTIME', 'WHITE_BOARD', 'LIVEPAD'],
    presentation_mode: true, share_audio: true, share_video: true,
    send_calendar_invite: true, recurring_type: 'none', repeat_interval: 1, weekdays: [], end_by: 'date', end_date: '', end_times: 5,
    default_recording_storage: ''
  };
  if (!meetingObj) return defaults;
  const m = meetingObj;
  const on = key => { const v = setting(m, key); return v === undefined ? true : u.bool(v); };
  const [date = defaults.date, time = defaults.time] = String(m.start_time || '').split(' ');
  return {
    ...defaults,
    meeting_name: u.text(m.topic || m.meeting_name, ''),
    passcode: u.text(m.passcode, ''),
    agenda: u.text(m.agenda, ''),
    date,
    time: time.slice(0, 5),
    duration: u.minutesOf(m) || 60,
    timezone: u.text(m.timezone, 'UTC'),
    options: ['ALLOW_GUEST', 'ENABLE_LOBBY', 'JOIN_ANYTIME', 'WHITE_BOARD', 'LIVEPAD'].filter(k => u.bool(setting(m, k))),
    presentation_mode: on('PRESENTATION_MODE'),
    share_audio: on('SHARE_AUDIO'),
    share_video: on('SHARE_VIDEO'),
    ...u.recurrenceValues(m)
  };
}

async function schedule(ctx) {
  const q = ctx.query || {};
  const b = ctx.body || {};
  const editId = String(b.meeting_id || q.meeting_id || '').trim();
  const connected = Boolean(await mh.ensureConnected());
  const locals = { connected, editId, timezones: timezonesFrom(null), contacts: [], values: scheduleDefaults(null), error: null, created: null };
  if (connected) {
    const tz = await attempt('getTimezones', {});
    locals.timezones = timezonesFrom(tz.data);
    const cs = await attempt('listContacts', { limit: 100, page: 1, exclude_hosts: 0 });
    locals.contacts = u.listFrom(cs.data, ['contacts']).map(c => ({ id: c.id, name: contactName(c), email: u.text(c.email, '') }));
    if (editId && ctx.method !== 'POST') {
      const v = await attempt('viewMeeting', { meeting_id: editId });
      if (v.error) locals.error = v.error;
      else locals.values = scheduleDefaults(u.objFrom(v.data, ['meeting']));
    }
  }
  if (ctx.method === 'POST') {
    locals.values = { ...scheduleDefaults(null), ...b, options: u.arr(b.options), attend: u.arr(b.attend).map(String),
      hostusers: u.arr(b.hostusers).map(String), weekdays: u.arr(b.weekdays).map(String),
      presentation_mode: u.bool(b.presentation_mode), share_audio: u.bool(b.share_audio), share_video: u.bool(b.share_video),
      send_calendar_invite: u.bool(b.send_calendar_invite) };
    if (!connected) {
      locals.error = { message: 'Not connected. Add your credentials in Settings first.', errors: {} };
      return view('schedule', 'schedule', locals);
    }
    const body = scheduleBody(b);
    if (editId) body.meeting_id = editId;
    const r = await attempt(editId ? 'editMeeting' : 'scheduleMeeting', body);
    if (r.error) {
      locals.error = r.error;
    } else {
      const d = u.objFrom(r.data, ['meeting', 'data']);
      locals.created = {
        edited: Boolean(editId),
        name: u.text(d.topic || d.meeting_name || body.meeting_name),
        meetingId: u.text(d.meeting_id || editId),
        passcode: u.text(d.passcode || body.passcode),
        joinUrl: u.text(d.joinURL || d.join_url || d.meeting_link, '')
      };
    }
  }
  return view('schedule', 'schedule', locals);
}

// ---------- Join ----------
async function join(ctx) {
  const q = ctx.query || {};
  const b = ctx.body || {};
  const meetingId = String(b.meeting_id || q.meeting_id || '').trim();
  const connected = Boolean(await mh.ensureConnected());
  const locals = { connected, meetingId, as: b.as || q.as || 'moderator', meeting: null, attendees: [], conference: null, error: null,
    apiKey: mh.settings.apiKey };
  if (connected && meetingId) {
    const v = await attempt('viewMeeting', { meeting_id: meetingId });
    if (v.error) locals.error = v.error;
    else {
      locals.meeting = meetingRow(u.objFrom(v.data, ['meeting']));
      locals.attendees = u.listFrom(v.data, ['meeting_attendees']).map(a => ({ id: u.first(a, ['contact_id', 'id'], ''), name: contactName(a) }));
    }
  }
  if (ctx.method === 'POST' && meetingId) {
    if (!mh.settings.apiKey) {
      locals.error = { message: 'Add MEETHOUR_API_KEY (Settings > API key) to load the conference script.', errors: {} };
      return view('join', 'join', locals);
    }
    const conference = { roomName: meetingId, pcode: (locals.meeting && locals.meeting.pcode) || b.pcode || '', jwt: '', name: b.name || '' };
    if (locals.as === 'moderator' || locals.as === 'participant') {
      if (!connected) {
        locals.error = { message: 'Joining with a token needs a connection. Join as a guest, or connect in Settings.', errors: {} };
        return view('join', 'join', locals);
      }
      const body = { meeting_id: meetingId };
      if (locals.as === 'participant' && b.contact_id) body.contact_id = u.num(b.contact_id, 0) || b.contact_id;
      const r = await attempt('generateJwt', body);
      if (r.error) {
        locals.error = r.error;
        return view('join', 'join', locals);
      }
      conference.jwt = u.first(r.data, ['jwt'], u.first(r.data.data || {}, ['jwt'], ''));
    }
    locals.conference = conference;
  }
  return view('join', 'join', locals);
}

// ---------- Contacts ----------
async function contacts(ctx) {
  const q = ctx.query || {};
  const tab = q.tab === 'groups' ? 'groups' : 'contacts';
  const pageNo = Math.max(1, u.num(q.page, 1));
  const connected = Boolean(await mh.ensureConnected());
  const locals = { connected, tab, pageNo, totalPages: 1, search: q.q || '', contacts: [], groups: [], group: null, members: [],
    editing: null, error: null };
  if (connected) {
    if (locals.search) {
      const r = await attempt('searchContacts', { search_string: locals.search });
      locals.error = r.error || null;
      locals.contacts = u.listFrom(r.data, ['usercontacts', 'contacts', 'data']);
    } else {
      const r = await attempt('listContacts', { limit: 20, page: pageNo, exclude_hosts: 0 });
      locals.error = r.error || null;
      locals.contacts = u.listFrom(r.data, ['contacts']);
      locals.totalPages = Math.max(1, u.num(u.first(r.data || {}, ['total_pages'], 1), 1));
    }
    locals.contacts = locals.contacts.map(c => ({
      id: c.id, firstname: u.first(c, ['firstname', 'first_name'], ''), lastname: u.first(c, ['lastname', 'last_name'], ''),
      email: u.text(c.email, ''), phone: u.text(c.phone, ''), name: contactName(c)
    }));
    const g = await attempt('listGroups', {});
    locals.error = locals.error || g.error || null;
    locals.groups = u.listFrom(g.data, ['groups', 'contact_groups']).map(x => ({
      id: x.id, name: u.text(x.name), description: u.text(x.description, ''), count: u.first(x, ['contacts_count', 'total_contacts'], '')
    }));
    if (q.group_id) {
      locals.group = locals.groups.find(x => String(x.id) === String(q.group_id)) || { id: q.group_id, name: `Group ${q.group_id}` };
      const m = await attempt('listGroupContacts', { group_id: u.num(q.group_id, 0) || q.group_id, limit: 100, page: 1 });
      locals.error = locals.error || m.error || null;
      locals.members = u.listFrom(m.data, ['contacts', 'group_contacts']).map(c => ({ id: c.id || c.contact_id, name: contactName(c), email: u.text(c.email, '') }));
    }
    if (q.edit) locals.editing = locals.contacts.find(c => String(c.id) === String(q.edit)) || null;
  }
  return view('contacts', 'contacts', locals);
}

async function contactsAction(ctx) {
  const b = ctx.body || {};
  const ret = b.return_to && b.return_to.startsWith('/') ? b.return_to : '/contacts';
  const ids = u.arr(b.contact_ids).map(Number).filter(Boolean);
  const groupId = u.num(b.group_id, 0) || b.group_id;
  const calls = {
    add: ['addContact', { firstname: b.firstname, lastname: b.lastname, email: b.email, phone: b.phone, is_show_portal: 1 }, 'Contact added.'],
    edit: ['editContact', { contact_id: u.num(b.contact_id, 0), firstname: b.firstname, lastname: b.lastname, email: b.email, phone: b.phone }, 'Contact saved.'],
    delete: ['deleteContact', { contact_id: u.num(b.contact_id, 0) }, 'Contact deleted.'],
    addGroup: ['addGroup', { name: b.name, description: b.description }, 'Group added.'],
    editGroup: ['editGroup', { group_id: groupId, name: b.name, description: b.description }, 'Group saved.'],
    deleteGroup: ['deleteGroup', { group_id: groupId }, 'Group deleted.'],
    addToGroup: ['addContactsToGroup', { group_id: groupId, contact_id: ids }, `${ids.length} contact(s) added to the group.`],
    removeFromGroup: ['removeContactsFromGroup', { group_id: groupId, contact_id: ids }, `${ids.length} contact(s) removed from the group.`],
    import: ['importGroupContacts', { group_id: groupId, contacts: parseCsv(b.csv) }, 'Contacts imported.']
  };
  const c = calls[b.op];
  if (!c) return back(ret, 'Unknown action.', 'danger');
  if ((b.op === 'addToGroup' || b.op === 'removeFromGroup') && !ids.length) return back(ret, 'Select at least one contact.', 'danger');
  const r = await attempt(c[0], c[1]);
  if (r.error) return back(ret, r.error.message, 'danger');
  return back(ret, c[2]);
}

// CSV with a header row: firstname,lastname,email,phone
function parseCsv(csv) {
  const lines = String(csv || '').split(/\r?\n/).map(l => l.trim()).filter(Boolean);
  if (!lines.length) return [];
  const head = lines[0].split(',').map(h => h.trim().toLowerCase());
  const hasHeader = head.includes('email');
  const cols = (hasHeader ? head : ['first_name', 'last_name', 'email']).map(h => ({ firstname: 'first_name', lastname: 'last_name' })[h] || h);
  return (hasHeader ? lines.slice(1) : lines).map(line => {
    const cells = line.split(',').map(s => s.trim());
    const row = {};
    cols.forEach((k, i) => { row[k] = cells[i] || ''; });
    return row;
  });
}

// ---------- Hosts ----------
async function hosts(ctx) {
  const q = ctx.query || {};
  const connected = Boolean(await mh.ensureConnected());
  const locals = { connected, hosts: [], contacts: [], permissions: HOST_PERMISSIONS, selected: null, granted: {}, subscriptionId: '', error: null };
  if (connected) {
    const h = await attempt('listHosts', {});
    locals.error = h.error || null;
    locals.hosts = u.listFrom(h.data, ['hosts']).map(x => ({
      id: u.first(x, ['host_id', 'id'], ''), contactId: u.first(x, ['usercontact_id', 'contact_id'], ''),
      name: contactName(x), email: u.text(x.email, '')
    }));
    const cs = await attempt('listContacts', { limit: 100, page: 1, exclude_hosts: 1 });
    locals.contacts = u.listFrom(cs.data, ['contacts']).map(c => ({ id: c.id, name: contactName(c), email: u.text(c.email, '') }));
    const sub = await attempt('mySubscription', {});
    const s = u.objFrom(sub.data, ['subscription', 'data']);
    locals.subscriptionId = u.first(s, ['subscription_id', 'id'], '');
    await attempt('listHostPermissions', {});
    if (q.host_id) {
      locals.selected = locals.hosts.find(x => String(x.id) === String(q.host_id)) || { id: q.host_id, name: `Host ${q.host_id}` };
      const p = await attempt('getHostPermissions', { host_id: u.num(q.host_id, 0) || q.host_id });
      locals.error = locals.error || p.error || null;
      const perms = u.objFrom(p.data, ['permissions', 'host_permissions', 'data']);
      HOST_PERMISSIONS.forEach(([k]) => { locals.granted[k] = u.bool(perms[k]); });
    }
  }
  return view('hosts', 'hosts', locals);
}

async function hostsAction(ctx) {
  const b = ctx.body || {};
  let r;
  let msg;
  let ret = '/hosts';
  if (b.op === 'add') {
    r = await attempt('addHost', { subscription_id: u.num(b.subscription_id, 0) || b.subscription_id, usercontact_id: u.num(b.usercontact_id, 0) });
    msg = 'Host added.';
  } else if (b.op === 'edit') {
    r = await attempt('editHost', { host_id: u.num(b.host_id, 0), usercontact_id: u.num(b.usercontact_id, 0) });
    msg = 'Host saved.';
  } else if (b.op === 'delete') {
    r = await attempt('deleteHost', { host_id: u.num(b.host_id, 0) });
    msg = 'Host removed.';
  } else if (b.op === 'permissions') {
    const body = { host_id: u.num(b.host_id, 0) };
    HOST_PERMISSIONS.forEach(([k]) => { body[k] = u.bool(b[k]) ? 1 : 0; });
    r = await attempt('saveHostPermissions', body);
    msg = 'Permissions saved.';
    ret = `/hosts?host_id=${encodeURIComponent(b.host_id)}`;
  } else {
    return back(ret, 'Unknown action.', 'danger');
  }
  if (r.error) return back(ret, r.error.message, 'danger');
  return back(ret, msg);
}

// ---------- Recordings ----------
async function recordings(ctx) {
  const q = ctx.query || {};
  const pageNo = Math.max(1, u.num(q.page, 1));
  const connected = Boolean(await mh.ensureConnected());
  const locals = { connected, pageNo, rows: [], playing: null, error: null };
  if (connected) {
    const r = await attempt('listRecordings', { limit: 20, page: pageNo, filter_by: 'Local' });
    locals.error = r.error || null;
    const keys = ['meethour_recordings', 'dropbox_recordings', 'onedrive_recordings', 'custom_recordings', 'recordings'];
    const seen = new Set();
    keys.forEach(k => u.listFrom(r.data, [k]).forEach(x => {
      const id = u.first(x, ['recording_id', 'id'], '');
      if (seen.has(id)) return;
      seen.add(id);
      locals.rows.push({
        id, name: u.text(u.first(x, ['recording_name', 'topic', 'meeting_name'], null)), meetingId: u.text(x.meeting_id, ''),
        date: u.text(u.first(x, ['recording_date', 'created_at'], null)), size: u.text(u.first(x, ['recording_size', 'size'], null)),
        duration: u.text(u.first(x, ['duration', 'recording_duration'], null)), storage: u.text(x.recording_type || x.storage, k.replace('_recordings', '')),
        url: u.first(x, ['recording_path', 'video_share_url', 'download_url'], '')
      });
    }));
    if (q.recording_id) {
      const g = await attempt('getRecording', { recording_id: u.num(q.recording_id, 0) || q.recording_id });
      locals.error = locals.error || g.error || null;
      const rec = u.objFrom(g.data, ['recording', 'data']);
      locals.playing = { id: q.recording_id, name: u.text(rec.recording_name, `Recording ${q.recording_id}`),
        url: u.first(rec, ['recording_path', 'video_share_url', 'download_url', 'url'], ''), download: u.first(rec, ['download_url', 'recording_path'], '') };
    }
  }
  return view('recordings', 'recordings', locals);
}

async function recordingsAction(ctx) {
  const b = ctx.body || {};
  if (b.op === 'storage') {
    const r = await attempt('saveDefaultStorage', { default_recording_storage: b.default_recording_storage });
    return r.error ? back('/recordings', r.error.message, 'danger') : back('/recordings', `New recordings go to ${b.default_recording_storage}.`);
  }
  if (b.op === 'delete') {
    const r = await attempt('deleteRecording', { recording_id: u.num(b.recording_id, 0) || b.recording_id });
    return r.error ? back('/recordings', r.error.message, 'danger') : back('/recordings', 'Recording deleted.');
  }
  return back('/recordings', 'Unknown action.', 'danger');
}

// ---------- Transcriptions ----------
async function transcriptions(ctx) {
  const q = ctx.query || {};
  const connected = Boolean(await mh.ensureConnected());
  const locals = { connected, quota: null, rows: [], transcript: null, error: null };
  if (connected) {
    const qr = await attempt('getTranscriptionQuota', {});
    const qd = u.objFrom(qr.data, ['quota', 'data']);
    locals.quota = {
      used: u.text(u.first(qd, ['used_min', 'used_minutes', 'used'], null), '0'),
      total: u.text(u.first(qd, ['max_transcription_min', 'total_minutes', 'total'], null)),
      remaining: u.text(u.first(qd, ['remaining_min', 'remaining_minutes', 'remaining'], null))
    };
    const l = await attempt('listTranscriptions', { limit: 20, page: 1 });
    locals.error = qr.error || l.error || null;
    locals.rows = u.listFrom(l.data, ['transcriptions']).map(t => ({
      id: u.first(t, ['transcription_id', 'id'], ''), meeting: u.text(u.first(t, ['topic', 'meeting_name', 'meeting_id'], null)),
      date: u.text(u.first(t, ['created_at', 'date'], null)), language: u.text(t.language, '')
    }));
    if (q.transcription_id) {
      const v = await attempt('viewTranscription', { transcription_id: u.num(q.transcription_id, 0) || q.transcription_id });
      locals.error = locals.error || v.error || null;
      const t = u.objFrom(v.data, ['transcription', 'data']);
      const lines = u.listFrom(t, ['transcript', 'segments', 'lines']);
      locals.transcript = {
        id: q.transcription_id,
        lines: lines.length
          ? lines.map(x => ({ who: u.text(u.first(x, ['speaker', 'name', 'participant'], null), ''), at: u.text(u.first(x, ['time', 'start', 'timestamp'], null), ''), text: u.text(u.first(x, ['text', 'content'], null), '') }))
          : [{ who: '', at: '', text: u.text(u.first(t, ['transcript', 'text', 'content'], null), 'No transcript text.') }]
      };
    }
  }
  return view('transcriptions', 'transcriptions', locals);
}

// ---------- Analytics ----------
async function analytics(ctx) {
  const q = ctx.query || {};
  const today = new Date();
  const from = q.from || new Date(today.getTime() - 30 * 86400000).toISOString().slice(0, 10);
  const to = q.to || today.toISOString().slice(0, 10);
  const connected = Boolean(await mh.ensureConnected());
  const locals = { connected, from, to, stats: null, rows: [], feedback: [], detail: null, error: null, planNotes: [] };
  if (connected) {
    const us = await attempt('usageAnalytics', { from_date: from, to_date: to });
    const d = u.objFrom(us.data, ['usage', 'data']);
    locals.stats = {
      meetings: u.num(u.first(d, ['total_meetings', 'meetings', 'meetings_count'], 0)),
      minutes: u.num(u.first(d, ['total_minutes', 'minutes', 'meeting_minutes'], 0)),
      participants: u.num(u.first(d, ['total_participants', 'participants', 'participants_count'], 0))
    };
    const la = await attempt('listAnalytics', { limit: 20, page: 1 });
    locals.rows = u.listFrom(la.data, ['meeting_analytics', 'analytics', 'meetings']).map(x => ({
      meetingId: u.text(x.meeting_id, ''), topic: u.text(u.first(x, ['topic', 'meeting_name'], null)),
      date: u.text(u.first(x, ['meeting_date', 'start_time', 'date'], null)), participants: u.text(u.first(x, ['participants', 'participants_count', 'total_participants'], null)),
      minutes: u.text(u.first(x, ['duration', 'minutes'], null))
    }));
    const fb = await attempt('meetingFeedback', { from_date: from, to_date: to, limit: 20, page: 1 });
    locals.feedback = u.listFrom(fb.data, ['feedback', 'ratings']).map(x => ({
      meeting: u.text(u.first(x, ['topic', 'meeting_id'], null)), rating: u.text(x.rating), comment: u.text(u.first(x, ['comment', 'comments'], null), ''),
      who: u.text(u.first(x, ['name', 'participant', 'email'], null), '')
    }));
    // Usage analytics and feedback need a higher plan: show the API's message as a notice, not an error.
    locals.planNotes = [us.error, fb.error].filter(isPlanMessage).map(e => e.message);
    locals.error = [us.error, la.error, fb.error].find(e => e && !isPlanMessage(e)) || null;
    if (q.meeting_id) {
      const ma = await attempt('meetingAnalytics', { meeting_id: q.meeting_id });
      const m13 = await attempt('meetingAnalyticsV13', { meeting_id: q.meeting_id });
      locals.detail = { meetingId: q.meeting_id, v12: ma.data || ma.error, v13: m13.data || m13.error };
    }
  }
  return view('analytics', 'analytics', locals);
}

// ---------- Webinars ----------
function isPlanMessage(err) {
  return err && /plan|upgrade|webinar.*(not|isn)|not (available|allowed|enabled)|subscription/i.test(err.message || '');
}

const WEBINAR_TABS = [['overview', 'Overview'], ['registration', 'Registration'], ['registrants', 'Registrants'], ['payments', 'Payments'], ['people', 'People']];

function webinarPath(id, tab) {
  return `/webinars?webinar=${encodeURIComponent(id)}${tab && tab !== 'overview' ? `&tab=${tab}` : ''}`;
}

async function webinars(ctx) {
  const q = ctx.query || {};
  const connected = Boolean(await mh.ensureConnected());
  const id = String(q.webinar || q.room || '').trim();
  const tab = WEBINAR_TABS.some(([k]) => k === q.tab) ? q.tab : 'overview';
  const locals = { connected, rows: [], id, tab, tabs: WEBINAR_TABS, webinar: null, links: [], registration: null, registrants: [], registrant: null,
    groups: [], payments: [], participants: [], peopleNotice: '', planMessage: null, error: null,
    timezones: timezonesFrom(null), roles: w.ROLES, w };
  if (!connected) return view('webinars', 'webinars', locals);
  const l = await attempt('listWebinars', {});
  if (l.error && isPlanMessage(l.error)) locals.planMessage = l.error.message;
  else locals.error = l.error || null;
  locals.rows = u.listFrom(l.data, ['schedules', 'webinars', 'meetings', 'items']).map(x => ({
    id: u.text(u.first(x, ['meeting_id', 'room'], null), ''), title: u.text(u.first(x, ['title', 'topic'], null)),
    startAt: u.text(u.first(x, ['startAt', 'start_time', 'start_at'], null)), timezone: u.text(x.timezone, '')
  }));
  if (!id) return view('webinars', 'webinars', locals);

  const v = await attempt('viewWebinar', { room: id });
  const d = u.objFrom(v.data, ['webinar', 'data']);
  locals.webinar = { title: u.text(u.first(d, ['title', 'topic'], null), `Webinar ${id}`), startAt: u.text(u.first(d, ['startAt', 'start_time'], null)),
    endAt: u.text(u.first(d, ['endAt', 'end_time'], null)), timezone: u.text(d.timezone) };
  locals.error = locals.error || v.error || null;

  if (tab === 'overview') {
    for (const role of w.ROLES) {
      const t = await attempt('webinarToken', { room: id, role, name: role === 'visitor' ? 'Audience' : `Example ${role}` });
      const td = t.data || {};
      locals.links.push({ role, url: u.first(td, ['url', 'join_url', 'link'], u.first(td.data || {}, ['url', 'join_url', 'link'], '')), error: t.error ? t.error.message : '' });
    }
  } else if (tab === 'registration') {
    const r = await attempt('viewRegistration', { room: id });
    locals.error = locals.error || r.error || null;
    locals.registration = w.registrationValues(r.data || {});
  } else if (tab === 'registrants') {
    const r = await attempt('listRegistrants', { room: id, limit: 100, offset: 0 });
    locals.error = locals.error || r.error || null;
    locals.registrants = w.registrantRows(r.data);
    const g = await attempt('listGroups', {});
    locals.groups = u.listFrom(g.data, ['groups', 'contact_groups']).map(x => ({ id: x.id, name: u.text(x.name) }));
    if (q.registrant) {
      const one = await attempt('viewRegistrant', { room: id, registrant_id: u.num(q.registrant, 0) || q.registrant });
      const x = u.objFrom(one.data, ['registrant']);
      if (one.data) locals.registrant = { name: [x.first_name, x.last_name].filter(Boolean).join(' ') || u.text(x.name), email: u.text(x.email, ''), joinUrl: u.text(x.join_url, '') };
      locals.error = locals.error || one.error || null;
    }
  } else if (tab === 'payments') {
    const r = await attempt('listWebinarPayments', { room: id });
    locals.error = locals.error || r.error || null;
    locals.payments = w.paymentRows(r.data);
  } else if (tab === 'people') {
    const r = await attempt('listParticipants', { room: id });
    if (w.isNotDeployed(r.error)) locals.peopleNotice = w.PEOPLE_NOT_DEPLOYED;
    else locals.error = locals.error || r.error || null;
    locals.participants = w.participantRows(r.data);
  }
  return view('webinars', 'webinars', locals);
}

function scheduleWebinarBody(b) {
  const people = [];
  const names = u.arr(b.person_name);
  const emails = u.arr(b.person_email);
  const roles = u.arr(b.person_role);
  names.forEach((n, i) => { if (n || emails[i]) people.push({ name: n, email: emails[i] || '', role: roles[i] || 'participant' }); });
  const body = { title: b.title, topic: b.title, startAt: b.start_at, endAt: b.end_at, timezone: b.timezone || 'UTC', setup: { visitors: u.bool(b.visitors) }, people,
    ...w.scheduleRegistration(b) };
  if (b.video_url) {
    body.videoSource = 'url';
    body.videoUrl = b.video_url;
  }
  return body;
}

async function webinarsAction(ctx) {
  const b = ctx.body || {};
  const id = String(b.webinar || b.room || '').trim();
  const tab = b.tab || 'overview';
  const ret = webinarPath(id, tab);
  const room = { room: id };
  const one = v => u.num(v, 0) || v;
  switch (b.op) {
    case 'schedule': {
      const r = await attempt('scheduleWebinar', scheduleWebinarBody(b));
      if (r.error) return back('/webinars', r.error.message, 'danger');
      const created = u.first(r.data, ['room', 'meeting_id'], u.first((r.data && r.data.data) || {}, ['room', 'meeting_id'], ''));
      return back(created ? webinarPath(created) : '/webinars', 'Webinar scheduled.');
    }
    case 'delete':
      return after('/webinars', await attempt('deleteWebinar', room), 'Webinar deleted.');
    case 'registration': {
      // A chosen banner goes to the SDK as { data, filename, contentType }, which makes it send multipart/form-data.
      const f = ctx.files && ctx.files.banner;
      const banner = f && f.buffer && f.buffer.length ? { data: f.buffer, filename: f.name || 'banner', contentType: f.type || 'application/octet-stream' } : null;
      for (const body of w.registrationRequests({ ...room, ...w.registrationBody(b) }, banner)) {
        const r = await attempt('updateRegistration', body);
        if (r.error) return after(ret, r);
      }
      return back(ret, 'Registration saved.');
    }
    case 'registrant':
      return after(ret, await attempt('createRegistrant', { ...room, first_name: b.first_name, last_name: b.last_name, email: b.email }), 'Registrant added.');
    case 'resend':
      return after(ret, await attempt('resendRegistrantEmail', { ...room, registrant_id: one(b.registrant_id) }), 'Registration e-mail sent again.');
    case 'deleteRegistrant':
      return after(ret, await attempt('deleteRegistrants', { ...room, registrant_id: one(b.registrant_id) }), 'Registrant deleted.');
    case 'bulkDelete': {
      const ids = u.arr(b.registrant_ids).map(one).filter(Boolean);
      if (!ids.length) return back(ret, 'Select at least one registrant.', 'danger');
      return after(ret, await attempt('deleteRegistrants', { ...room, registrant_ids: ids }), `${ids.length} registrant(s) deleted.`);
    }
    case 'import': {
      const body = { ...room };
      const rows = w.parseRegistrantsCsv(b.csv);
      if (rows.length) body.registrants = rows;
      if (b.contact_group_id) body.contact_group_id = one(b.contact_group_id);
      if (!rows.length && !b.contact_group_id) return back(ret, 'Paste rows with an email column, or choose a contact group.', 'danger');
      const r = await attempt('importRegistrants', body);
      if (r.error) return after(ret, r);
      const s = w.importSummary(r.data);
      return back(ret, `Import: ${s.added} added, ${s.already} already registered, ${s.skipped} skipped${s.errors.length ? `. Errors: ${s.errors.join('; ')}` : '.'}`);
    }
    case 'export': {
      const r = await attempt('exportRegistrants', room);
      if (r.error) return after(ret, r);
      // The SDK returns the CSV as a string; it is sent to the browser as a text/csv download.
      return { download: { filename: w.exportFilename(id), type: 'text/csv; charset=utf-8', body: String(r.data || '') } };
    }
    case 'addParticipant':
      return peopleResult(ret, await attempt('addParticipant', { ...room, ...w.participantBody(b) }), 'Person added.');
    case 'updateParticipant':
      return peopleResult(ret, await attempt('updateParticipant', { ...room, participant_id: one(b.participant_id), role: b.role,
        initial_destination: b.initial_destination === 'backstage' ? 'backstage' : 'main', notify: u.bool(b.notify) ? 1 : 0 }), 'Person updated.');
    case 'removeParticipant':
      return peopleResult(ret, await attempt('removeParticipant', { ...room, participant_id: one(b.participant_id), notify: 1 }), 'Person removed.');
    default:
      return back('/webinars', 'Unknown action.', 'danger');
  }
}

function peopleResult(ret, r, done) {
  if (w.isNotDeployed(r.error)) return back(ret, w.PEOPLE_NOT_DEPLOYED, 'info');
  return after(ret, r, done);
}

// ---------- Subscription ----------
async function subscription() {
  const connected = Boolean(await mh.ensureConnected());
  const locals = { connected, plan: null, features: [], subscriptions: [], refund: null, error: null };
  if (connected) {
    const s = await attempt('mySubscription', {});
    const d = u.objFrom(s.data, ['subscription', 'data']);
    locals.plan = {
      name: u.text(u.first(d, ['plan_name', 'name', 'plan'], null)), status: u.text(u.first(d, ['status', 'subscription_status'], null)),
      licences: u.text(u.first(d, ['quantity', 'licence_quantity', 'licenses', 'total_licenses'], null)),
      renews: u.text(u.first(d, ['next_billing_date', 'renews_at', 'end_date', 'expiry_date'], null)),
      price: u.text(u.first(d, ['price', 'amount'], null)), id: u.first(d, ['subscription_id', 'id'], '')
    };
    const f = await attempt('getCurrentSubscriptionFeatures', {});
    const fd = (f.data && (f.data.features || (f.data.data && f.data.data.features) || f.data.data)) || {};
    locals.features = Array.isArray(fd)
      ? fd.map(x => [u.text(x.name || x.feature || x), u.text(x.value !== undefined ? x.value : 'Included')])
      : Object.entries(fd).filter(([, v]) => typeof v !== 'object').map(([k, v]) => [k.replace(/_/g, ' '), u.text(v)]);
    const l = await attempt('listUserSubscriptions', {});
    locals.subscriptions = u.listFrom(l.data, ['subscriptions', 'user_subscriptions']).map(x => ({
      id: u.first(x, ['subscription_id', 'id'], ''), name: u.text(u.first(x, ['plan_name', 'name'], null)), status: u.text(x.status, '')
    }));
    const rp = await attempt('refundPreview', {});
    locals.refund = rp.data ? rp.data : null;
    locals.error = s.error || f.error || l.error || null;
  }
  return view('subscription', 'subscription', locals);
}

async function subscriptionAction(ctx) {
  const b = ctx.body || {};
  const ops = {
    quantity: ['updateLicenceQuantity', { qty: u.num(b.qty, 1) }, 'Licence quantity updated.'],
    pause: ['pauseSubscription', { months: u.num(b.months, 1) }, 'Subscription paused.'],
    resume: ['resumeSubscription', {}, 'Subscription resumed.'],
    cancel: ['cancelSubscription', { cancel_type: b.cancel_type || 'end_of_term' }, 'Subscription cancelled.'],
    cancelChange: ['cancelScheduledChange', {}, 'Scheduled change cancelled.'],
    switch: ['switchSubscription', { subscription_id: u.num(b.subscription_id, 0) || b.subscription_id }, 'Switched subscription.']
  };
  const op = ops[b.op];
  if (!op) return back('/subscription', 'Unknown action.', 'danger');
  const r = await attempt(op[0], op[1]);
  return r.error ? back('/subscription', r.error.message, 'danger') : back('/subscription', op[2]);
}

// ---------- Notifications ----------
async function notifications() {
  const connected = Boolean(await mh.ensureConnected());
  const locals = { connected, rows: [], unread: 0, error: null };
  if (connected) {
    const r = await attempt('notificationCentre', { limit: 50, page: 1 });
    locals.error = r.error || null;
    locals.rows = u.listFrom(r.data, ['notifications']).map(n => ({
      id: n.id, title: u.text(u.first(n, ['title', 'subject', 'type'], null)), body: u.text(u.first(n, ['message', 'body', 'description'], null), ''),
      at: u.text(u.first(n, ['created_at', 'date'], null)), unread: !u.bool(u.first(n, ['is_read', 'read'], 0))
    }));
    locals.unread = locals.rows.filter(n => n.unread).length;
  }
  return view('notifications', 'notifications', locals);
}

async function notificationsAction(ctx) {
  const b = ctx.body || {};
  if (b.op === 'read') {
    const ids = u.arr(b.ids).map(Number).filter(Boolean);
    const r = await attempt('markNotificationsRead', { ids, all: ids.length ? 0 : 1 });
    return r.error ? back('/notifications', r.error.message, 'danger') : back('/notifications', 'Marked as read.');
  }
  if (b.op === 'settings') {
    const r = await attempt('saveNotificationSettings', {
      email_notification: u.bool(b.email_notification) ? 1 : 0, sms_notification: u.bool(b.sms_notification) ? 1 : 0,
      push_notification: u.bool(b.push_notification) ? 1 : 0, participant_notify_email: u.bool(b.participant_notify_email) ? 1 : 0
    });
    return r.error ? back('/notifications', r.error.message, 'danger') : back('/notifications', 'Notification settings saved.');
  }
  return back('/notifications', 'Unknown action.', 'danger');
}

// ---------- Webhooks ----------
async function webhooksPage(ctx) {
  return view('webhooks', 'webhooks', {
    receiverUrl: `${ctx.origin || ''}/webhooks/meethour`,
    hasSecret: Boolean(process.env.MEETHOUR_WEBHOOK_SECRET),
    events: webhooks.list()
  });
}

// ---------- API Explorer ----------
function endpointGroups() {
  const groups = {};
  for (const [module, names] of Object.entries(mh.MODULE_METHODS)) {
    groups[module] = names.map(n => ({ name: n, ...mh.ENDPOINTS[n] }));
  }
  return groups;
}

async function explorer(ctx) {
  const b = ctx.body || {};
  const q = ctx.query || {};
  const name = b.name || q.name || 'upcomingMeetings';
  const locals = { groups: endpointGroups(), name, bodyText: b.body || '', result: null, error: null,
    connected: Boolean(await mh.ensureConnected()) };
  if (!locals.bodyText) {
    const def = mh.ENDPOINTS[name];
    const sample = {};
    (def ? def.required : []).forEach(k => { sample[k] = ''; });
    locals.bodyText = JSON.stringify(sample, null, 2);
  }
  if (ctx.method === 'POST') {
    if (!mh.ENDPOINTS[name]) {
      locals.error = { message: `Unknown endpoint ${name}.`, errors: {} };
      return view('explorer', 'explorer', locals);
    }
    let body;
    try {
      body = locals.bodyText.trim() ? JSON.parse(locals.bodyText) : {};
    } catch (e) {
      locals.error = { message: `The body is not valid JSON: ${e.message}`, errors: {} };
      return view('explorer', 'explorer', locals);
    }
    const def = mh.ENDPOINTS[name];
    let client = await mh.ensureConnected();
    if (!client && def.auth) {
      locals.error = { message: `${name} needs a connection. Connect in Settings first.`, errors: {} };
      return view('explorer', 'explorer', locals);
    }
    if (!client) client = mh.newClient();
    try {
      locals.result = { ok: true, data: mh.redact(await client.call(name, body)) };
    } catch (err) {
      locals.error = mh.describe(err);
      locals.result = { ok: false, status: err.status, data: mh.redact(err.body || null) };
    }
  }
  return view('explorer', 'explorer', locals);
}

module.exports = {
  PAGES,
  METHODS,
  handlers: {
    home, settings, meetings, meetingAction, meeting, occurrence, schedule, join, contacts, contactsAction,
    hosts, hostsAction, recordings, recordingsAction, transcriptions, analytics, webinars, webinarsAction,
    subscription, subscriptionAction, notifications, notificationsAction, webhooks: webhooksPage, explorer
  },
  // Route table used by both adapters: [method, path, handler].
  ROUTES: [
    ['GET', '/', 'home'],
    ['GET', '/settings', 'settings'], ['POST', '/settings', 'settings'],
    ['GET', '/meetings', 'meetings'], ['POST', '/meetings/action', 'meetingAction'],
    ['GET', '/meetings/view', 'meeting'], ['POST', '/meetings/occurrence', 'occurrence'],
    ['GET', '/schedule', 'schedule'], ['POST', '/schedule', 'schedule'],
    ['GET', '/join', 'join'], ['POST', '/join', 'join'],
    ['GET', '/contacts', 'contacts'], ['POST', '/contacts', 'contactsAction'],
    ['GET', '/hosts', 'hosts'], ['POST', '/hosts', 'hostsAction'],
    ['GET', '/recordings', 'recordings'], ['POST', '/recordings', 'recordingsAction'],
    ['GET', '/transcriptions', 'transcriptions'],
    ['GET', '/analytics', 'analytics'],
    ['GET', '/webinars', 'webinars'], ['POST', '/webinars', 'webinarsAction'],
    ['GET', '/subscription', 'subscription'], ['POST', '/subscription', 'subscriptionAction'],
    ['GET', '/notifications', 'notifications'], ['POST', '/notifications', 'notificationsAction'],
    ['GET', '/webhooks', 'webhooks'],
    ['GET', '/explorer', 'explorer'], ['POST', '/explorer', 'explorer']
  ]
};
