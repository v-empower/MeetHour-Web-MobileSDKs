<?php

namespace MeetHour\Example\Tests;

use MeetHour\Example\Api;
use MeetHour\Example\App;
use MeetHour\Example\Config;
use MeetHour\Example\Request;
use MeetHour\Example\Response;
use MeetHour\Example\Testing\FakeClient;
use PHPUnit\Framework\TestCase;

/**
 * The Webinars page: tabs render from the SDK's answers and each form calls the right SDK method. The SDK is
 * replaced by FakeClient, so no request leaves the test.
 */
final class WebinarPagesTest extends TestCase
{
    /** @var ArrayStore */
    private $store;

    protected function setUp(): void
    {
        FakeClient::reset();
        Api::$clientFactory = function () {
            return new FakeClient();
        };
        $this->store = new ArrayStore();
        $this->store->set('access_token', 'test-token');
        $this->store->set('user_id', 1);
    }

    protected function tearDown(): void
    {
        Api::$clientFactory = null;
    }

    /**
     * @param array<string, mixed> $query
     * @param array<string, mixed> $post
     */
    private function request(string $method, string $page, array $query = [], array $post = [], array $files = []): Response
    {
        $app = new App(new Config([]), $this->store, 'Test', sys_get_temp_dir() . '/mh-test', function (string $p, array $q = []): string {
            return '/' . $p . ($q !== [] ? '?' . http_build_query($q) : '');
        }, null, '/assets', 'http://localhost');

        return $app->handle($page, new Request($method, $query, $post, $files));
    }

    public function testEveryPageOpensWithoutCredentials(): void
    {
        Api::$clientFactory = null;
        $this->store = new ArrayStore();
        $this->store->set('auto_connect_tried', true);
        foreach (['home', 'settings', 'meetings', 'schedule', 'join', 'contacts', 'hosts', 'recordings', 'transcriptions',
            'analytics', 'webinars', 'subscription', 'notifications', 'webhooks', 'explorer'] as $page) {
            $res = $this->request('GET', $page);
            $this->assertSame(200, $res->status, $page);
            $this->assertStringContainsString('Not connected', $res->body, $page);
        }
    }

    public function testScheduleFormHasRegistrationAndNotify(): void
    {
        $body = $this->request('GET', 'webinars')->body;
        $this->assertStringContainsString('name="registration_mode"', $body);
        $this->assertStringContainsString('name="capacity"', $body);
        $this->assertStringContainsString('name="notify"', $body);
    }

    public function testScheduleSendsRegistrationAndNotify(): void
    {
        FakeClient::$responses['webinars.scheduleWebinar'] = ['success' => true, 'room' => 'MH42'];
        $res = $this->request('POST', 'webinars', [], ['title' => 'Launch', 'start' => '2027-01-05T15:00', 'end' => '2027-01-05T16:00',
            'timezone' => 'UTC', 'visitors' => '1', 'registration_mode' => 'page', 'capacity' => '100', 'notify' => '1']);
        $sent = FakeClient::lastCall('webinars.scheduleWebinar');
        $this->assertSame(['mode' => 'page', 'capacity' => 100], $sent['registration']);
        $this->assertSame(1, $sent['notify']);
        $this->assertSame(['visitors' => true], $sent['setup']);
        $this->assertSame('/webinars?webinar=MH42', $res->headers['Location']);
    }

    /** @return array<string, array{0: string, 1: string, 2: string}> */
    public static function tabs(): array
    {
        return [
            'overview' => ['overview', 'webinars.webinarToken', 'Role links'],
            'registration' => ['registration', 'webinars.viewRegistration', 'Save registration'],
            'registrants' => ['registrants', 'webinars.listRegistrants', 'Export CSV'],
            'payments' => ['payments', 'webinars.listWebinarPayments', 'USD 19.99'],
            'people' => ['people', 'webinars.listParticipants', 'Add a person'],
        ];
    }

    /**
     * @dataProvider tabs
     */
    #[\PHPUnit\Framework\Attributes\DataProvider('tabs')]
    public function testTabRenders(string $tab, string $method, string $text): void
    {
        FakeClient::$responses = [
            'webinars.webinarToken' => ['success' => true, 'joinURL' => 'https://meethour.io/MH42?pcode=x'],
            'webinars.viewRegistration' => ['success' => true, 'registration' => ['mode' => 'page', 'capacity' => 50, 'fields' => ['phone' => 'required'], 'reminders' => [60]]],
            'webinars.listRegistrants' => ['success' => true, 'registrants' => [['id' => 7, 'first_name' => 'Pat', 'email' => 'pat@example.com']]],
            'webinars.listWebinarPayments' => ['success' => true, 'payments' => [['name' => 'Pat', 'email' => 'pat@example.com', 'amount' => 1999, 'currency' => 'usd', 'gateway' => 'stripe', 'status' => 'paid']]],
            'webinars.listParticipants' => ['success' => true, 'participants' => [['id' => 'host', 'name' => 'Host', 'role' => 'moderator'], ['id' => 'p1', 'name' => 'Pat', 'role' => 'panelist', 'initialDestination' => 'backstage']]],
        ];
        $res = $this->request('GET', 'webinars', ['webinar' => 'MH42', 'tab' => $tab]);
        $this->assertSame(200, $res->status);
        $this->assertNotNull(FakeClient::lastCall($method), $method . ' was not called');
        $this->assertStringContainsString('class="mh-tabs"', $res->body);
        $this->assertStringContainsString($text, $res->body);
        foreach (['Overview', 'Registration', 'Registrants', 'Payments', 'People'] as $label) {
            $this->assertStringContainsString('>' . $label . '</a>', $res->body);
        }
    }

    public function testPeopleTabShowsInfoWhenTheApiHasNoParticipantsEndpoints(): void
    {
        FakeClient::$responses['webinars.listParticipants'] = 404;
        $body = $this->request('GET', 'webinars', ['webinar' => 'MH42', 'tab' => 'people'])->body;
        $this->assertStringContainsString('mh-alert mh-alert-info', $body);
        $this->assertStringNotContainsString('mh-alert-danger', $body);
    }

    /** @return array<string, array{0: string, 1: array<string, mixed>, 2: string, 3: array<string, mixed>}> */
    public static function forms(): array
    {
        return [
            'registration' => ['registration', ['action' => 'registration', 'mode' => 'page', 'capacity' => '80', 'field_phone' => 'required', 'reminders' => ['1440', '15'], 'paid' => '1', 'price_amount' => '19.99', 'price_currency' => 'USD', 'highlights' => "One\nTwo", 'questions' => [['label' => 'Team size', 'type' => 'number']]],
                'webinars.updateRegistration', ['room' => 'MH42', 'mode' => 'page', 'capacity' => 80, 'reminders' => [1440, 15], 'price' => ['amount' => 19.99, 'currency' => 'usd'], 'highlights' => ['One', 'Two']]],
            'add registrant' => ['registrants', ['action' => 'registrant', 'email' => 'a@example.com', 'first_name' => 'A'], 'webinars.createRegistrant', ['room' => 'MH42', 'email' => 'a@example.com']],
            'resend' => ['registrants', ['action' => 'resend', 'registrant_id' => '7'], 'webinars.resendRegistrantEmail', ['room' => 'MH42', 'registrant_id' => 7]],
            'delete one' => ['registrants', ['action' => 'delete_registrants', 'registrant_id' => '7'], 'webinars.deleteRegistrants', ['room' => 'MH42', 'registrant_id' => 7]],
            'bulk delete' => ['registrants', ['action' => 'delete_registrants', 'registrant_ids' => ['7', '8']], 'webinars.deleteRegistrants', ['room' => 'MH42', 'registrant_ids' => [7, 8]]],
            'import paste' => ['registrants', ['action' => 'import', 'paste' => "email,first_name\nb@example.com,B", 'contact_group_id' => '3'], 'webinars.importRegistrants', ['room' => 'MH42', 'registrants' => [['email' => 'b@example.com', 'first_name' => 'B']], 'contact_group_id' => 3]],
            'add person' => ['people', ['action' => 'add_person', 'name' => 'Pat', 'email' => 'pat@example.com', 'role' => 'panelist', 'initial_destination' => 'backstage', 'notify' => '1'], 'webinars.addParticipant', ['room' => 'MH42', 'name' => 'Pat', 'role' => 'panelist', 'initial_destination' => 'backstage', 'notify' => 1]],
            'change person' => ['people', ['action' => 'update_person', 'participant_id' => 'p1', 'role' => 'presenter', 'initial_destination' => 'main'], 'webinars.updateParticipant', ['room' => 'MH42', 'participant_id' => 'p1', 'role' => 'presenter', 'initial_destination' => 'main']],
            'remove person' => ['people', ['action' => 'remove_person', 'participant_id' => 'p1', 'notify' => '1'], 'webinars.removeParticipant', ['room' => 'MH42', 'participant_id' => 'p1', 'notify' => 1]],
            'delete webinar' => ['overview', ['action' => 'delete'], 'webinars.deleteWebinar', ['room' => 'MH42']],
        ];
    }

    /**
     * @dataProvider forms
     * @param array<string, mixed> $post
     * @param array<string, mixed> $expected
     */
    #[\PHPUnit\Framework\Attributes\DataProvider('forms')]
    public function testFormCallsTheSdkMethod(string $tab, array $post, string $method, array $expected): void
    {
        $res = $this->request('POST', 'webinars', ['webinar' => 'MH42', 'tab' => $tab], $post);
        $this->assertSame(303, $res->status);
        $sent = FakeClient::lastCall($method);
        $this->assertNotNull($sent, $method . ' was not called');
        foreach ($expected as $key => $value) {
            $this->assertSame($value, $sent[$key], $method . ' ' . $key);
        }
    }

    public function testExportDownloadsCsv(): void
    {
        FakeClient::$responses['webinars.exportRegistrants'] = "email,first_name\npat@example.com,Pat\n";
        $res = $this->request('GET', 'webinars', ['webinar' => 'MH42', 'tab' => 'registrants', 'export' => '1']);
        $this->assertSame('text/csv; charset=utf-8', $res->headers['Content-Type']);
        $this->assertStringContainsString('filename="registrants-MH42.csv"', $res->headers['Content-Disposition']);
        $this->assertStringContainsString('pat@example.com', $res->body);
    }

    public function testBannerIsSentAsAnSdkUpload(): void
    {
        $tmp = tempnam(sys_get_temp_dir(), 'mh');
        file_put_contents($tmp, 'png-bytes');
        $files = ['banner' => ['name' => 'banner.png', 'type' => 'image/png', 'tmp_name' => $tmp, 'error' => UPLOAD_ERR_OK, 'size' => 9]];
        $this->request('POST', 'webinars', ['webinar' => 'MH42', 'tab' => 'registration'], ['action' => 'registration', 'mode' => 'page'], $files);
        $sent = FakeClient::lastCall('webinars.updateRegistration');
        $this->assertInstanceOf(\MeetHourApp\Client\Upload::class, $sent['banner']);
        $this->assertSame('banner.png', $sent['banner']->getFilename());
        unlink($tmp);
    }
}
