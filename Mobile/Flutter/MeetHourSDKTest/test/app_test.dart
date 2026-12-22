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
}
