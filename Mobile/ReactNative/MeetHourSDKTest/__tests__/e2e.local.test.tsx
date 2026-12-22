/**
 * End-to-end run of the screens against a real Meet Hour API through a real token backend. Skipped unless both are
 * given, so `npm test` stays offline:
 *
 *   MEETHOUR_E2E_BACKEND=http://localhost:3000/api MEETHOUR_E2E_API=http://localhost:8800 npx jest e2e
 *
 * The backend holds the credentials (for example the Node.js example's /api); nothing secret is read here.
 * It creates a meeting, a contact and a webinar, and removes the meeting and the contact again.
 */
import React from 'react';
import {Alert} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {fireEvent, render, screen, waitFor} from '@testing-library/react-native';
import App from '../src/App';
import {config} from '../src/config';
import * as session from '../src/services/session';
import {DEFAULT_TOOLS, meetingToolParams} from '../src/components/MeetingTools';
import {toMeetingDateTime} from '../src/utils/meeting';

const BACKEND = process.env.MEETHOUR_E2E_BACKEND;
const API = process.env.MEETHOUR_E2E_API;
const e2e = BACKEND && API ? describe : describe.skip;
const wait = {timeout: 20000};

jest.setTimeout(120000);

/** Pages through the current meetings tab until `topic` is listed (other runs' meetings fill page 1). */
async function findMeeting(topic: string) {
  // Wait for the first page (the screen loads it after mounting).
  await waitFor(
    () =>
      expect(
        screen.queryByText(topic) || screen.queryByText(/^Load more/) || screen.queryByText(/^No .* meetings\.$/),
      ).toBeTruthy(),
    wait,
  );
  for (let page = 0; page < 30; page++) {
    if (screen.queryByText(topic)) {
      return;
    }
    const more = screen.queryByText(/^Load more/);
    if (!more) {
      break;
    }
    // While a page loads the button shows a spinner instead of its label; wait for the next label (or none).
    const label = more.props.children;
    await fireEvent.press(more);
    await waitFor(() => expect(screen.queryByText(label)).toBeNull(), wait);
    await waitFor(() => expect(screen.queryByText(/^Load more/) || screen.queryByText(topic)).toBeTruthy(), wait).catch(
      () => undefined,
    );
  }
  expect(await screen.findByText(topic, {}, wait)).toBeTruthy();
}

/** The Delete / Archive link in the same list entry as `topic` (entries render title first, then their links). */
function linkInRow(topic: string, label: string) {
  const titles = screen.getAllByText(/^E2E RN/).map(node => node.props.children);
  return screen.getAllByText(label)[titles.indexOf(topic)];
}

function lastCall(method: string) {
  return session.getState().calls.find(call => call.method === method);
}

e2e('against a local Meet Hour API', () => {
  const stamp = Date.now().toString().slice(-6);

  beforeAll(() => {
    config.API_BASE_URL = API!;
    session.testing.fetch = globalThis.fetch;
    session.testing.transport = undefined;
  });

  beforeEach(async () => {
    await AsyncStorage.clear();
    await AsyncStorage.setItem('backendUrl', BACKEND!);
    session.reset();
    jest.spyOn(Alert, 'alert').mockImplementation((_title, _message, buttons) => {
      buttons?.find(b => b.style === 'destructive')?.onPress?.();
    });
  });

  afterEach(() => jest.restoreAllMocks());

  test('E1 connect, schedule with share options, list, view, JWT join, archive, delete', async () => {
    await render(<App />);
    // User details read billing data; locally (no Stripe) they fail, but the app stays connected.
    expect(await screen.findByText(/Connected as/, {}, wait)).toBeTruthy();

    // Schedule (the form's own fields and helper; the native date picker isn't driven here).
    const topic = `E2E RN ${stamp}`;
    const params = {
      meeting_name: topic,
      passcode: '123456',
      ...toMeetingDateTime(new Date(Date.now() + 2 * 86400000)),
      duration_hr: 1,
      duration_min: 0,
      timezone: 'UTC',
      ...meetingToolParams({...DEFAULT_TOOLS, share_video: false}, ['ALLOW_GUEST']),
    };
    const created: any = await session.run('meetings.scheduleMeeting', params, c => c.meetings.scheduleMeeting(params));
    const meetingId = String(created.data.meeting_id);
    expect(meetingId).toBeTruthy();

    // List: own meeting, so Archive and Delete, no Decline.
    await fireEvent.press(screen.getByText('Meetings'));
    await screen.findAllByText(/^Upcoming/, {}, wait);
    await findMeeting(topic);

    // Details.
    await fireEvent.press(screen.getByText(topic));
    expect(await screen.findByText('Presentation mode', {}, wait)).toBeTruthy();
    expect(screen.getByText('Archive')).toBeTruthy();
    expect(screen.queryByText('Decline')).toBeNull();

    // Join: the Join screen loads the meeting and gets a JWT for the organizer.
    // The details screen's Join button comes before the tab bar's Join tab.
    await fireEvent.press(screen.getAllByText('Join')[0]);
    await fireEvent.press(await screen.findByText('Join meeting', {}, wait));
    await waitFor(() => expect(typeof (lastCall('meetings.generateJwt')?.response as any)?.jwt).toBe('string'), wait);

    // Clean up.
    const del = {meeting_id: meetingId};
    await session.run('meetings.deleteMeeting', del, c => c.meetings.deleteMeeting(del));
  });

  test('E2 archive and delete from the list', async () => {
    await render(<App />);
    await screen.findByText(/Connected as/, {}, wait);
    const topic = `E2E RN archive ${stamp}`;
    const params = {
      meeting_name: topic,
      passcode: '123456',
      ...toMeetingDateTime(new Date(Date.now() + 3 * 86400000)),
      duration_hr: 1,
      duration_min: 0,
      timezone: 'UTC',
      ...meetingToolParams(DEFAULT_TOOLS),
    };
    await session.run('meetings.scheduleMeeting', params, c => c.meetings.scheduleMeeting(params));
    await fireEvent.press(screen.getByText('Meetings'));
    await screen.findAllByText(/^Upcoming/, {}, wait);
    await findMeeting(topic);
    await fireEvent.press(linkInRow(topic, 'Archive'));
    await waitFor(() => expect(lastCall('meetings.archiveMeeting')?.response).toMatchObject({success: true}), wait);

    await fireEvent.press(screen.getByText('Archived'));
    await findMeeting(topic);
    await fireEvent.press(linkInRow(topic, 'Delete'));
    await waitFor(() => expect(lastCall('meetings.deleteMeeting')?.response).toMatchObject({success: true}), wait);
  });

  test('E3 contacts: add, list, delete', async () => {
    await render(<App />);
    await screen.findByText(/Connected as/, {}, wait);
    await fireEvent.press(screen.getByText('More'));
    await fireEvent.press(await screen.findByText('Contacts'));
    await fireEvent.press(await screen.findByText('Add contact', {}, wait));
    const email = `e2e.rn.${stamp}@example.test`;
    await fireEvent.changeText(screen.getByLabelText('First name'), 'E2E');
    await fireEvent.changeText(screen.getByLabelText('Last name'), `RN ${stamp}`);
    await fireEvent.changeText(screen.getByLabelText('Email'), email);
    await fireEvent.press(await screen.findByText('Save', {}, wait));
    // Search (results come back under `usercontacts`), then delete it from the results.
    await fireEvent.changeText(screen.getByLabelText('Search contacts'), `e2e.rn.${stamp}`);
    await fireEvent(screen.getByLabelText('Search contacts'), 'submitEditing');
    await waitFor(() => expect(lastCall('contacts.searchContacts')).toBeDefined(), wait);
    expect(await screen.findByText(email, {}, wait)).toBeTruthy();
    const emails = screen.getAllByText(/@/).map(node => node.props.children);
    await fireEvent.press(screen.getAllByText('Delete')[emails.indexOf(email)]);
    await waitFor(() => expect(lastCall('contacts.deleteContact')?.response).toMatchObject({success: true}), wait);
  });

  test('E4 webinars: list and schedule (shown cleanly when the API refuses); role token for a panelist', async () => {
    await render(<App />);
    await screen.findByText(/Connected as/, {}, wait);
    await fireEvent.press(screen.getByText('More'));
    await fireEvent.press(await screen.findByText('Webinars'));
    const title = `E2E RN webinar ${stamp}`;
    await fireEvent.changeText(await screen.findByLabelText('Webinar title', {}, wait), title);
    // The form's Schedule button comes before the tab bar's Schedule tab.
    await fireEvent.press(screen.getAllByText('Schedule')[0]);
    // Either the webinar is listed, or the API's message is shown (a local API has no conference database).
    await waitFor(() => expect(lastCall('webinars.scheduleWebinar')).toBeDefined(), wait);
    const scheduled = lastCall('webinars.scheduleWebinar')!;
    if (scheduled.error || (scheduled.response as any)?.success === false || !(scheduled.response as any)?.room) {
      const message = (scheduled.response as any)?.message ?? scheduled.error;
      expect(await screen.findByText(String(message), {}, wait)).toBeTruthy();
    } else {
      expect(await screen.findByText(title, {}, wait)).toBeTruthy();
    }

    // Role token: the call the webinar screen's "Get link" makes, for a meeting's room.
    const params = {
      meeting_name: `E2E RN room ${stamp}`,
      passcode: '123456',
      ...toMeetingDateTime(new Date(Date.now() + 4 * 86400000)),
      duration_hr: 1,
      duration_min: 0,
      timezone: 'UTC',
    };
    const created: any = await session.run('meetings.scheduleMeeting', params, c => c.meetings.scheduleMeeting(params));
    const room = String(created.data.meeting_id);
    const tokenParams = {room, role: 'panelist', name: 'Example panelist'};
    const token: any = await session.run('webinars.webinarToken', tokenParams, c => c.webinars.webinarToken(tokenParams));
    expect(token.role).toBe('panelist');
    expect(typeof token.jwt).toBe('string');
    const del = {meeting_id: room};
    await session.run('meetings.deleteMeeting', del, c => c.meetings.deleteMeeting(del));
  });
});
