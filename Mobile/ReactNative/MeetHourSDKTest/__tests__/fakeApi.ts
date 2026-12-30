import type {MeetHourHttpRequest, MeetHourTransport} from 'react-native-meet-hour-sdk';

/** A fake Meet Hour API (as a client transport) and token backend (as fetch). Records each request. */
export type FakeApiOptions = {
  webinarPlan?: boolean;
  userDetailsFails?: boolean;
  /** False: the webinar participants endpoints answer 404, as on a server without portal PR #1581. */
  participantsDeployed?: boolean;
  /** False: the backend has no GET /webhooks/events route. */
  webhookEvents?: boolean;
};

export function fakeApi(options: FakeApiOptions = {}) {
  const requests: {path: string; body: any; auth?: string; multipart?: boolean}[] = [];
  const ok = (data: unknown, status = 200) => Promise.resolve({data, status});
  const registrants = [
    {id: 11, first_name: 'Priya', last_name: 'Shah', email: 'priya@example.com', registered_at: '2026-12-20 10:00:00'},
    {id: 12, first_name: 'Omar', last_name: 'Khan', email: 'omar@example.com', registered_at: '2026-12-21 11:30:00'},
  ];
  const participants: any[] = [
    {id: 'p1', name: 'Sam Lee', email: 'sam@example.com', role: 'panelist', initialDestination: 'backstage', joinUrl: 'https://meethour.io/MHR222?mt=p1'},
  ];

  const transport: MeetHourTransport = (request: MeetHourHttpRequest) => {
    const path = new URL(request.url).pathname;
    const multipart = typeof FormData !== 'undefined' && request.body instanceof FormData;
    const body: any = request.body ?? request.query ?? {};
    requests.push({path, body, auth: request.headers.Authorization, multipart});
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
      case '/api/v1.2/webinar/schedule':
        return ok({success: true, room: 'MHR333', schedule: {room: 'MHR333'}});
      case '/api/v1.2/webinar/view':
        return ok({success: true, schedule: {room: 'MHR222', startAt: 1797350400000}});
      case '/api/v1.2/webinar/registrants/list':
        return ok({success: true, registrants});
      case '/api/v1.2/webinar/registrants/view': {
        const r = registrants.find(x => x.id === body.registrant_id);
        return ok({success: true, registrant: {...r, join_url: `https://meethour.io/MHR222?rt=${r?.id}`}});
      }
      case '/api/v1.2/webinar/registrants/create':
        registrants.push({id: 13, first_name: body.first_name, last_name: body.last_name, email: body.email, registered_at: '2026-12-23 09:00:00'});
        return ok({success: true});
      case '/api/v1.2/webinar/registrants/resend':
        return ok({success: true, message: 'Sent'});
      case '/api/v1.2/webinar/registrants/delete': {
        const ids: any[] = body.registrant_ids ?? [];
        for (const id of ids) {
          registrants.splice(registrants.findIndex(r => r.id === id), 1);
        }
        return ok({success: true, deleted: ids.length});
      }
      case '/api/v1.2/webinar/registrants/import':
        return ok({success: true, added: (body.registrants ?? []).length, already: 1, skipped: 0, errors: [{email: 'bad@', message: 'Invalid e-mail'}]});
      case '/api/v1.2/webinar/registrants/export':
        return ok('first_name,last_name,email\nPriya,Shah,priya@example.com\n');
      case '/api/v1.2/webinar/registration/view':
        return ok({
          success: true,
          room: 'MHR222',
          registration: {
            mode: 'page',
            open: true,
            capacity: 100,
            fields: {phone: 'optional', org: 'required', job_title: 'off', country: 'off'},
            questions: [{label: 'Your team size?', type: 'number', required: false}],
            highlights: ['Roadmap', 'Live Q&A'],
            show_speakers: true,
            show_host: true,
            show_seats_left: false,
            price: {amount: 1999, currency: 'usd'},
            reminders: [60],
            banner_url: null,
          },
        });
      case '/api/v1.2/webinar/registration/update':
        return ok({success: true, message: 'Registration saved.', registration: {mode: 'page', open: true}});
      case '/api/v1.2/webinar/registration/media':
        return ok({success: true, url: 'https://cdn.example.com/speaker.png', kind: 'photo'});
      case '/api/v1.2/webinar/payments/list':
        return ok({
          success: true,
          payments: [
            {id: 1, name: 'Priya Shah', email: 'priya@example.com', amount: 1999, currency: 'usd', gateway: 'stripe', status: 'paid', paid_at: '2026-12-20 10:01:00'},
            {id: 2, name: 'Omar Khan', email: 'omar@example.com', amount: 500000, currency: 'jpy', gateway: 'stripe', status: 'refunded', paid_at: '2026-12-21 11:31:00'},
          ],
        });
      case '/api/v1.2/webinar/participants/list':
      case '/api/v1.2/webinar/participants/add':
      case '/api/v1.2/webinar/participants/update':
      case '/api/v1.2/webinar/participants/remove':
        if (options.participantsDeployed === false) {
          // What Laravel answers for a route it doesn't have.
          return ok({message: 'Not Found'}, 404);
        }
        if (path.endsWith('/add')) {
          participants.push({id: `p${participants.length + 1}`, name: body.name, email: body.email, role: body.role, initialDestination: body.initial_destination});
        } else if (path.endsWith('/update')) {
          const p = participants.find(x => x.id === body.participant_id);
          if (p && body.role) {
            p.role = body.role;
          }
        } else if (path.endsWith('/remove')) {
          participants.splice(participants.findIndex(x => x.id === body.participant_id), 1);
        }
        return ok({success: true, participants: [...participants]});
      case '/api/v1.2/customer/hosts':
        return ok({success: true, hosts: [{host_id: 7, first_name: 'Alex', last_name: 'Kim', email: 'alex@example.com'}]});
      case '/api/v1.2/subscription/mysubscription':
        return ok({
          success: true,
          subscription: {subscription_id: 900, plan_name: 'Developer', status: 'active', quantity: 3, next_billing_date: '2027-01-23', price: '29.00'},
        });
      case '/api/v1.2/customer/gethostpermissions':
        return ok({success: true, permissions: {create_contact: 1, get_all_recordings: 0}});
      case '/api/v1.2/customer/savehostpermissions':
      case '/api/v1.2/customer/addhost':
      case '/api/v1.2/customer/deletehost':
        return ok({success: true});
      case '/api/v1.2/customer/transcriptionquota':
        return ok({success: true, data: {used_min: 12, max_transcription_min: 600, remaining_min: 588}});
      case '/api/v1.2/customer/transcriptionslist':
        return ok({success: true, transcriptions: [{transcription_id: 31, topic: 'Weekly sync', created_at: '2026-12-22 09:00:00', language: 'en'}]});
      case '/api/v1.2/customer/viewtranscription':
        return ok({
          success: true,
          transcription: {transcript: [{speaker: 'Dev User', time: '00:01', text: 'Welcome everyone.'}, {speaker: 'Taylor', time: '00:05', text: 'Thanks.'}]},
        });
      case '/api/v1.2/customer/usage_analytics':
        return ok({success: true, data: {total_meetings: 42, total_minutes: 1260, total_participants: 188}});
      case '/api/v1.2/customer/analytics':
        return ok({success: true, meeting_analytics: [{meeting_id: 'MHR111', topic: 'Client call', meeting_date: '2026-12-20', participants: 5, duration: '45 min'}]});
      case '/api/v1.2/customer/meeting_feedback':
        return ok({success: false, code: 1181, message: 'Your plan does not include meeting feedback.'}, 403);
      case '/api/v1.2/customer/meeting_analytics':
        return ok({success: true, data: {meeting_id: body.meeting_id, peak_participants: 5}});
      case '/api/v1.3/customer/meeting_analytics':
        return ok({success: true, data: {meeting_id: body.meeting_id, timeline: []}});
      case '/api/v1.2/customer/currentSubscriptionFeatures':
        return ok({success: true, features: {webinar_mode: 0, max_participants: 100}});
      case '/api/v1.2/customer/list_user_subcriptions':
        return ok({
          success: true,
          subscriptions: [
            {subscription_id: 900, plan_name: 'Developer', status: 'active'},
            {subscription_id: 901, plan_name: 'Webinar', status: 'trial'},
          ],
        });
      case '/api/v1.2/subscription/refundPreview':
        return ok({success: true, refund_amount: 0});
      case '/api/v1.2/subscription/pauseSubscription':
      case '/api/v1.2/subscription/resumeSubscription':
      case '/api/v1.2/subscription/updateLicenceQty':
      case '/api/v1.2/subscription/cancelSubscription':
      case '/api/v1.2/subscription/cancelScheduledChange':
      case '/api/v1.2/customer/switch-subscription':
        return ok({success: true});
      case '/api/v1.2/customer/notification_centre':
        return ok({
          success: true,
          notifications: [
            {id: 1, title: 'Recording ready', message: 'Client call was recorded.', is_read: 0, created_at: '2026-12-22 10:00:00'},
            {id: 2, title: 'Invoice paid', message: 'Thanks for your payment.', is_read: 1, created_at: '2026-12-01 08:00:00'},
          ],
        });
      case '/api/v1.2/customer/notification_centre/read':
      case '/api/v1.2/customer/notifications':
        return ok({success: true});
      case '/api/v1.2/customer/groups':
        return ok({success: true, groups: [{id: 5, name: 'Customers'}]});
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
    const path = new URL(url).pathname;
    requests.push({path, body: {}});
    if (path === '/api/webhooks/events') {
      if (options.webhookEvents === false) {
        return {ok: false, status: 404, json: async () => ({message: 'Not found.'})};
      }
      return {
        ok: true,
        status: 200,
        json: async () => ({
          events: [
            {
              receivedAt: '2026-12-23T10:00:00.000Z',
              type: 'meeting.started',
              id: 'evt_1',
              timestamp: '2026-12-23T10:00:00Z',
              signature: 'valid',
              verified: true,
              payload: {event_type: 'meeting.started', data: {meeting_id: 'MHR111'}},
            },
          ],
        }),
      };
    }
    return {ok: true, status: 200, json: async () => ({access_token: 'test-access-token'})};
  }) as unknown as typeof fetch;

  return {requests, transport, backendFetch};
}
