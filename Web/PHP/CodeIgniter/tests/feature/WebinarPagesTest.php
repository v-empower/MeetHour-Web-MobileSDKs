<?php

use CodeIgniter\Test\CIUnitTestCase;
use CodeIgniter\Test\FeatureTestTrait;
use MeetHour\Example\Api;
use MeetHour\Example\Testing\FakeClient;

/**
 * The Webinars page: tabs render from the SDK's answers and each form calls the right SDK method. The SDK is
 * replaced by FakeClient, so no request leaves the test.
 *
 * @internal
 */
final class WebinarPagesTest extends CIUnitTestCase
{
    use FeatureTestTrait;

    protected function setUp(): void
    {
        parent::setUp();
        FakeClient::reset();
        Api::$clientFactory = static fn () => new FakeClient();
        $this->withSession(['meethour' => ['access_token' => 'test-token', 'user_id' => 1, 'auto_connect_tried' => true]]);
    }

    protected function tearDown(): void
    {
        Api::$clientFactory = null;
        parent::tearDown();
    }

    /** POST with the CSRF token the CSRF filter expects. */
    private function postForm(string $uri, array $data)
    {
        $security = service('security');
        $_COOKIE[config('Cookie')->prefix . config('Security')->cookieName] = $security->getHash();

        return $this->post($uri, $data + [$security->getTokenName() => $security->getHash()]);
    }

    public function testScheduleFormHasRegistrationAndNotify(): void
    {
        $res = $this->get('webinars');
        $res->assertOK();
        foreach (['name="registration_mode"', 'name="capacity"', 'name="notify"'] as $field) {
            $this->assertStringContainsString($field, $res->getBody());
        }
    }

    public function testScheduleSendsRegistrationAndNotify(): void
    {
        FakeClient::$responses['webinars.scheduleWebinar'] = ['success' => true, 'room' => 'MH42'];
        $this->postForm('webinars', ['title' => 'Launch', 'start' => '2027-01-05T15:00', 'end' => '2027-01-05T16:00', 'timezone' => 'UTC',
            'visitors' => '1', 'registration_mode' => 'page', 'capacity' => '100', 'notify' => '1']);
        $sent = FakeClient::lastCall('webinars.scheduleWebinar');
        $this->assertNotNull($sent);
        $this->assertSame(['mode' => 'page', 'capacity' => 100], $sent['registration']);
        $this->assertSame(1, $sent['notify']);
    }

    /** Each tab calls its SDK method and renders inside the five tabs. */
    public function testTabsRender(): void
    {
        FakeClient::$responses = [
            'webinars.webinarToken' => ['success' => true, 'joinURL' => 'https://meethour.io/MH42?pcode=x'],
            'webinars.viewRegistration' => ['success' => true, 'registration' => ['mode' => 'page', 'capacity' => 50]],
            'webinars.listRegistrants' => ['success' => true, 'registrants' => [['id' => 7, 'first_name' => 'Pat', 'email' => 'pat@example.com']]],
            'webinars.listWebinarPayments' => ['success' => true, 'payments' => [['name' => 'Pat', 'amount' => 1999, 'currency' => 'usd', 'gateway' => 'stripe', 'status' => 'paid']]],
            'webinars.listParticipants' => ['success' => true, 'participants' => [['id' => 'host', 'name' => 'Host', 'role' => 'moderator'], ['id' => 'p1', 'name' => 'Pat', 'role' => 'panelist']]],
        ];
        $tabs = [
            'overview' => ['webinars.webinarToken', 'Role links'],
            'registration' => ['webinars.viewRegistration', 'Save registration'],
            'registrants' => ['webinars.listRegistrants', 'Export CSV'],
            'payments' => ['webinars.listWebinarPayments', 'USD 19.99'],
            'people' => ['webinars.listParticipants', 'Add a person'],
        ];
        foreach ($tabs as $tab => [$method, $text]) {
            $res = $this->get('webinars?webinar=MH42&tab=' . $tab);
            $res->assertOK();
            $body = $res->getBody();
            $this->assertStringContainsString('class="mh-tabs"', $body, $tab);
            $this->assertStringContainsString($text, $body, $tab);
            $this->assertNotNull(FakeClient::lastCall($method), $method . ' was not called');
        }
    }

    public function testPeopleTabShowsInfoWhenTheApiHasNoParticipantsEndpoints(): void
    {
        FakeClient::$responses['webinars.listParticipants'] = 404;
        $body = $this->get('webinars?webinar=MH42&tab=people')->getBody();
        $this->assertStringContainsString('mh-alert mh-alert-info', $body);
        $this->assertStringNotContainsString('mh-alert-danger', $body);
    }

    public function testFormsCallTheSdkMethods(): void
    {
        $forms = [
            ['registration', ['action' => 'registration', 'mode' => 'page', 'capacity' => '80', 'reminders' => ['1440', '15']], 'webinars.updateRegistration', ['mode' => 'page', 'capacity' => 80, 'reminders' => [1440, 15]]],
            ['registrants', ['action' => 'registrant', 'email' => 'a@example.com', 'first_name' => 'A'], 'webinars.createRegistrant', ['email' => 'a@example.com']],
            ['registrants', ['action' => 'resend', 'registrant_id' => '7'], 'webinars.resendRegistrantEmail', ['registrant_id' => 7]],
            ['registrants', ['action' => 'delete_registrants', 'registrant_ids' => ['7', '8']], 'webinars.deleteRegistrants', ['registrant_ids' => [7, 8]]],
            ['registrants', ['action' => 'import', 'paste' => "email,first_name\nb@example.com,B"], 'webinars.importRegistrants', ['registrants' => [['email' => 'b@example.com', 'first_name' => 'B']]]],
            ['people', ['action' => 'add_person', 'name' => 'Pat', 'role' => 'panelist', 'initial_destination' => 'backstage', 'notify' => '1'], 'webinars.addParticipant', ['role' => 'panelist', 'initial_destination' => 'backstage']],
            ['people', ['action' => 'update_person', 'participant_id' => 'p1', 'role' => 'presenter'], 'webinars.updateParticipant', ['participant_id' => 'p1', 'role' => 'presenter']],
            ['people', ['action' => 'remove_person', 'participant_id' => 'p1'], 'webinars.removeParticipant', ['participant_id' => 'p1']],
        ];
        foreach ($forms as [$tab, $post, $method, $expected]) {
            $this->postForm('webinars?webinar=MH42&tab=' . $tab, $post);
            $sent = FakeClient::lastCall($method);
            $this->assertNotNull($sent, $method . ' was not called');
            $this->assertSame('MH42', $sent['room'], $method);
            foreach ($expected as $key => $value) {
                $this->assertSame($value, $sent[$key], $method . ' ' . $key);
            }
        }
    }

    public function testExportDownloadsCsv(): void
    {
        FakeClient::$responses['webinars.exportRegistrants'] = "email,first_name\npat@example.com,Pat\n";
        $res = $this->get('webinars?webinar=MH42&tab=registrants&export=1');
        $res->assertOK();
        $this->assertStringStartsWith('text/csv', $res->response()->getHeaderLine('Content-Type'));
        $this->assertStringContainsString('filename="registrants-MH42.csv"', $res->response()->getHeaderLine('Content-Disposition'));
        $this->assertStringContainsString('pat@example.com', $res->getBody());
    }
}
