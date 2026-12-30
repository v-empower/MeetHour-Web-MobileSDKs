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
import type {FakeApiOptions} from './fakeApi';
import {pickFile, readText} from '../src/services/files';
import {ENDPOINTS} from 'react-native-meet-hour-sdk';
import {DEFAULT_TOOLS, meetingToolParams} from '../src/components/MeetingTools';

const BACKEND = 'http://backend.test/api';

async function start(options: FakeApiOptions & {backend?: string | null} = {}) {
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

// ---------------------------------------------------------------------------------------------------------------
// More: the pages the web examples have, and the webinar tabs.

/** Connects, then opens a screen from the More list. */
async function openMore(label: string, options: FakeApiOptions = {}) {
  const api = await start(options);
  await screen.findByText('Connected as dev@example.com');
  await fireEvent.press(screen.getByText('More'));
  await fireEvent.press(await screen.findByText(label));
  return api;
}

const last = (api: {requests: {path: string; body: any; multipart?: boolean}[]}, url: string) =>
  [...api.requests].reverse().find(r => r.path === url);

/** Opens the "Launch" webinar and one of its tabs. */
async function openWebinarTab(tab: string, options: FakeApiOptions = {}) {
  const api = await openMore('Webinars', {webinarPlan: true, ...options});
  await fireEvent.press(await screen.findByText('Launch'));
  await fireEvent.press(await screen.findByRole('tab', {name: tab}));
  return api;
}

test('R13 More is a grouped list in the web sidebar sections, with every page', async () => {
  await start();
  await screen.findByText('Connected as dev@example.com');
  await fireEvent.press(screen.getByText('More'));
  for (const section of ['START', 'PEOPLE', 'CONTENT', 'INSIGHTS', 'WEBINARS', 'ACCOUNT', 'DEVELOPER']) {
    expect(await screen.findByText(section)).toBeTruthy();
  }
  for (const page of ['Settings', 'Contacts', 'Hosts', 'Recordings', 'Transcriptions', 'Analytics', 'Webinars', 'Subscription', 'Notifications', 'Webhooks', 'API Explorer']) {
    expect(screen.getByText(page)).toBeTruthy();
  }
});

test('R14 Hosts: list, permissions per host saved as 1/0, add a host from contacts', async () => {
  const api = await openMore('Hosts');
  await fireEvent.press(await screen.findByText('Alex Kim'));
  expect(await screen.findByText('Permissions · Alex Kim')).toBeTruthy();
  await waitFor(() => expect(screen.getByRole('switch', {name: 'Create contacts'}).props.value).toBe(true));
  await fireEvent(screen.getByRole('switch', {name: 'See all recordings'}), 'valueChange', true);
  await fireEvent.press(screen.getByText('Save permissions'));
  await waitFor(() => expect(last(api, '/api/v1.2/customer/savehostpermissions')).toBeTruthy());
  const saved = last(api, '/api/v1.2/customer/savehostpermissions')!.body;
  expect(saved).toMatchObject({host_id: 7, create_contact: 1, get_all_recordings: 1, get_all_invoices: 0});
  expect(await screen.findByText('Permissions saved.')).toBeTruthy();
  // Add: contact from the list, subscription from mySubscription.
  await waitFor(() => expect(screen.getByLabelText('Subscription ID').props.value).toBe('900'));
  await fireEvent.press(screen.getByText('Add host'));
  await waitFor(() => expect(last(api, '/api/v1.2/customer/addhost')?.body).toEqual({subscription_id: 900, usercontact_id: 51}));
  await fireEvent.press(screen.getByText('Remove'));
  await waitFor(() => expect(last(api, '/api/v1.2/customer/deletehost')?.body).toEqual({host_id: 7}));
});

test('R15 Transcriptions: quota tiles, list, transcript viewer', async () => {
  const api = await openMore('Transcriptions');
  expect(await screen.findByText('588')).toBeTruthy();
  expect(screen.getByText('600')).toBeTruthy();
  await fireEvent.press(await screen.findByText('View'));
  expect(await screen.findByText(/Welcome everyone\./)).toBeTruthy();
  expect(last(api, '/api/v1.2/customer/viewtranscription')?.body).toEqual({transcription_id: 31});
});

test('R16 Analytics: usage tiles, per-meeting v1.2 + v1.3, feedback not in plan is a warning', async () => {
  const api = await openMore('Analytics');
  expect(await screen.findByText('42')).toBeTruthy();
  expect(screen.getByText('1260')).toBeTruthy();
  expect(await screen.findByText(/Not in your plan: Your plan does not include meeting feedback\./)).toBeTruthy();
  const usage = last(api, '/api/v1.2/customer/usage_analytics')!.body;
  expect(Object.keys(usage)).toEqual(['from_date', 'to_date']);
  await fireEvent.press(await screen.findByText('Client call'));
  expect(await screen.findByText('Meeting MHR111')).toBeTruthy();
  expect(last(api, '/api/v1.3/customer/meeting_analytics')?.body).toEqual({meeting_id: 'MHR111'});
  expect(screen.getByText(/"peak_participants": 5/)).toBeTruthy();
});

test('R17 Subscription: plan card; each action asks first with what happens; cancel in the dialog sends nothing', async () => {
  const api = await openMore('Subscription');
  expect(await screen.findByText('Developer')).toBeTruthy();
  expect(screen.getByText('These actions change real billing. Each one asks first and says what happens.')).toBeTruthy();
  expect(screen.getByText('max participants')).toBeTruthy();
  await fireEvent.press(screen.getByRole('radio', {name: 'Pause for: 2 months'}));
  await fireEvent.press(screen.getByText('Pause'));
  expect(Alert.alert).toHaveBeenLastCalledWith(
    'Pause billing?',
    'Pauses the subscription for 2 months. Meetings stop working until you resume.',
    expect.any(Array),
  );
  await waitFor(() => expect(last(api, '/api/v1.2/subscription/pauseSubscription')?.body).toEqual({months: 2}));
  expect(await screen.findByText('Subscription paused.')).toBeTruthy();
  // The person presses Cancel in the dialog: no call.
  (Alert.alert as jest.Mock).mockImplementation((_t, _m, buttons) => buttons?.find((b: any) => b.style === 'cancel')?.onPress?.());
  await fireEvent.press(screen.getByText('Cancel subscription'));
  expect(Alert.alert).toHaveBeenLastCalledWith(
    'Cancel the subscription?',
    'Cancels at the end of the current term. You keep access until then.',
    expect.any(Array),
  );
  expect(last(api, '/api/v1.2/subscription/cancelSubscription')).toBeUndefined();
  // Two subscriptions: the switch card is there.
  expect(screen.getByText('Switch subscription')).toBeTruthy();
});

test('R18 Notifications: unread badge, mark all read, save settings', async () => {
  const api = await openMore('Notifications');
  expect(await screen.findByText('1 unread')).toBeTruthy();
  expect(screen.getByText('Recording ready')).toBeTruthy();
  await fireEvent.press(screen.getByText('Mark all read'));
  await waitFor(() => expect(last(api, '/api/v1.2/customer/notification_centre/read')?.body).toEqual({ids: [], all: 1}));
  await fireEvent(screen.getByRole('switch', {name: 'SMS notifications'}), 'valueChange', true);
  await fireEvent.press(screen.getByText('Save settings'));
  await waitFor(() =>
    expect(last(api, '/api/v1.2/customer/notifications')?.body).toEqual({
      email_notification: 1,
      push_notification: 1,
      sms_notification: 1,
      participant_notify_email: 1,
    }),
  );
});

test('R19 Webhooks: receiver URL from the backend and the events it stored', async () => {
  const api = await openMore('Webhooks');
  expect(await screen.findByText('http://backend.test/webhooks/meethour')).toBeTruthy();
  expect(await screen.findByText(/meeting\.started/)).toBeTruthy();
  expect(screen.getByText('valid')).toBeTruthy();
  expect(api.requests.some(r => r.path === '/api/webhooks/events')).toBe(true);
  await fireEvent.press(screen.getByText(/meeting\.started/));
  expect(screen.getByText(/"meeting_id": "MHR111"/)).toBeTruthy();
});

test('R20 Webhooks: a backend without the optional events route says so', async () => {
  await openMore('Webhooks', {webhookEvents: false});
  expect(await screen.findByText(/no GET \/webhooks\/events route/)).toBeTruthy();
});

test('R21 API Explorer: every SDK endpoint, JSON params, raw request and response', async () => {
  const api = await openMore('API Explorer');
  expect(await screen.findByText(`${Object.keys(ENDPOINTS).length} endpoints from the SDK's own table (ENDPOINTS).`)).toBeTruthy();
  expect(Object.keys(ENDPOINTS)).toHaveLength(114);
  await fireEvent.changeText(screen.getByLabelText('Search endpoints'), 'viewmeeting');
  await fireEvent.press(await screen.findByText('meetings.viewMeeting'));
  expect(screen.getByLabelText('JSON body').props.value).toBe('{\n  "meeting_id": ""\n}');
  await fireEvent.changeText(screen.getByLabelText('JSON body'), '{"meeting_id": "MHR111"}');
  await fireEvent.press(screen.getByText('Send'));
  expect(await screen.findByText(/"url": "https:\/\/api\.meethour\.io\/api\/v1\.2\/meeting\/viewmeeting"/)).toBeTruthy();
  expect(screen.getByText(/"Authorization": "Bearer •••"/)).toBeTruthy();
  expect(screen.getByText(/"topic": "Client call"/)).toBeTruthy();
  expect(last(api, '/api/v1.2/meeting/viewmeeting')?.body).toEqual({meeting_id: 'MHR111'});
  // Bad JSON and backend-only endpoints never reach the API.
  await fireEvent.changeText(screen.getByLabelText('JSON body'), '{nope');
  await fireEvent.press(screen.getByText('Send'));
  expect(await screen.findByText(/The body is not valid JSON/)).toBeTruthy();
  await fireEvent.changeText(screen.getByLabelText('Search endpoints'), 'auth.login');
  await fireEvent.press(await screen.findByText('auth.login'));
  await fireEvent.press(screen.getByText('Send'));
  expect(await screen.findByText(/login needs the client secret/)).toBeTruthy();
  expect(api.requests.find(r => r.path === '/oauth/token')).toBeUndefined();
});

test('W1 webinar schedule form sends registration mode, capacity and notify', async () => {
  const api = await openMore('Webinars', {webinarPlan: true});
  await fireEvent.changeText(await screen.findByLabelText('Webinar title'), 'Product launch');
  await fireEvent.changeText(screen.getByLabelText('Starts (YYYY-MM-DD HH:mm)'), '2027-02-01 15:00');
  await fireEvent.press(screen.getByRole('radio', {name: 'Duration: 1 h 30'}));
  await fireEvent.press(screen.getByRole('radio', {name: 'Registration: Meet Hour landing page'}));
  await fireEvent.changeText(screen.getByLabelText('Capacity (seats)'), '250');
  await fireEvent(screen.getByRole('switch', {name: 'Notify people'}), 'valueChange', true);
  await fireEvent.press(screen.getByRole('button', {name: 'Schedule'}));
  await waitFor(() => expect(last(api, '/api/v1.2/webinar/schedule')).toBeTruthy());
  const body = last(api, '/api/v1.2/webinar/schedule')!.body;
  expect(body).toMatchObject({
    topic: 'Product launch',
    startAt: '2027-02-01 15:00',
    endAt: '2027-02-01 16:30',
    setup: {visitors: true},
    registration: {mode: 'page', capacity: 250},
    notify: true,
  });
});

test('W2 Registration tab: loads the settings, saves as JSON; a banner makes it multipart; media upload', async () => {
  const api = await openWebinarTab('Registration');
  expect(await screen.findByText('Your team size?')).toBeTruthy();
  expect(screen.getByLabelText('Price').props.value).toBe('19.99');
  expect(screen.getByRole('switch', {name: '1 hour before'}).props.value).toBe(true);
  await fireEvent.press(screen.getByText('Save registration'));
  await waitFor(() => expect(last(api, '/api/v1.2/webinar/registration/update')).toBeTruthy());
  let saved = last(api, '/api/v1.2/webinar/registration/update')!;
  expect(saved.multipart).toBe(false);
  expect(saved.body).toMatchObject({
    room: 'MHR222',
    mode: 'page',
    capacity: 100,
    fields: {phone: 'optional', org: 'required', job_title: 'off', country: 'off'},
    highlights: ['Roadmap', 'Live Q&A'],
    price: {amount: 19.99, currency: 'usd'},
    reminders: [60],
  });
  expect(await screen.findByText('Registration saved.')).toBeTruthy();
  (pickFile as jest.Mock).mockResolvedValueOnce({uri: 'file:///tmp/banner.png', name: 'banner.png', type: 'image/png'});
  await fireEvent.press(screen.getByText('Upload banner'));
  expect(await screen.findByText('New banner: banner.png')).toBeTruthy();
  await fireEvent.press(screen.getByText('Save registration'));
  await waitFor(() => expect(api.requests.filter(r => r.path === '/api/v1.2/webinar/registration/update')).toHaveLength(2));
  saved = last(api, '/api/v1.2/webinar/registration/update')!;
  expect(saved.multipart).toBe(true);
  (pickFile as jest.Mock).mockResolvedValueOnce({uri: 'file:///tmp/speaker.png', name: 'speaker.png', type: 'image/png'});
  await fireEvent.press(screen.getByText('Upload media'));
  expect(await screen.findByText('https://cdn.example.com/speaker.png')).toBeTruthy();
  expect(last(api, '/api/v1.2/webinar/registration/media')?.multipart).toBe(true);
});

test('W3 Registrants tab: view join link, resend, add, import (paste or CSV), export, bulk delete', async () => {
  const api = await openWebinarTab('Registrants');
  expect(await screen.findByText('Priya Shah')).toBeTruthy();
  await fireEvent.press(screen.getAllByText('View')[0]);
  expect(await screen.findByText('https://meethour.io/MHR222?rt=11')).toBeTruthy();
  await fireEvent.press(screen.getAllByText('Resend e-mail')[1]);
  await waitFor(() => expect(last(api, '/api/v1.2/webinar/registrants/resend')?.body).toEqual({room: 'MHR222', registrant_id: 12}));
  // Add.
  await fireEvent.press(screen.getByText('Add registrant'));
  await fireEvent.changeText(screen.getByLabelText('First name'), 'Lena');
  await fireEvent.changeText(screen.getByLabelText('Registrant email'), 'lena@example.com');
  await fireEvent.press(screen.getByText('Register'));
  await waitFor(() => expect(last(api, '/api/v1.2/webinar/registrants/create')?.body).toMatchObject({room: 'MHR222', first_name: 'Lena', email: 'lena@example.com'}));
  expect(await screen.findByText('Lena')).toBeTruthy();
  // Import from a CSV file.
  await fireEvent.press(screen.getByText('Import'));
  (pickFile as jest.Mock).mockResolvedValueOnce({uri: 'file:///tmp/people.csv', name: 'people.csv'});
  (readText as jest.Mock).mockResolvedValueOnce('first,last,email\nAna,Lopez,ana@example.com\nbob@example.com');
  await fireEvent.press(await screen.findByText('Load a CSV file'));
  await waitFor(() => expect(screen.getByLabelText(/One person per line/).props.value).toContain('ana@example.com'));
  expect(await screen.findByText('Customers')).toBeTruthy();
  await fireEvent.press(screen.getByText('Run import'));
  expect(await screen.findByText('Import finished')).toBeTruthy();
  expect(last(api, '/api/v1.2/webinar/registrants/import')?.body.registrants).toEqual([
    {email: 'ana@example.com', first_name: 'Ana', last_name: 'Lopez'},
    {email: 'bob@example.com', first_name: 'bob'},
  ]);
  expect(screen.getByText('bad@: Invalid e-mail')).toBeTruthy();
  // Export.
  await fireEvent.press(screen.getByText('Export CSV'));
  expect(await screen.findByText(/Priya,Shah,priya@example.com/)).toBeTruthy();
  // Bulk delete.
  await fireEvent.press(screen.getByRole('checkbox', {name: 'Select Priya Shah'}));
  await fireEvent.press(screen.getByRole('checkbox', {name: 'Select Omar Khan'}));
  await fireEvent.press(screen.getByText('Delete 2'));
  await waitFor(() => expect(last(api, '/api/v1.2/webinar/registrants/delete')?.body).toEqual({room: 'MHR222', registrant_ids: [11, 12]}));
  await waitFor(() => expect(screen.queryByText('Priya Shah')).toBeNull());
});

test('W4 Payments tab: amounts in minor units formatted with the currency, status badges', async () => {
  await openWebinarTab('Payments');
  expect(await screen.findByText('19.99 USD')).toBeTruthy();
  expect(screen.getByText('500000 JPY')).toBeTruthy();
  expect(screen.getByText('paid')).toBeTruthy();
  expect(screen.getByText('refunded')).toBeTruthy();
});

test('W5 People tab: add a person with role, destination and notify; change role; remove', async () => {
  const api = await openWebinarTab('People');
  expect(await screen.findByText('Sam Lee')).toBeTruthy();
  await fireEvent.changeText(screen.getByLabelText('Name'), 'Jo Park');
  await fireEvent.press(screen.getByRole('radio', {name: 'Role: presenter'}));
  await fireEvent.press(screen.getByRole('radio', {name: 'Starts in: Backstage'}));
  await fireEvent.press(screen.getByText('Add person'));
  await waitFor(() =>
    expect(last(api, '/api/v1.2/webinar/participants/add')?.body).toEqual({
      room: 'MHR222',
      name: 'Jo Park',
      role: 'presenter',
      initial_destination: 'backstage',
      notify: true,
    }),
  );
  expect(await screen.findByText('Jo Park')).toBeTruthy();
  await fireEvent.press(screen.getAllByText('Change')[0]);
  await fireEvent.press(screen.getByRole('radio', {name: 'Role of Sam Lee: presenter'}));
  await waitFor(() =>
    expect(last(api, '/api/v1.2/webinar/participants/update')?.body).toEqual({room: 'MHR222', participant_id: 'p1', role: 'presenter'}),
  );
  await fireEvent.press(screen.getAllByText('Remove')[0]);
  await waitFor(() => expect(last(api, '/api/v1.2/webinar/participants/remove')?.body).toEqual({room: 'MHR222', participant_id: 'p1'}));
  await waitFor(() => expect(screen.queryByText('Sam Lee')).toBeNull());
});

test('W6 People tab on a server without the participants API: info notice, not an error', async () => {
  await openWebinarTab('People', {participantsDeployed: false});
  expect(await screen.findByText(/isn't available on this Meet Hour server yet/)).toBeTruthy();
  expect(screen.queryByText('Not Found')).toBeNull();
});
