'use strict';
// Small helpers for reading Meet Hour responses, whose lists sit under different keys per endpoint.

function listFrom(json, keys) {
  if (!json || typeof json !== 'object') return [];
  for (const key of keys) {
    if (Array.isArray(json[key])) return json[key];
    if (json.data && typeof json.data === 'object' && Array.isArray(json.data[key])) return json.data[key];
    if (json[key] && typeof json[key] === 'object' && Array.isArray(json[key].data)) return json[key].data;
  }
  if (Array.isArray(json.data)) return json.data;
  return [];
}

function objFrom(json, keys) {
  if (!json || typeof json !== 'object') return {};
  for (const key of keys) {
    if (json[key] && typeof json[key] === 'object' && !Array.isArray(json[key])) return json[key];
    if (json.data && json.data[key] && typeof json.data[key] === 'object') return json.data[key];
  }
  if (json.data && typeof json.data === 'object' && !Array.isArray(json.data)) return json.data;
  return json;
}

function text(value, fallback = '—') {
  if (value === undefined || value === null) return fallback;
  if (typeof value === 'object') return JSON.stringify(value);
  const s = String(value).trim();
  return s === '' || s === 'null' ? fallback : s;
}

function num(value, fallback = 0) {
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
}

function first(obj, keys, fallback) {
  for (const k of keys) {
    if (obj && obj[k] !== undefined && obj[k] !== null && obj[k] !== '') return obj[k];
  }
  return fallback;
}

function yesNo(value) {
  if (value === undefined || value === null || value === '') return '—';
  return value === true || value === 1 || value === '1' || value === 'on' ? 'On' : 'Off';
}

// Minutes of a meeting: duration_hr/duration_min, or "H:M" in `duration` (what the list and view endpoints return).
function minutesOf(meeting) {
  const hm = /^(\d+):(\d+)$/.exec(String(first(meeting, ['duration'], '')));
  if (hm) return Number(hm[1]) * 60 + Number(hm[2]);
  return num(first(meeting, ['duration_hr'], 0)) * 60 + num(first(meeting, ['duration_min'], 0));
}

function duration(meeting) {
  const total = minutesOf(meeting);
  if (!total) return text(first(meeting, ['duration'], null));
  const h = Math.floor(total / 60);
  const m = total % 60;
  return `${h ? h + ' h ' : ''}${m ? m + ' min' : ''}`.trim();
}

// Lists return recurrence_type as 1/2/3, view and schedule as "Daily"/"Weekly"/"Monthly".
function recurrence(meeting) {
  if (!bool(meeting.is_recurring)) return '';
  const t = meeting.recurrence_type || meeting.recurring_type;
  return { 1: 'Daily', 2: 'Weekly', 3: 'Monthly' }[t] || text(t, 'Recurring');
}

// Recurrence of a saved meeting as form values, so editing a series keeps it a series.
function recurrenceValues(meeting) {
  const type = recurrence(meeting).toLowerCase();
  if (!['daily', 'weekly', 'monthly'].includes(type)) return { recurring_type: 'none' };
  const endDate = String(meeting.end_date_time || '').slice(0, 10);
  const byDate = String(meeting.end_by || '').toUpperCase() === 'END_DATETIME' || (!meeting.end_times && endDate);
  return {
    recurring_type: type,
    repeat_interval: num(meeting.repeat_interval, 1) || 1,
    weekdays: String(meeting.weekly_days || '').split(',').map(s => s.trim()).filter(Boolean),
    end_by: byDate ? 'date' : 'count',
    end_date: endDate,
    end_times: num(meeting.end_times, 0) || num(meeting.total_occurrences, 5) || 5
  };
}

function bool(value) {
  return value === true || value === 1 || value === '1' || value === 'on' || value === 'true';
}

// 24 h "HH:MM" -> { time: "hh:mm", meridiem: "AM" | "PM" }, as the schedule endpoints expect.
function to12h(hhmm) {
  const [hRaw, m = '00'] = String(hhmm || '00:00').split(':');
  let h = Number(hRaw) || 0;
  const meridiem = h >= 12 ? 'PM' : 'AM';
  h = h % 12 || 12;
  return { time: `${String(h).padStart(2, '0')}:${m.padStart(2, '0')}`, meridiem };
}

// "YYYY-MM-DD" -> "DD-MM-YYYY" (the format the dashboard API reads).
function toDmy(ymd) {
  const [y, mo, d] = String(ymd || '').split('-');
  return y && mo && d ? `${d}-${mo}-${y}` : ymd;
}

// Day and time for the meetings "When" column, in the meeting's time zone. The API's "YYYY-MM-DD HH:MM:SS"
// (start_time, meeting_at) is UTC. -> { day: 'Today' | 'Tomorrow' | 'Tue, 23 Dec', time: '6:30 PM' }
function when(value, timeZone, now = new Date()) {
  const raw = typeof value === 'string' && /^\d{4}-\d\d-\d\d \d/.test(value) ? value.replace(' ', 'T') + 'Z' : value;
  const d = value instanceof Date ? value : new Date(raw);
  if (value === undefined || value === null || value === '' || Number.isNaN(d.getTime())) return { day: text(value, ''), time: '' };
  let tz = timeZone || undefined;
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: tz });
  } catch (e) {
    tz = undefined;
  }
  const fmt = o => new Intl.DateTimeFormat('en-US', { ...o, timeZone: tz }).format(d);
  const ymd = x => new Intl.DateTimeFormat('en-CA', { timeZone: tz }).format(x);
  const tomorrow = new Date(now.getTime() + 864e5);
  const day = ymd(d) === ymd(now) ? 'Today' : ymd(d) === ymd(tomorrow) ? 'Tomorrow'
    : `${fmt({ weekday: 'short' })}, ${fmt({ day: 'numeric' })} ${fmt({ month: 'short' })}`;
  return { day, time: fmt({ hour: 'numeric', minute: '2-digit' }) };
}

// "WP" for "Weekly product sync" (the meeting row's initials chip).
function initials(value) {
  const w = String(value || '').trim().split(/\s+/).filter(x => /[A-Za-z0-9]/.test(x));
  return ((w[0] || '?').charAt(0) + (w[1] ? w[1].charAt(0) : '')).toUpperCase();
}

function arr(value) {
  if (value === undefined || value === null || value === '') return [];
  return Array.isArray(value) ? value : [value];
}

module.exports = { listFrom, objFrom, text, num, first, yesNo, duration, minutesOf, recurrence, recurrenceValues, bool, to12h, toDmy, arr, when, initials };
