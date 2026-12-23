import React from 'react';
import fs from 'fs';
import path from 'path';
import {Alert} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {fireEvent, render, screen, waitFor} from '@testing-library/react-native';
import App from '../src/App';
import * as session from '../src/services/session';
import {fetchAccessToken, TokenBackendError} from '../src/services/tokenBackend';
import {fakeApi} from './fakeApi';
import {DEFAULT_TOOLS, meetingToolParams} from '../src/components/MeetingTools';

const BACKEND = 'http://backend.test/api';

async function start(options: {webinarPlan?: boolean; userDetailsFails?: boolean; backend?: string | null} = {}) {
  const api = fakeApi(options);
  session.testing.transport = api.transport;
  session.testing.fetch = api.backendFetch;
  if (options.backend !== null) {
    await AsyncStorage.setItem('backendUrl', options.backend ?? BACKEND);
  }
  await render(<App />);
  return api;
}

beforeEach(async () => {
  await AsyncStorage.clear();
  session.reset();
  // Confirm dialogs: press the destructive button.
  jest.spyOn(Alert, 'alert').mockImplementation((_title, _message, buttons) => {
    buttons?.find(b => b.style === 'destructive')?.onPress?.();
  });
});

afterEach(() => jest.restoreAllMocks());

test('R1 not connected without a backend URL: Home asks to connect, no API call', async () => {
  const api = await start({backend: null});
  expect(await screen.findByText('Welcome')).toBeTruthy();
  expect(screen.getByText('Not connected')).toBeTruthy();
  expect(api.requests).toHaveLength(0);
});

test('R2 connects through the token backend and shows the dashboard', async () => {
  const api = await start();
  expect(await screen.findByText('Connected as dev@example.com')).toBeTruthy();
  expect(api.requests[0].path).toBe('/api/token');
  const details = api.requests.find(r => r.path === '/api/v1.2/customer/user_details');
  expect(details?.auth).toBe('Bearer test-access-token');
  expect(await screen.findByText('Upcoming meetings')).toBeTruthy();
  expect(screen.getByText('7')).toBeTruthy();
});

test('R3 meetings list with tabs and paging', async () => {
  await start();
  await screen.findByText('Connected as dev@example.com');
  await fireEvent.press(screen.getByText('Meetings'));
  expect(await screen.findByText('Client call')).toBeTruthy();
  expect(screen.getByText('Recurring')).toBeTruthy();
  expect(screen.getByText('Load more (page 2 of 2)')).toBeTruthy();
  expect(screen.getByText('Archived')).toBeTruthy();
});

test('R4 meeting details (organizer): Archive/Delete, no Decline; delete one occurrence', async () => {
  const api = await start();
  await screen.findByText('Connected as dev@example.com');
  await fireEvent.press(screen.getByText('Meetings'));
  await fireEvent.press(await screen.findByText('Client call'));
  expect(await screen.findByText('Occurrences')).toBeTruthy();
  // Meeting tools from meeting.settings; a missing key means on.
  expect(screen.getByText('Presentation mode')).toBeTruthy();
  expect(screen.getAllByText('Off')).toHaveLength(1);
  expect(screen.getAllByText('On')).toHaveLength(4);
  // The organizer archives or deletes; cancelMeeting (decline) is for invitees only.
  expect(screen.getByText('Archive')).toBeTruthy();
  expect(screen.queryByText('Decline')).toBeNull();
  expect(screen.queryByText('Decline this occurrence')).toBeNull();
  await fireEvent.press(screen.getAllByText('Delete this occurrence')[0]);
  await waitFor(() => {
    const del = api.requests.find(r => r.path === '/api/v1.2/meeting/delete-meeting-occurrence');
    expect(del?.body).toEqual({meeting_id: 'MHR111', occurrence_id: 1799000000});
  });
  expect(api.requests.find(r => r.path === '/api/v1.2/meeting/cancelmeeting')).toBeUndefined();
});

test('R11 meetings list: organizer gets Archive/Delete, an invitation gets Decline (cancelMeeting)', async () => {
  const api = await start();
  await screen.findByText('Connected as dev@example.com');
  await fireEvent.press(screen.getByText('Meetings'));
  await screen.findByText('Partner review');
  expect(screen.getAllByText('Archive')).toHaveLength(1);
  expect(screen.getAllByText('Delete')).toHaveLength(1);
  expect(screen.getAllByText('Decline')).toHaveLength(1);
  await fireEvent.press(screen.getByText('Archive'));
  await waitFor(() =>
    expect(api.requests.find(r => r.path === '/api/v1.2/meeting/archivemeeting')?.body).toEqual({
      id: 256,
      meeting_id: 'MHR111',
    }),
  );
  await fireEvent.press(await screen.findByText('Decline'));
  await waitFor(() =>
    expect(api.requests.find(r => r.path === '/api/v1.2/meeting/cancelmeeting')?.body).toEqual({meeting_id: 'MHR999'}),
  );
});

test('R12 user details failing (e.g. no Stripe locally) still connects, with a warning', async () => {
  await start({userDetailsFails: true});
  expect(await screen.findByText(/your account details could not be read/)).toBeTruthy();
  expect(screen.getByText('Connected as your account')).toBeTruthy();
});

test('R5 webinars without the Webinar plan: upgrade warning', async () => {
  await start();
  await screen.findByText('Connected as dev@example.com');
  await fireEvent.press(screen.getByText('More'));
  await fireEvent.press(await screen.findByText('Webinars'));
  expect(await screen.findByText(/Upgrade to the Webinar plan/)).toBeTruthy();
});

test('R6 webinar role link: token for the moderator role, then "Join as moderator"', async () => {
  const api = await start({webinarPlan: true});
  await screen.findByText('Connected as dev@example.com');
  await fireEvent.press(screen.getByText('More'));
  await fireEvent.press(await screen.findByText('Webinars'));
  await fireEvent.press(await screen.findByText('Launch'));
  await fireEvent.press((await screen.findAllByText('Get link'))[0]);
  expect(await screen.findByText('Join as moderator')).toBeTruthy();
  expect(api.requests.find(r => r.path === '/api/v1.2/webinar/token')?.body.role).toBe('moderator');
});

test('R7 contacts list', async () => {
  await start();
  await screen.findByText('Connected as dev@example.com');
  await fireEvent.press(screen.getByText('More'));
  await fireEvent.press(await screen.findByText('Contacts'));
  expect(await screen.findByText('Taylor Brooks')).toBeTruthy();
});

test('R8 token backend errors carry the backend message', async () => {
  const failing = (async () => ({ok: false, status: 500, json: async () => ({message: 'Bad credentials'})})) as any;
  await expect(fetchAccessToken(BACKEND, failing)).rejects.toThrow('Bad credentials');
  const noToken = (async () => ({ok: true, status: 200, json: async () => ({})})) as any;
  await expect(fetchAccessToken(BACKEND, noToken)).rejects.toBeInstanceOf(TokenBackendError);
  await expect(fetchAccessToken('', noToken)).rejects.toThrow('Settings');
});

test('R9 no client secret or password in the app source', () => {
  const files: string[] = [];
  const walk = (dir: string) =>
    fs.readdirSync(dir, {withFileTypes: true}).forEach(entry => {
      const full = path.join(dir, entry.name);
      entry.isDirectory() ? walk(full) : files.push(full);
    });
  walk(path.join(__dirname, '..', 'src'));
  for (const file of files.filter(f => /\.(js|ts|tsx)$/.test(f))) {
    const source = fs.readFileSync(file, 'utf8');
    expect(source).not.toMatch(/client_secret|CLIENT_SECRET|grant_type/);
  }
});

test('R10 meeting tools: on by default, unchecked ones sent as 0', () => {
  expect(meetingToolParams(DEFAULT_TOOLS, ['ALLOW_GUEST'])).toEqual({
    options: ['ALLOW_GUEST', 'WHITE_BOARD', 'LIVEPAD'],
    presentation_mode: 1,
    share_audio: 1,
    share_video: 1,
  });
  expect(meetingToolParams({...DEFAULT_TOOLS, livepad: false, share_video: false})).toEqual({
    options: ['WHITE_BOARD'],
    presentation_mode: 1,
    share_audio: 1,
    share_video: 0,
  });
});
