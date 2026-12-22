import {useSyncExternalStore} from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {MeetHourApiError, MeetHourClient} from 'react-native-meet-hour-sdk';
import type {MeetHourTransport} from 'react-native-meet-hour-sdk';
import {config} from '../config';
import {fetchAccessToken} from './tokenBackend';

export type ApiCall = {
  method: string;
  request: unknown;
  response?: unknown;
  error?: string;
  at: number;
};

export type JoinRequest = {
  meetingId: string;
  token?: string;
  pcode?: string;
  label?: string;
};

type State = {
  backendUrl: string;
  connected: boolean;
  connecting: boolean;
  connectError?: string;
  /** Why user details couldn't be read, when they couldn't (the connection still works). */
  userDetailsError?: string;
  userEmail?: string;
  calls: ApiCall[];
  pendingJoin?: JoinRequest;
};

const BACKEND_KEY = 'backendUrl';

let state: State = {backendUrl: config.BACKEND_URL, connected: false, connecting: false, calls: []};
let client: MeetHourClient | null = null;
const listeners = new Set<() => void>();

/** Test hooks: a fake fetch for the backend and a fake transport for the API. */
export const testing: {fetch?: typeof fetch; transport?: MeetHourTransport} = {};

function set(patch: Partial<State>) {
  state = {...state, ...patch};
  listeners.forEach(listener => listener());
}

export function getState(): State {
  return state;
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** The session, re-rendering the component when it changes. */
export function useSession(): State {
  return useSyncExternalStore(subscribe, getState, getState);
}

/** The API's message, never a stack trace. */
export function describeError(error: unknown): string {
  if (error instanceof Error) {
    return error.message;
  }
  return String(error);
}

/** Plan lacks the feature (HTTP 403, code 1181), e.g. webinars without the Webinar plan. */
export function isPlanError(error: unknown): boolean {
  return error instanceof MeetHourApiError && String(error.code) === '1181';
}

function record(call: ApiCall) {
  set({calls: [call, ...state.calls].slice(0, 50)});
}

/**
 * Runs one SDK call and records it for the "API calls on this screen" panel.
 * `method` is the SDK name, for example `meetings.viewMeeting`.
 */
export async function run<T = any>(
  method: string,
  params: unknown,
  call: (c: MeetHourClient) => Promise<T>,
): Promise<T> {
  if (!client) {
    throw new Error('Not connected. Connect on the Home screen first.');
  }
  try {
    const response = await call(client);
    record({method, request: params, response, at: Date.now()});
    return response;
  } catch (error) {
    record({
      method,
      request: params,
      response: error instanceof MeetHourApiError ? error.body : undefined,
      error: error instanceof MeetHourApiError ? undefined : describeError(error),
      at: Date.now(),
    });
    throw error;
  }
}

/** Gets an access token from the backend and checks it with `account.getUserDetails`. */
export async function connect(): Promise<boolean> {
  set({connecting: true, connectError: undefined});
  try {
    const accessToken = await fetchAccessToken(state.backendUrl, testing.fetch);
    client = new MeetHourClient({
      accessToken,
      baseUrl: config.API_BASE_URL,
      ...(testing.transport ? {transport: testing.transport} : {}),
    });
    set({connected: true, userDetailsError: undefined});
    // Shows who is connected. A failure here doesn't undo the connection: the token works, and user details also
    // read billing data (on a local API without Stripe this call fails).
    try {
      const details: any = await run('account.getUserDetails', {}, c => c.account.getUserDetails());
      set({userEmail: details?.data?.email});
    } catch (error) {
      set({userDetailsError: describeError(error)});
    }
    return true;
  } catch (error) {
    client = null;
    set({connected: false, connectError: describeError(error)});
    return false;
  } finally {
    set({connecting: false});
  }
}

export function disconnect() {
  client = null;
  set({connected: false, userEmail: undefined});
}

export async function saveBackendUrl(url: string) {
  set({backendUrl: url.trim()});
  await AsyncStorage.setItem(BACKEND_KEY, url.trim());
}

/** Loads the saved backend URL and connects when there is one. */
export async function restore() {
  const saved = await AsyncStorage.getItem(BACKEND_KEY);
  if (saved) {
    set({backendUrl: saved});
  }
  if (state.backendUrl) {
    await connect();
  }
}

export function requestJoin(request: JoinRequest) {
  set({pendingJoin: request});
}

export function takePendingJoin(): JoinRequest | undefined {
  const request = state.pendingJoin;
  if (request) {
    set({pendingJoin: undefined});
  }
  return request;
}

/** Back to the first state (tests). */
export function reset() {
  client = null;
  state = {backendUrl: config.BACKEND_URL, connected: false, connecting: false, calls: []};
  listeners.forEach(listener => listener());
}

/**
 * You organize (or co-host) this meeting: the API marks it `is_editable: 1`. Organizers archive or delete their
 * meetings; `meetings.cancelMeeting` is the invitee's decline, and the API answers 403 when the organizer calls it.
 */
export function isOrganizer(meeting: any): boolean {
  return Number(meeting?.is_editable ?? 1) !== 0;
}

/** Reads a list out of a response, at the top level or under `data`. */
export function listFrom(json: any, keys: string[]): any[] {
  for (const key of keys) {
    if (Array.isArray(json?.[key])) {
      return json[key];
    }
    if (Array.isArray(json?.data?.[key])) {
      return json.data[key];
    }
  }
  return Array.isArray(json?.data) ? json.data : [];
}
