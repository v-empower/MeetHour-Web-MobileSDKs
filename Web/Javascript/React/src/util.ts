// Helpers for reading Meet Hour responses, whose lists sit under different keys per endpoint.
/* eslint-disable @typescript-eslint/no-explicit-any */

export function listFrom(json: any, keys: string[]): any[] {
  if (!json || typeof json !== 'object') return [];
  for (const k of keys) {
    if (Array.isArray(json[k])) return json[k];
    if (json.data && typeof json.data === 'object' && Array.isArray(json.data[k])) return json.data[k];
    if (json[k] && typeof json[k] === 'object' && Array.isArray(json[k].data)) return json[k].data;
  }
  return Array.isArray(json.data) ? json.data : [];
}

export function objFrom(json: any, keys: string[]): any {
  if (!json || typeof json !== 'object') return {};
  for (const k of keys) {
    if (json[k] && typeof json[k] === 'object' && !Array.isArray(json[k])) return json[k];
    if (json.data && json.data[k] && typeof json.data[k] === 'object') return json.data[k];
  }
  if (json.data && typeof json.data === 'object' && !Array.isArray(json.data)) return json.data;
  return json;
}

export function first(obj: any, keys: string[], fallback?: any): any {
  for (const k of keys) if (obj && obj[k] !== undefined && obj[k] !== null && obj[k] !== '') return obj[k];
  return fallback;
}

export function text(v: any, fallback = '—'): string {
  if (v === undefined || v === null) return fallback;
  if (typeof v === 'object') return JSON.stringify(v);
  const s = String(v).trim();
  return s === '' || s === 'null' ? fallback : s;
}

export const num = (v: any, fallback = 0) => (v !== '' && v !== null && Number.isFinite(Number(v)) ? Number(v) : fallback);
export const bool = (v: any) => v === true || v === 1 || v === '1' || v === 'on' || v === 'true';
export const yesNo = (v: any) => (v === undefined || v === null || v === '' ? '—' : bool(v) ? 'On' : 'Off');
export const arr = (v: any): any[] => (v === undefined || v === null || v === '' ? [] : Array.isArray(v) ? v : [v]);

export function to12h(hhmm: string) {
  const [hRaw, m = '00'] = String(hhmm || '00:00').split(':');
  let h = Number(hRaw) || 0;
  const meridiem = h >= 12 ? 'PM' : 'AM';
  h = h % 12 || 12;
  return { time: `${String(h).padStart(2, '0')}:${m}`, meridiem };
}

export const toDmy = (ymd: string) => {
  const p = String(ymd || '').split('-');
  return p.length === 3 ? `${p[2]}-${p[1]}-${p[0]}` : ymd;
};

export function browserTz() {
  try { return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'; } catch { return 'UTC'; }
}

export function timezones(resp: any): string[] {
  const out = listFrom(resp, ['timezones', 'timezone', 'data'])
    .map(t => (typeof t === 'string' ? t : first(t, ['value', 'name', 'timezone', 'tz'], '')))
    .filter(Boolean);
  if (out.length) return out;
  try { return (Intl as any).supportedValuesOf('timeZone'); } catch { return ['UTC']; }
}

export const contactName = (c: any) =>
  [first(c, ['firstname', 'first_name'], ''), first(c, ['lastname', 'last_name'], '')].join(' ').trim() || text(c?.email);

// Minutes of a meeting: duration_hr/duration_min, or "H:M" in `duration` (what the list and view endpoints return).
export function minutesOf(m: any): number {
  const hm = /^(\d+):(\d+)$/.exec(String(first(m, ['duration'], '')));
  if (hm) return Number(hm[1]) * 60 + Number(hm[2]);
  return num(first(m, ['duration_hr'], 0)) * 60 + num(first(m, ['duration_min'], 0));
}

// Lists return recurrence_type as 1/2/3, view and schedule as "Daily"/"Weekly"/"Monthly".
export function recurrence(m: any): string {
  if (!bool(m.is_recurring)) return '';
  const t = m.recurrence_type || m.recurring_type;
  return ({ 1: 'Daily', 2: 'Weekly', 3: 'Monthly' } as Record<string, string>)[t] || text(t, 'Recurring');
}

// Recurrence of a saved meeting as form values, so editing a series keeps it a series.
export function recurrenceValues(m: any) {
  const type = recurrence(m).toLowerCase();
  if (!['daily', 'weekly', 'monthly'].includes(type)) return { recurring_type: 'none', repeat_interval: 1, weekdays: [] as string[], end_by: 'date', end_date: '', end_times: 5 };
  const endDate = String(m.end_date_time || '').slice(0, 10);
  const byDate = String(m.end_by || '').toUpperCase() === 'END_DATETIME' || (!m.end_times && !!endDate);
  return {
    recurring_type: type, repeat_interval: num(m.repeat_interval, 1) || 1,
    weekdays: String(m.weekly_days || '').split(',').map(s => s.trim()).filter(Boolean),
    end_by: byDate ? 'date' : 'count', end_date: endDate, end_times: num(m.end_times, 0) || num(m.total_occurrences, 5) || 5
  };
}

// meeting.settings holds upper-case keys (WHITE_BOARD, PRESENTATION_MODE, ...): an object in viewMeeting,
// a JSON string in the lists.
export function setting(m: any, key: string): any {
  const st = parseMaybeJson(m.settings || m.meeting_settings);
  for (const k of [key, key.toLowerCase()]) {
    if (st[k] !== undefined && st[k] !== null) return st[k];
    if (m[k] !== undefined && m[k] !== null) return m[k];
  }
  const options = arr(st.options || m.options).map(String);
  return options.length ? options.includes(key) : undefined;
}

export const TOOL_KEYS: [string, string][] = [['Whiteboard', 'WHITE_BOARD'], ['LivePad', 'LIVEPAD'], ['Presentation mode', 'PRESENTATION_MODE'], ['Share audio', 'SHARE_AUDIO'],
  ['Share video', 'SHARE_VIDEO'], ['Guest join', 'ALLOW_GUEST'], ['Lobby', 'ENABLE_LOBBY'], ['Join anytime', 'JOIN_ANYTIME']];

// Day and time for the meetings "When" column, in the meeting's time zone; the same as MH.when in meethour-ui.js.
// The API's "YYYY-MM-DD HH:MM:SS" (start_time, meeting_at) is UTC. -> { day: 'Today' | 'Tomorrow' | 'Tue, 23 Dec', time: '6:30 PM' }
export function when(value: unknown, timeZone?: string, now: Date = new Date()): { day: string; time: string } {
  const raw = typeof value === 'string' && /^\d{4}-\d\d-\d\d \d/.test(value) ? value.replace(' ', 'T') + 'Z' : value;
  const d = value instanceof Date ? value : new Date(raw as string);
  if (value === undefined || value === null || value === '' || Number.isNaN(d.getTime())) return { day: text(value, ''), time: '' };
  let tz = timeZone || undefined;
  try { new Intl.DateTimeFormat('en-US', { timeZone: tz }); } catch { tz = undefined; }
  const fmt = (o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('en-US', { ...o, timeZone: tz }).format(d);
  const ymd = (x: Date) => new Intl.DateTimeFormat('en-CA', { timeZone: tz }).format(x);
  const tomorrow = new Date(now.getTime() + 864e5);
  const day = ymd(d) === ymd(now) ? 'Today' : ymd(d) === ymd(tomorrow) ? 'Tomorrow' : `${fmt({ weekday: 'short' })}, ${fmt({ day: 'numeric' })} ${fmt({ month: 'short' })}`;
  return { day, time: fmt({ hour: 'numeric', minute: '2-digit' }) };
}

// "WP" for "Weekly product sync" (the meeting row's initials chip), as MH.initials.
export function initials(value: unknown): string {
  const w = String(value || '').trim().split(/\s+/).filter(x => /[A-Za-z0-9]/.test(x));
  return ((w[0] || '?').charAt(0) + (w[1] ? w[1].charAt(0) : '')).toUpperCase();
}

export function meetingRow(m: any) {
  const total = minutesOf(m);
  return {
    id: first(m, ['id'], ''),
    meetingId: String(first(m, ['meeting_id'], '')),
    topic: text(first(m, ['topic', 'meeting_name', 'title'], null), 'Untitled meeting'),
    starts: text(first(m, ['meeting_at', 'start_time', 'meeting_date'], null)),
    timezone: text(m.timezone, ''),
    duration: total ? `${Math.floor(total / 60) ? Math.floor(total / 60) + ' h ' : ''}${total % 60 ? (total % 60) + ' min' : ''}`.trim() : text(m.duration),
    recurring: recurrence(m),
    // "When" column: day and time in the meeting's time zone (start_time is UTC).
    when: when(first(m, ['start_time', 'meeting_at'], null), text(m.timezone, '') || undefined),
    initials: initials(first(m, ['topic', 'meeting_name', 'title'], '')),
    passcode: String(first(m, ['passcode'], '')),
    // pcode is the conference's passcode hash (also in joinURL), not the passcode people type.
    pcode: String(first(m, ['pcode'], '')),
    // is_editable is 1 when the signed-in user organizes the meeting. Organizers edit, archive and delete;
    // invitees can only decline (cancelMeeting answers 403 to the organizer).
    organizer: m.is_editable === undefined || m.is_editable === null ? true : bool(m.is_editable)
  };
}

export function parseMaybeJson(v: any): any {
  if (typeof v !== 'string') return v || {};
  try { return JSON.parse(v); } catch { return {}; }
}

// Collects a <form> into an object; repeated names become arrays.
export function formValues(form: HTMLFormElement, submitter?: HTMLElement | null): Record<string, any> {
  const out: Record<string, any> = {};
  new FormData(form).forEach((v, k) => {
    // A chosen file is passed on as a File; empty file inputs are left out.
    if (typeof v !== 'string') { if (v.size) out[k] = v; return; }
    out[k] = out[k] === undefined ? v : [].concat(out[k], v as any);
  });
  const s = submitter as HTMLButtonElement | null;
  if (s && s.name) out[s.name] = s.value;
  return out;
}

export function planMessage(err: any): string | null {
  return err && /plan|upgrade|webinar.*(not|isn)|not (available|allowed|enabled)|subscription/i.test(err.message || '') ? err.message : null;
}

export const WEBINAR_ROLES = ['moderator', 'panelist', 'presenter', 'participant', 'visitor'];
export const HOST_PERMISSIONS: [string, string][] = [
  ['create_contact', 'Create contacts'], ['get_own_contacts', 'See own contacts'], ['get_all_contacts', 'See all contacts'],
  ['get_own_recordings', 'See own recordings'], ['get_all_recordings', 'See all recordings'],
  ['get_own_analytics', 'See own analytics'], ['get_all_analytics', 'See all analytics'],
  ['get_own_invoice', 'See own invoices'], ['get_all_invoices', 'See all invoices'],
  ['config_settings', 'Conference settings'], ['ui_settings', 'UI settings'], ['theme_settings', 'Theme settings'],
  ['developer_settings', 'Developer settings']
];
