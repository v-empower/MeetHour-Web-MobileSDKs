import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'package:MeetHourSDKTest/app.dart';
import 'package:MeetHourSDKTest/services/session.dart';
import 'package:MeetHourSDKTest/services/token_backend.dart';
import 'package:MeetHourSDKTest/widgets/common.dart';

import 'fake_api.dart';

void main() {
  late FakeApi api;
  final session = MeetHourSession.instance;

  setUp(() {
    SharedPreferences.setMockInitialValues({'backend_url': FakeApi.backendUrl});
    api = FakeApi();
    session
      ..disconnect()
      ..calls.clear()
      ..connectError = null
      ..pendingJoin = null
      ..backendUrl = ''
      ..httpClient = api.client;
  });

  Future<void> pumpApp(WidgetTester tester, Size size) async {
    tester.view.physicalSize = size;
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.reset);
    await tester.pumpWidget(const MeetHourExampleApp(stackLabel: 'Flutter'));
    await tester.pumpAndSettle();
  }

  testWidgets('T1 phone layout: bottom bar, connects through the token backend, shows stats', (tester) async {
    await pumpApp(tester, const Size(390, 844));
    expect(find.byType(NavigationBar), findsOneWidget);
    expect(find.text('More'), findsOneWidget);
    // restore() read the saved backend URL and connected on start.
    expect(api.paths.first, '/api/token');
    expect(api.paths, contains('/api/v1.2/customer/user_details'));
    expect(find.text('Connected as dev@example.com'), findsOneWidget);
    final upcomingTile = find.ancestor(of: find.text('Upcoming meetings'), matching: find.byType(Column)).first;
    expect(find.descendant(of: upcomingTile, matching: find.text('3')), findsOneWidget);
    expect(find.text('7'), findsOneWidget);
    expect(find.text('Next: schedule a meeting'), findsOneWidget);
  });

  testWidgets('T2 wide layout: sidebar with the web examples\' sections', (tester) async {
    await pumpApp(tester, const Size(1280, 900));
    expect(find.byType(NavigationBar), findsNothing);
    expect(find.text('MEETINGS'), findsOneWidget);
    expect(find.text('PEOPLE'), findsOneWidget);
    expect(find.text('SDK example · Flutter'), findsOneWidget);
    expect(find.bySemanticsLabel('Meet Hour'), findsWidgets);
    expect(find.text('Connected as dev@example.com'), findsWidgets);
  });

  testWidgets('T3 meetings list with tabs and paging', (tester) async {
    await pumpApp(tester, const Size(1280, 900));
    await tester.tap(find.widgetWithText(ListTile, 'Meetings'));
    await tester.pumpAndSettle();
    expect(find.text('Upcoming, past, missed and archived meetings.'), findsOneWidget);
    expect(find.text('Client call'), findsOneWidget);
    expect(find.text('Recurring'), findsOneWidget);
    expect(find.text('Load more (page 2 of 2)'), findsOneWidget);
    await tester.tap(find.text('Past'));
    await tester.pumpAndSettle();
    expect(api.paths, contains('/api/v1.2/meeting/completedmeetings'));
    expect(find.text('No past meetings.'), findsOneWidget);
  });

  testWidgets('T4 meeting details (organizer): tools, Archive/Delete, no Decline; delete one occurrence', (tester) async {
    await pumpApp(tester, const Size(1280, 2000));
    await tester.tap(find.widgetWithText(ListTile, 'Meetings'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Client call'));
    await tester.pumpAndSettle();
    expect(find.text('Occurrences'), findsOneWidget);
    expect(find.text('Recurring · Daily'), findsOneWidget);
    expect(find.text('Alex Morgan'), findsOneWidget);
    // Meeting tools from meeting.settings; a missing key means on.
    expect(find.text('Presentation mode'), findsOneWidget);
    expect(find.text('Off'), findsOneWidget);
    expect(find.text('On'), findsNWidgets(4));
    // The organizer archives or deletes; cancelMeeting (decline) is for invitees only.
    expect(find.widgetWithText(OutlinedButton, 'Archive'), findsOneWidget);
    expect(find.widgetWithText(OutlinedButton, 'Delete'), findsOneWidget);
    expect(find.text('Decline'), findsNothing);
    await tester.ensureVisible(find.byTooltip('Occurrence actions').first);
    await tester.tap(find.byTooltip('Occurrence actions').first);
    await tester.pumpAndSettle();
    expect(find.text('Decline this occurrence'), findsNothing);
    await tester.tap(find.text('Delete this occurrence'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Delete').last);
    await tester.pumpAndSettle();
    final i = api.paths.indexOf('/api/v1.2/meeting/delete-meeting-occurrence');
    expect(i, isNonNegative);
    expect(api.bodies[i], {'meeting_id': 'MHR111', 'occurrence_id': 1799000000});
    expect(api.paths, isNot(contains('/api/v1.2/meeting/cancelmeeting')));
  });

  testWidgets('T13 meetings list: organizer gets Archive/Delete, an invitation gets Decline (cancelMeeting)',
      (tester) async {
    await pumpApp(tester, const Size(1280, 900));
    await tester.tap(find.widgetWithText(ListTile, 'Meetings'));
    await tester.pumpAndSettle();
    // Own meeting.
    await tester.tap(find.byTooltip('Meeting actions').first);
    await tester.pumpAndSettle();
    expect(find.text('Archive'), findsOneWidget);
    expect(find.text('Delete'), findsOneWidget);
    expect(find.text('Decline'), findsNothing);
    await tester.tap(find.text('Archive'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Archive').last);
    await tester.pumpAndSettle();
    final a = api.paths.indexOf('/api/v1.2/meeting/archivemeeting');
    expect(api.bodies[a], {'id': 256, 'meeting_id': 'MHR111'});
    // Invitation.
    await tester.tap(find.byTooltip('Meeting actions').last);
    await tester.pumpAndSettle();
    expect(find.text('Archive'), findsNothing);
    expect(find.text('Delete'), findsNothing);
    await tester.tap(find.text('Decline'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Decline').last);
    await tester.pumpAndSettle();
    final c = api.paths.indexOf('/api/v1.2/meeting/cancelmeeting');
    expect(api.bodies[c], {'meeting_id': 'MHR999'});
  });

  testWidgets('T14 user details failing (e.g. no Stripe locally) still connects, with a warning', (tester) async {
    api.userDetailsFails = true;
    await pumpApp(tester, const Size(1280, 900));
    expect(find.textContaining('your account details could not be read'), findsOneWidget);
    expect(find.text('Connected as your account'), findsWidgets);
  });

  testWidgets('T5 webinars without the Webinar plan show an upgrade warning, not an error', (tester) async {
    await pumpApp(tester, const Size(1280, 900));
    await tester.tap(find.widgetWithText(ListTile, 'Webinars'));
    await tester.pumpAndSettle();
    expect(find.textContaining('Upgrade to the Webinar plan'), findsOneWidget);
  });

  testWidgets('T6 webinar role link and join with a role token', (tester) async {
    api.webinarPlan = true;
    await pumpApp(tester, const Size(1280, 900));
    await tester.tap(find.widgetWithText(ListTile, 'Webinars'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Launch'));
    await tester.pumpAndSettle();
    expect(find.text('Role links'), findsOneWidget);
    await tester.tap(find.text('Get link').first);
    await tester.pumpAndSettle();
    final i = api.paths.indexOf('/api/v1.2/webinar/token');
    expect(api.bodies[i]['role'], 'moderator');
    expect(find.text('Join as moderator'), findsOneWidget);
  });

  testWidgets('T7 contacts list and the API calls panel', (tester) async {
    await pumpApp(tester, const Size(1280, 900));
    await tester.tap(find.widgetWithText(ListTile, 'Contacts'));
    await tester.pumpAndSettle();
    expect(find.text('Taylor Brooks'), findsOneWidget);
    // Search results come from `usercontacts`.
    await tester.enterText(find.widgetWithText(TextField, 'Search contacts'), 'found');
    await tester.testTextInput.receiveAction(TextInputAction.search);
    await tester.pumpAndSettle();
    expect(find.text('Found Person'), findsOneWidget);
    await tester.ensureVisible(find.text('API calls on this page'));
    await tester.tap(find.text('API calls on this page'));
    await tester.pumpAndSettle();
    expect(find.text('Last call: contacts.searchContacts'), findsOneWidget);
  });

  testWidgets('T8 recordings from every storage in one list', (tester) async {
    await pumpApp(tester, const Size(1280, 900));
    await tester.tap(find.widgetWithText(ListTile, 'Recordings'));
    await tester.pumpAndSettle();
    expect(find.text('Test Recording'), findsOneWidget);
    expect(find.text('Default storage'), findsOneWidget);
  });

  testWidgets('T9 not connected: screens ask to connect first', (tester) async {
    SharedPreferences.setMockInitialValues({});
    await pumpApp(tester, const Size(1280, 900));
    expect(find.text('Not connected'), findsWidgets);
    await tester.tap(find.widgetWithText(ListTile, 'Meetings'));
    await tester.pumpAndSettle();
    expect(find.textContaining('Connect to your token backend'), findsOneWidget);
    expect(api.paths, isEmpty);
  });

  test('T10 token backend: no access_token is an error', () async {
    final backend = TokenBackend('http://backend.test/api',
        httpClient: MockClient((_) async => http.Response('{"ok":true}', 200)));
    expect(backend.fetchAccessToken(), throwsA(isA<TokenBackendException>()));
  });

  test('T11 token backend: backend errors carry its message', () async {
    final backend = TokenBackend('http://backend.test/api',
        httpClient: MockClient((_) async => http.Response('{"message":"Bad credentials"}', 500)));
    await expectLater(
        backend.fetchAccessToken(),
        throwsA(predicate((e) => e is TokenBackendException && e.message.contains('Bad credentials'))));
  });

  test('T12 listFrom finds lists at the top level and under data', () {
    expect(listFrom({'meetings': [{'a': 1}]}, ['meetings']), hasLength(1));
    expect(listFrom({'data': {'contacts': [{'a': 1}, {'b': 2}]}}, ['contacts']), hasLength(2));
    expect(listFrom({'nothing': true}, ['meetings']), isEmpty);
  });

  group('webinar details tabs', () {
    Future<void> openWebinar(WidgetTester tester) async {
      api.webinarPlan = true;
      await pumpApp(tester, const Size(1280, 1400));
      await tester.tap(find.widgetWithText(ListTile, 'Webinars'));
      await tester.pumpAndSettle();
      await tester.tap(find.text('Launch'));
      await tester.pumpAndSettle();
    }

    Future<void> openTab(WidgetTester tester, String label) async {
      await tester.tap(find.widgetWithText(TextButton, label).first);
      await tester.pumpAndSettle();
    }

    Future<void> tapText(WidgetTester tester, String text) async {
      await tester.ensureVisible(find.text(text).last);
      await tester.pumpAndSettle();
      await tester.tap(find.text(text).last);
      await tester.pumpAndSettle();
    }

    Map<String, dynamic> bodyOf(String path) => api.bodies[api.paths.lastIndexOf(path)];

    testWidgets('T15 schedule form sends registration mode, capacity and notify', (tester) async {
      api.webinarPlan = true;
      await pumpApp(tester, const Size(1280, 1400));
      await tester.tap(find.widgetWithText(ListTile, 'Webinars'));
      await tester.pumpAndSettle();
      await tester.tap(find.byTooltip('Schedule a webinar'));
      await tester.pumpAndSettle();
      await tester.enterText(find.widgetWithText(TextField, 'Title'), 'Launch day');
      await tester.tap(find.text('No registration'));
      await tester.pumpAndSettle();
      await tester.tap(find.text('Meet Hour landing page').last);
      await tester.pumpAndSettle();
      await tester.enterText(find.widgetWithText(TextField, 'Capacity (seats)'), '250');
      await tapText(tester, 'Notify people');
      await tester.tap(find.text('Schedule').last);
      await tester.pumpAndSettle();
      final body = bodyOf('/api/v1.2/webinar/schedule');
      expect(body['topic'], 'Launch day');
      expect(body['registration'], {'mode': 'page', 'capacity': 250});
      expect(body['notify'], true);
    });

    testWidgets('T16 Registration tab loads the settings and saves them (price in major units)', (tester) async {
      await openWebinar(tester);
      await openTab(tester, 'Registration');
      expect(api.paths, contains('/api/v1.2/webinar/registration/view'));
      expect(find.text('Meet Hour landing page'), findsOneWidget);
      String fieldText(String label) => tester.widget<TextField>(find.widgetWithText(TextField, label)).controller!.text;
      expect(fieldText('Capacity (seats)'), '100');
      expect(fieldText('Price'), '19.99');
      expect(find.text('Your team size?'), findsOneWidget);
      await tapText(tester, '15 minutes before');
      await tapText(tester, 'Save registration');
      final body = bodyOf('/api/v1.2/webinar/registration/update');
      expect(api.contentTypes[api.paths.lastIndexOf('/api/v1.2/webinar/registration/update')], contains('json'));
      expect(body['mode'], 'page');
      expect(body['capacity'], 100);
      expect(body['price'], {'amount': 19.99, 'currency': 'usd'});
      expect(body['fields'], {'phone': 'optional', 'org': 'required', 'job_title': 'off', 'country': 'off'});
      expect(body['reminders'], [15, 60]);
      expect(body['highlights'], ['Roadmap', 'Live Q&A']);
      expect(body.containsKey('banner'), isFalse);
      expect(find.text('Registration saved.'), findsOneWidget);
    });

    testWidgets('T17 Registrants tab: view join link, resend, import, export, bulk delete', (tester) async {
      await openWebinar(tester);
      await openTab(tester, 'Registrants');
      expect(find.text('Priya Shah'), findsOneWidget);
      expect(find.text('Omar Khan'), findsOneWidget);

      await tester.tap(find.byTooltip('Registrant actions').first);
      await tester.pumpAndSettle();
      await tester.tap(find.text('View and join link'));
      await tester.pumpAndSettle();
      expect(find.text('https://meethour.io/MHR222?rt=11'), findsOneWidget);
      await tester.tap(find.text('Close'));
      await tester.pumpAndSettle();

      await tester.tap(find.byTooltip('Registrant actions').first);
      await tester.pumpAndSettle();
      await tester.tap(find.text('Resend e-mail'));
      await tester.pumpAndSettle();
      expect(bodyOf('/api/v1.2/webinar/registrants/resend')['registrant_id'], 11);

      await tester.tap(find.text('Import'));
      await tester.pumpAndSettle();
      await tester.enterText(find.byType(TextField).first, 'first,last,email\nAna,Ruiz,ana@example.com\nlee@example.com');
      await tester.tap(find.text('Import').last);
      await tester.pumpAndSettle();
      expect(bodyOf('/api/v1.2/webinar/registrants/import')['registrants'], [
        {'email': 'ana@example.com', 'first_name': 'Ana', 'last_name': 'Ruiz'},
        {'email': 'lee@example.com', 'first_name': 'lee'},
      ]);
      expect(find.text('Import finished'), findsOneWidget);
      expect(find.text('bad@: Invalid e-mail'), findsOneWidget);
      await tester.tap(find.text('Close'));
      await tester.pumpAndSettle();

      await tester.tap(find.text('Export CSV'));
      await tester.pumpAndSettle();
      expect(find.textContaining('Priya,Shah,priya@example.com'), findsOneWidget);
      await tester.tap(find.text('Close'));
      await tester.pumpAndSettle();

      await tester.tap(find.byType(Checkbox).at(0));
      await tester.tap(find.byType(Checkbox).at(1));
      await tester.pumpAndSettle();
      await tester.tap(find.text('Delete 2'));
      await tester.pumpAndSettle();
      await tester.tap(find.text('Delete').last);
      await tester.pumpAndSettle();
      expect(bodyOf('/api/v1.2/webinar/registrants/delete')['registrant_ids'], [11, 12]);
      expect(find.text('No registrants yet.'), findsOneWidget);
    });

    testWidgets('T18 Payments tab shows amounts in the currency and the status', (tester) async {
      await openWebinar(tester);
      await openTab(tester, 'Payments');
      expect(find.text('Priya Shah'), findsOneWidget);
      expect(find.text('19.99 USD'), findsNWidgets(2));
      expect(find.text('paid'), findsOneWidget);
      expect(find.text('refunded'), findsOneWidget);
    });

    testWidgets('T19 People tab: add, change role, remove', (tester) async {
      await openWebinar(tester);
      await openTab(tester, 'People');
      expect(find.text('Sam Lee'), findsOneWidget);
      await tester.enterText(find.widgetWithText(TextField, 'Name'), 'Kim Park');
      await tester.enterText(find.widgetWithText(TextField, 'E-mail (optional)'), 'kim@example.com');
      await tapText(tester, 'Add person');
      final add = bodyOf('/api/v1.2/webinar/participants/add');
      expect(add['name'], 'Kim Park');
      expect(add['role'], 'panelist');
      expect(add['initial_destination'], 'main');
      expect(add['notify'], true);
      expect(find.text('Kim Park'), findsOneWidget);

      // Sam's role menu is the second role dropdown (the first is the add form's).
      await tester.tap(find.byType(DropdownButton<String>).at(2));
      await tester.pumpAndSettle();
      await tester.tap(find.text('presenter').last);
      await tester.pumpAndSettle();
      expect(bodyOf('/api/v1.2/webinar/participants/update'), {'room': 'MHR222', 'participant_id': 'p1', 'role': 'presenter'});

      await tester.tap(find.byTooltip('Remove Sam Lee'));
      await tester.pumpAndSettle();
      await tester.tap(find.text('Remove').last);
      await tester.pumpAndSettle();
      expect(bodyOf('/api/v1.2/webinar/participants/remove')['participant_id'], 'p1');
      expect(find.text('Sam Lee'), findsNothing);
    });

    testWidgets('T20 People tab on a server without the participants API: info notice, not an error', (tester) async {
      api.participantsDeployed = false;
      await openWebinar(tester);
      await openTab(tester, 'People');
      expect(find.textContaining("isn't available on this Meet Hour server yet"), findsOneWidget);
      expect(find.text('Not Found'), findsNothing);
    });
  });

  group('account, content and developer pages', () {
    Future<void> open(WidgetTester tester, String label) async {
      await pumpApp(tester, const Size(1280, 1400));
      await tester.tap(find.widgetWithText(ListTile, label));
      await tester.pumpAndSettle();
    }

    Future<void> tapText(WidgetTester tester, String text) async {
      await tester.ensureVisible(find.text(text).last);
      await tester.pumpAndSettle();
      await tester.tap(find.text(text).last);
      await tester.pumpAndSettle();
    }

    Map<String, dynamic> bodyOf(String path) => api.bodies[api.paths.lastIndexOf(path)];

    testWidgets('T21 Hosts: list, permissions saved as 1/0, add from contacts with the subscription ID, remove',
        (tester) async {
      await open(tester, 'Hosts');
      expect(find.text('Alex Morgan'), findsOneWidget);
      await tapText(tester, 'Permissions');
      expect(bodyOf('/api/v1.2/customer/gethostpermissions')['host_id'], 8);
      await tapText(tester, 'See all contacts');
      await tapText(tester, 'Save permissions');
      final saved = bodyOf('/api/v1.2/customer/savehostpermissions');
      expect(saved['host_id'], 8);
      expect(saved['create_contact'], 1);
      expect(saved['get_all_contacts'], 1);
      expect(saved['get_all_invoices'], 0);
      await tapText(tester, 'Add host');
      expect(bodyOf('/api/v1.2/customer/addhost'), {'subscription_id': 77, 'usercontact_id': 51});
      expect(find.text('Taylor Brooks'), findsWidgets);
      await tester.tap(find.byTooltip('Remove Alex Morgan'));
      await tester.pumpAndSettle();
      await tester.tap(find.text('Remove').last);
      await tester.pumpAndSettle();
      expect(bodyOf('/api/v1.2/customer/deletehost')['host_id'], 8);
    });

    testWidgets('T22 Transcriptions: quota tiles, list, transcript viewer', (tester) async {
      await open(tester, 'Transcriptions');
      expect(find.text('588'), findsOneWidget);
      expect(find.text('600'), findsOneWidget);
      await tapText(tester, 'View');
      expect(bodyOf('/api/v1.2/customer/viewtranscription')['transcription_id'], 5);
      expect(find.text('Hello everyone.'), findsOneWidget);
    });

    testWidgets('T23 Analytics: usage for the date range, meetings, feedback, v1.2/v1.3 details', (tester) async {
      await open(tester, 'Analytics');
      final usage = bodyOf('/api/v1.2/customer/usage_analytics');
      expect(usage['from_date'], matches(RegExp(r'^\d{4}-\d{2}-\d{2}$')));
      expect(find.text('620'), findsOneWidget);
      expect(find.text('Great audio'), findsOneWidget);
      await tapText(tester, 'Details');
      expect(bodyOf('/api/v1.2/customer/meeting_analytics')['meeting_id'], 'MHR111');
      expect(find.text('v1.3 meeting_analytics'), findsOneWidget);
    });

    testWidgets('T24 Subscription: plan card, features, licence change only after a confirm, switch', (tester) async {
      await open(tester, 'Subscription');
      expect(find.text('Developer'), findsWidgets);
      expect(find.text('recording'), findsOneWidget);
      await tester.enterText(find.widgetWithText(TextField, 'Licence quantity'), '5');
      await tapText(tester, 'Update');
      expect(find.text('Change the licence quantity?'), findsOneWidget);
      expect(api.paths, isNot(contains('/api/v1.2/subscription/updateLicenceQty')));
      await tester.tap(find.text('Yes, go ahead'));
      await tester.pumpAndSettle();
      expect(bodyOf('/api/v1.2/subscription/updateLicenceQty'), {'qty': 5});
      await tapText(tester, 'Cancel subscription');
      await tester.tap(find.text('Cancel').last);
      await tester.pumpAndSettle();
      expect(api.paths, isNot(contains('/api/v1.2/subscription/cancelSubscription')));
    });

    testWidgets('T25 Notifications: unread badge, mark one read, mark all read, settings', (tester) async {
      await open(tester, 'Notifications');
      expect(find.text('1 unread'), findsOneWidget);
      await tapText(tester, 'Mark read');
      expect(bodyOf('/api/v1.2/customer/notification_centre/read'), {'ids': [1], 'all': 0});
      expect(find.text('1 unread'), findsNothing);
      await tapText(tester, 'SMS notifications');
      await tapText(tester, 'Save settings');
      expect(bodyOf('/api/v1.2/customer/notifications'),
          {'email_notification': 1, 'push_notification': 1, 'sms_notification': 1, 'participant_notify_email': 1});
    });

    testWidgets('T26 Webhooks: receiver URL from the backend origin and the stored events', (tester) async {
      await open(tester, 'Webhooks');
      expect(find.text('http://backend.test/webhooks/meethour'), findsOneWidget);
      expect(api.paths, contains('/api/webhooks/events'));
      expect(find.text('meeting.started'), findsOneWidget);
      expect(find.text('invalid'), findsOneWidget);
    });

    testWidgets('T27 API Explorer: prefilled body, call by name, response with status', (tester) async {
      await open(tester, 'API Explorer');
      expect(find.text('POST /api/v1.2/meeting/upcomingmeetings'), findsOneWidget);
      await tapText(tester, 'Send');
      expect(api.paths.last, '/api/v1.2/meeting/upcomingmeetings');
      expect(find.text('200'), findsOneWidget);
      expect(find.textContaining('Client call'), findsWidgets);
    });
  });

  testWidgets('T28 phone: the More sheet scrolls to every page (API Explorer is the last)', (tester) async {
    await pumpApp(tester, const Size(390, 760));
    await tester.tap(find.text('More'));
    await tester.pumpAndSettle();
    expect(find.text('PEOPLE'), findsOneWidget);
    await tester.scrollUntilVisible(find.text('API Explorer'), 200,
        scrollable: find.descendant(of: find.byType(BottomSheet), matching: find.byType(Scrollable)));
    // The list builds a little past its edge, so bring the entry fully on screen before tapping it.
    await tester.ensureVisible(find.text('API Explorer'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('API Explorer'));
    await tester.pumpAndSettle();
    expect(find.text('Call any endpoint and see the raw request and response.'), findsOneWidget);
  });
}
