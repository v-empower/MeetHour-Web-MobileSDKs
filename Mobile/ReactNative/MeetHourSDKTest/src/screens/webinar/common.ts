import {useCallback, useState} from 'react';
import {formatDay, formatTime, parseApiDate, text} from '../../components/ui';
import {describeError} from '../../services/session';

/** Webinar roles a join token can carry. */
export const WEBINAR_ROLES = ['moderator', 'panelist', 'presenter', 'participant', 'visitor'] as const;

/** The webinar's room (meeting ID) from a list item or a view. */
export const roomOf = (w: any): string => text(w?.room ?? w?.meeting_id ?? w?.schedule?.room, '');

/** The API's epoch milliseconds (or a date) as "Tue, 23 Dec · 10:00 AM". */
export function webinarWhen(value: unknown): string {
  const ms = Number(value);
  const d = ms > 100000000000 ? new Date(ms) : parseApiDate(value);
  return d ? `${formatDay(d)} · ${formatTime(d)}` : text(value);
}

const pad = (n: number) => String(n).padStart(2, '0');

/** "2027-01-10 18:00", as the webinar endpoints take dates. */
export const apiDate = (d: Date) =>
  `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;

/** An amount in minor units (cents) as "19.99 USD". Currencies without decimals (JPY, KRW…) are not divided. */
export function formatMinor(minor: unknown, currency: unknown, withCurrency = true): string {
  const amount = Number(minor) || 0;
  const code = text(currency, '').toUpperCase();
  const zeroDecimal = ['JPY', 'KRW', 'VND', 'CLP', 'ISK', 'UGX'];
  const value = zeroDecimal.includes(code) ? amount.toFixed(0) : (amount / 100).toFixed(2);
  return withCurrency && code ? `${value} ${code}` : value;
}

/** "First,Last,email" lines (or "email" alone) as registrants for importRegistrants. A header line is skipped. */
export function parseRegistrantLines(input: string): {email: string; first_name: string; last_name?: string}[] {
  const people: {email: string; first_name: string; last_name?: string}[] = [];
  for (const raw of input.split(/\r?\n/)) {
    const cells = raw.split(/[,;\t]/).map(c => c.trim());
    const email = cells.find(c => c.includes('@')) ?? '';
    if (!email) {
      continue;
    }
    const names = cells.filter(c => c && c !== email);
    people.push({
      email,
      first_name: names[0] ?? email.split('@')[0],
      ...(names.length > 1 ? {last_name: names[1]} : {}),
    });
  }
  return people;
}

export const registrantName = (r: any) =>
  text(r?.name, `${text(r?.first_name, '')} ${text(r?.last_name, '')}`.trim() || text(r?.email));

/** Loading flag, the API's message on failure, and a success message, for one tab. */
export function useTabState() {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string>();
  const [info, setInfo] = useState<string>();

  /** Runs a load, showing a spinner and the API's message if it fails. */
  const guard = useCallback(async (body: () => Promise<void>) => {
    setLoading(true);
    setError(undefined);
    try {
      await body();
    } catch (e) {
      setError(describeError(e));
    } finally {
      setLoading(false);
    }
  }, []);

  /** Runs an action and shows `done`, or the API's message. */
  const act = useCallback(async (done: string, body: () => Promise<void>) => {
    setError(undefined);
    setInfo(undefined);
    try {
      await body();
      setInfo(done);
    } catch (e) {
      setError(describeError(e));
    }
  }, []);

  return {loading, setLoading, error, setError, info, setInfo, guard, act};
}
