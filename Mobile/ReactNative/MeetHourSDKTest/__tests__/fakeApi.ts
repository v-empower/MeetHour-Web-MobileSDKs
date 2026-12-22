import type {MeetHourHttpRequest, MeetHourTransport} from 'react-native-meet-hour-sdk';

/** A fake Meet Hour API (as a client transport) and token backend (as fetch). Records each request. */
export function fakeApi(options: {webinarPlan?: boolean; userDetailsFails?: boolean} = {}) {
  const requests: {path: string; body: any; auth?: string}[] = [];
  const ok = (data: unknown, status = 200) => Promise.resolve({data, status});

  const transport: MeetHourTransport = (request: MeetHourHttpRequest) => {
    const path = new URL(request.url).pathname;
    requests.push({path, body: request.body ?? {}, auth: request.headers.Authorization});
    switch (path) {
      case '/api/v1.2/customer/user_details':
        return options.userDetailsFails
          ? ok({message: 'Invalid API Key provided: sk_test_fake'}, 500)
          : ok({success: true, data: {email: 'dev@example.com', name: 'Dev User'}});
      case '/api/v1.2/customer/dashboard':
        return ok({
          success: true,
          data: {summary_report: [{total_upcoming_meeting: 3}], total_user_contacts: 7, total_user_recordings: 2},
        });
      case '/api/v1.2/meeting/upcomingmeetings':
        return ok({
          success: true,
          total_pages: 2,
          meetings: [
            {
              id: 256,
              meeting_id: 'MHR111',
              topic: 'Client call',
              meeting_at: '2027-01-10 13:00:00',
              timezone: 'UTC',
              duration: '1:0',
              is_recurring: 1,
              is_editable: 1,
            },
            {
              id: 300,
              meeting_id: 'MHR999',
              topic: 'Partner review',
              meeting_at: '2027-01-12 09:00:00',
              timezone: 'UTC',
              duration: '0:30',
              is_recurring: 0,
              is_editable: 0,
            },
          ],
        });
      case '/api/v1.2/meeting/viewmeeting':
        return ok({
          success: true,
          meeting: {
            id: 256,
            meeting_id: 'MHR111',
            topic: 'Client call',
            passcode: '123456',
            pcode: 'abc',
            is_recurring: 1,
            recurrence_type: 'Daily',
            timezone: 'UTC',
            settings: {WHITE_BOARD: 1, PRESENTATION_MODE: 0, SHARE_AUDIO: 1},
          },
          occurrences: [
            {occurrence_id: 1799000000, meeting_at: '2027-01-10 13:00:00', occurrence: 1},
            {occurrence_id: 1799086400, meeting_at: '2027-01-11 13:00:00', occurrence: 2},
          ],
          meeting_attendees: [],
          organizer: {email: 'dev@example.com'},
        });
      case '/api/v1.2/meeting/cancelmeeting':
      case '/api/v1.2/meeting/delete-meeting-occurrence':
      case '/api/v1.2/meeting/archivemeeting':
        return ok({success: true});
      case '/api/v1.2/customer/contacts':
        return ok({
          success: true,
          total_pages: 1,
          contacts: [{id: 51, email: 'taylor@example.com', first_name: 'Taylor', last_name: 'Brooks'}],
        });
      case '/api/v1.2/webinar/list':
        return options.webinarPlan
          ? ok({success: true, schedules: [{room: 'MHR222', topic: 'Launch', startAt: 1797350400000}]})
          : ok({success: false, code: 1181, feature: 'webinar-mode', message: 'Your plan does not include webinars.'}, 403);
      case '/api/v1.2/webinar/view':
        return ok({success: true, schedule: {room: 'MHR222', startAt: 1797350400000}});
      case '/api/v1.2/webinar/registrants/list':
        return ok({success: true, registrants: []});
      case '/api/v1.2/webinar/token':
        return ok({
          success: true,
          role: (request.body as any)?.role,
          jwt: 'role-jwt',
          joinURL: 'https://meethour.io/MHR222?pcode=p1&mt=role-jwt',
        });
    }
    return ok({success: false, message: `Unexpected ${path}`}, 404);
  };

  const backendFetch = (async (url: string) => {
    requests.push({path: new URL(url).pathname, body: {}});
    return {ok: true, status: 200, json: async () => ({access_token: 'test-access-token'})};
  }) as unknown as typeof fetch;

  return {requests, transport, backendFetch};
}
