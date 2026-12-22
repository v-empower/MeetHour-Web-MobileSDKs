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

function duration(meeting) {
  const h = num(first(meeting, ['duration_hr'], 0));
  const m = num(first(meeting, ['duration_min'], 0));
  if (h || m) return `${h ? h + ' h ' : ''}${m ? m + ' min' : ''}`.trim();
  return text(first(meeting, ['duration'], null));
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

function arr(value) {
  if (value === undefined || value === null || value === '') return [];
  return Array.isArray(value) ? value : [value];
}

module.exports = { listFrom, objFrom, text, num, first, yesNo, duration, bool, to12h, toDmy, arr };
