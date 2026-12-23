'use strict';
// Webhook receiver: checks the X-Signature header against the raw body and keeps the last 50 events in memory.
const { verifySignature, parseEvent } = require('meet-hour-react-web-sdk/server');

const MAX = 50;
const events = [];

// rawBody must be the bytes exactly as received (a Buffer), never a re-serialised object.
function receive(rawBody, headers) {
  const secret = process.env.MEETHOUR_WEBHOOK_SECRET || '';
  const signature = headers['x-signature'] || headers['x-meethour-signature'];
  const verified = secret ? verifySignature(rawBody, signature, secret) : false;
  let event;
  let parseError = null;
  try {
    event = parseEvent(rawBody);
  } catch (err) {
    parseError = err.message;
    event = { event_type: 'unknown', event_id: '', timestamp: '', data: {} };
  }
  const entry = {
    receivedAt: new Date().toISOString(),
    type: event.event_type || 'unknown',
    id: event.event_id || '',
    timestamp: event.timestamp || '',
    signature: !secret ? 'not checked (no MEETHOUR_WEBHOOK_SECRET)' : verified ? 'valid' : 'invalid',
    verified,
    payload: parseError ? { error: parseError, raw: Buffer.from(rawBody || '').toString('utf8').slice(0, 2000) } : event
  };
  events.unshift(entry);
  events.length = Math.min(events.length, MAX);
  // An invalid signature is answered with 401 so a misconfigured secret is visible in the portal's delivery log.
  return { status: secret && !verified ? 401 : 200, entry };
}

function list() {
  return events.slice();
}

module.exports = { receive, list };
