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

export function meetingRow(m: any) {
  const h = num(m.duration_hr), mi = num(m.duration_min);
  return {
    id: first(m, ['id'], ''),
    meetingId: String(first(m, ['meeting_id'], '')),
    topic: text(first(m, ['topic', 'meeting_name', 'title'], null), 'Untitled meeting'),
    starts: text(first(m, ['meeting_at', 'start_time', 'meeting_date'], null)),
    timezone: text(m.timezone, ''),
    duration: h || mi ? `${h ? h + ' h ' : ''}${mi ? mi + ' min' : ''}`.trim() : text(m.duration),
    recurring: bool(m.is_recurring) ? text(m.recurrence_type || m.recurring_type, 'Recurring') : '',
    passcode: String(first(m, ['passcode', 'pcode'], ''))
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
    if (typeof v !== 'string') return;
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
