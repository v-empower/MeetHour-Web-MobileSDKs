import 'dart:convert';

import 'package:http/http.dart' as http;
import 'package:http/testing.dart';

/// A fake token backend and Meet Hour API for widget tests. Records every request path.
class FakeApi {
  final List<String> paths = <String>[];
  final List<Map<String, dynamic>> bodies = <Map<String, dynamic>>[];
  bool webinarPlan = false;
  bool userDetailsFails = false;

  /// False: the participants endpoints answer 404, as on a server without them.
  bool participantsDeployed = true;

  /// Content types of the requests, to check that a banner goes as multipart/form-data.
  final List<String> contentTypes = <String>[];

  final List<Map<String, dynamic>> registrants = [
    {'id': 11, 'first_name': 'Priya', 'last_name': 'Shah', 'email': 'priya@example.com', 'registered_at': '2026-12-20 10:00:00'},
    {'id': 12, 'first_name': 'Omar', 'last_name': 'Khan', 'email': 'omar@example.com', 'registered_at': '2026-12-21 11:30:00'},
  ];

  final List<Map<String, dynamic>> participants = [
    {'id': 'p1', 'name': 'Sam Lee', 'email': 'sam@example.com', 'role': 'panelist', 'initialDestination': 'backstage', 'joinUrl': 'https://meethour.io/MHR222?mt=p1'},
  ];

  static const backendUrl = 'http://backend.test/api';

  late final MockClient client = MockClient((http.Request request) async {
    final path = request.url.path;
    paths.add(path);
    final type = request.headers['content-type'] ?? '';
    contentTypes.add(type);
    final body = request.body.isEmpty || !type.contains('json')
        ? <String, dynamic>{'_raw': request.body}
        : Map<String, dynamic>.from(jsonDecode(request.body) as Map);
    bodies.add(body);
    if (request.headers['authorization'] == null && path.startsWith('/api/v1.2/') && !path.endsWith('getTimezone')) {
      return _json({'success': false, 'code': 401, 'message': 'Invalid Token'}, 401);
    }
    switch (path) {
      case '/api/token':
        return _json({'access_token': 'test-access-token', 'expires_in': 3600});
      case '/api/v1.2/customer/user_details':
        if (userDetailsFails) {
          return _json({'message': 'Invalid API Key provided: sk_test_fake'}, 500);
        }
        return _json({'success': true, 'data': {'email': 'dev@example.com', 'name': 'Dev'}});
      case '/api/v1.2/customer/dashboard':
        return _json({
          'success': true,
          'data': {
            'summary_report': [
              {'total_upcoming_meeting': 3}
            ],
            'total_user_contacts': 7,
            'total_user_recordings': 2,
          }
        });
      case '/api/v1.2/meeting/upcomingmeetings':
        return _json({
          'success': true,
          'total_pages': 2,
          'meetings': [
            {
              'id': 256,
              'meeting_id': 'MHR111',
              'topic': 'Client call',
              'meeting_at': '2027-01-10 13:00:00',
              'timezone': 'UTC',
              'duration': '1:0',
              'is_recurring': 1,
              'is_editable': 1,
            },
            {
              'id': 300,
              'meeting_id': 'MHR999',
              'topic': 'Partner review',
              'meeting_at': '2027-01-12 09:00:00',
              'timezone': 'UTC',
              'duration': '0:30',
              'is_recurring': 0,
              'is_editable': 0,
            },
          ],
        });
      case '/api/v1.2/meeting/completedmeetings':
        return _json({'success': true, 'total_pages': 1, 'meetings': []});
      case '/api/v1.2/meeting/viewmeeting':
        return _json({
          'success': true,
          'meeting': {
            'id': 256,
            'meeting_id': 'MHR111',
            'topic': 'Client call',
            'passcode': '123456',
            'pcode': 'abc',
            'start_time': '2027-01-10 13:00:00',
            'timezone': 'UTC',
            'duration': '1:0',
            'is_recurring': 1,
            'recurrence_type': 'Daily',
            'settings': {'WHITE_BOARD': 1, 'PRESENTATION_MODE': 0, 'SHARE_AUDIO': 1},
          },
          'occurrences': [
            {'occurrence_id': 1799000000, 'meeting_at': '2027-01-10 13:00:00', 'occurrence': 1},
            {'occurrence_id': 1799086400, 'meeting_at': '2027-01-11 13:00:00', 'occurrence': 2},
          ],
          'meeting_attendees': [
            {'first_name': 'Alex', 'last_name': 'Morgan', 'email': 'alex@example.com', 'contact_id': 2, 'is_host': 0}
          ],
          'organizer': {'name': 'Dev', 'email': 'dev@example.com'},
        });
      case '/api/v1.2/meeting/cancelmeeting':
      case '/api/v1.2/meeting/delete-meeting-occurrence':
      case '/api/v1.2/meeting/archivemeeting':
        return _json({'success': true, 'message': 'Done'});
      case '/api/v1.2/customer/contacts':
        return _json({
          'success': true,
          'total_pages': 1,
          'contacts': [
            {'id': 51, 'email': 'taylor@example.com', 'first_name': 'Taylor', 'last_name': 'Brooks'}
          ],
        });
      case '/api/v1.2/meeting/getContactSearch':
        // The API returns search results under `usercontacts`.
        return _json({
          'success': true,
          'usercontacts': [
            {'id': 52, 'email': 'found@example.com', 'first_name': 'Found', 'last_name': 'Person'}
          ],
        });
      case '/api/v1.2/customer/videorecordinglist':
        return _json({
          'success': true,
          'meethour_recordings': [
            {
              'recording_id': 3,
              'recording_type': 'MeetHour',
              'recording_name': 'a.mp4',
              'recording_date': '2026-07-09 08:12:47',
              'duration': '0:03:00.000000',
              'recording_size': '1854482',
              'topic': 'Test Recording',
            }
          ],
          'dropbox_recordings': [],
        });
      case '/api/v1.2/webinar/list':
        if (!webinarPlan) {
          return _json({'success': false, 'code': 1181, 'feature': 'webinar-mode', 'message': 'Your plan does not include webinars.'}, 403);
        }
        return _json({
          'success': true,
          'schedules': [
            {'room': 'MHR222', 'topic': 'Launch', 'startAt': 1797350400000}
          ],
        });
      case '/api/v1.2/webinar/schedule':
        return _json({'success': true, 'room': 'MHR333', 'schedule': {'room': 'MHR333'}});
      case '/api/v1.2/webinar/view':
        return _json({'success': true, 'room': 'MHR222', 'schedule': {'room': 'MHR222', 'startAt': 1797350400000}});
      case '/api/v1.2/webinar/registrants/list':
        return _json({'success': true, 'registrants': registrants});
      case '/api/v1.2/webinar/registrants/view':
        final r = registrants.firstWhere((r) => r['id'] == body['registrant_id']);
        return _json({'success': true, 'registrant': {...r, 'join_url': 'https://meethour.io/MHR222?rt=${r['id']}'}});
      case '/api/v1.2/webinar/registrants/resend':
        return _json({'success': true, 'message': 'Sent'});
      case '/api/v1.2/webinar/registrants/delete':
        final ids = List<dynamic>.from(body['registrant_ids'] as List? ?? const []);
        registrants.removeWhere((r) => ids.contains(r['id']));
        return _json({'success': true, 'deleted': ids.length});
      case '/api/v1.2/webinar/registrants/import':
        final people = List<dynamic>.from(body['registrants'] as List? ?? const []);
        return _json({
          'success': true,
          'added': people.length,
          'already': 1,
          'skipped': 0,
          'errors': [
            {'email': 'bad@', 'message': 'Invalid e-mail'}
          ],
        });
      case '/api/v1.2/webinar/registrants/export':
        return http.Response('first_name,last_name,email\nPriya,Shah,priya@example.com\n', 200,
            headers: {'content-type': 'text/csv'});
      case '/api/v1.2/webinar/registration/view':
        return _json({
          'success': true,
          'room': 'MHR222',
          'registration': {
            'mode': 'page',
            'open': true,
            'capacity': 100,
            'fields': {'phone': 'optional', 'org': 'required', 'job_title': 'off', 'country': 'off'},
            'questions': [
              {'label': 'Your team size?', 'type': 'number', 'required': false}
            ],
            'highlights': ['Roadmap', 'Live Q&A'],
            'show_speakers': true,
            'show_host': true,
            'show_seats_left': false,
            'price': {'amount': 1999, 'currency': 'usd'},
            'reminders': [60],
            'banner_url': null,
          },
        });
      case '/api/v1.2/webinar/registration/update':
        return _json({'success': true, 'message': 'Registration saved.', 'registration': {'mode': 'page', 'open': true}});
      case '/api/v1.2/webinar/registration/media':
        return _json({'success': true, 'url': 'https://cdn.example.com/speaker.png', 'kind': 'photo'});
      case '/api/v1.2/webinar/payments/list':
        return _json({
          'success': true,
          'payments': [
            {'id': 1, 'name': 'Priya Shah', 'email': 'priya@example.com', 'amount': 1999, 'currency': 'usd', 'gateway': 'stripe', 'status': 'paid', 'paid_at': '2026-12-20 10:01:00'},
            {'id': 2, 'name': 'Omar Khan', 'email': 'omar@example.com', 'amount': 1999, 'currency': 'usd', 'gateway': 'stripe', 'status': 'refunded', 'paid_at': '2026-12-21 11:31:00'},
          ],
        });
      case '/api/v1.2/webinar/participants/list':
      case '/api/v1.2/webinar/participants/add':
      case '/api/v1.2/webinar/participants/update':
      case '/api/v1.2/webinar/participants/remove':
        if (!participantsDeployed) {
          // What Laravel answers for a route it doesn't have.
          return _json({'message': 'Not Found'}, 404);
        }
        if (path.endsWith('/add')) {
          participants.add({'id': 'p${participants.length + 1}', 'name': body['name'], 'email': body['email'], 'role': body['role'], 'initialDestination': body['initial_destination']});
        } else if (path.endsWith('/update')) {
          final p = participants.firstWhere((p) => p['id'] == body['participant_id']);
          if (body['role'] != null) p['role'] = body['role'];
        } else if (path.endsWith('/remove')) {
          participants.removeWhere((p) => p['id'] == body['participant_id']);
        }
        return _json({'success': true, 'participants': participants});
      case '/api/v1.2/webinar/token':
        return _json({
          'success': true,
          'role': body['role'],
          'jwt': 'role-jwt',
          'joinURL': 'https://meethour.io/MHR222?pcode=p1&mt=role-jwt',
        });
      case '/api/v1.2/getjwt':
        return _json({'success': true, 'jwt': 'meeting-jwt'});
    }
    return _json({'success': false, 'message': 'Unexpected $path'}, 404);
  });

  static http.Response _json(Map<String, dynamic> body, [int status = 200]) =>
      http.Response(jsonEncode(body), status, headers: {'content-type': 'application/json'});
}
