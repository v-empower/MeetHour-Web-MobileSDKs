<?php

namespace Tests\Feature;

use Illuminate\Http\UploadedFile;
use MeetHour\Example\Api;
use MeetHour\Example\Testing\FakeClient;
use PHPUnit\Framework\Attributes\DataProvider;
use Tests\TestCase;

/**
 * The Webinars page: tabs render from the SDK's answers and each form calls the right SDK method. The SDK is
 * replaced by FakeClient, so no request leaves the test.
 */
class WebinarPagesTest extends TestCase
{
    protected function setUp(): void
    {
        parent::setUp();
        FakeClient::reset();
        Api::$clientFactory = fn () => new FakeClient();
        $this->withSession(['meethour.access_token' => 'test-token', 'meethour.user_id' => 1, 'meethour.auto_connect_tried' => true]);
    }

    protected function tearDown(): void
    {
        Api::$clientFactory = null;
        parent::tearDown();
    }

    public function test_schedule_form_has_registration_and_notify(): void
    {
        $this->get('/webinars')->assertOk()
            ->assertSee('name="registration_mode"', false)->assertSee('name="capacity"', false)->assertSee('name="notify"', false);
    }

    public function test_schedule_sends_registration_and_notify(): void
    {
        FakeClient::$responses['webinars.scheduleWebinar'] = ['success' => true, 'room' => 'MH42'];
        $this->post('/webinars', ['title' => 'Launch', 'start' => '2027-01-05T15:00', 'end' => '2027-01-05T16:00', 'timezone' => 'UTC',
            'visitors' => '1', 'registration_mode' => 'page', 'capacity' => '100', 'notify' => '1'])
            ->assertRedirect(url('/webinars') . '?webinar=MH42');
        $sent = FakeClient::lastCall('webinars.scheduleWebinar');
        $this->assertSame(['mode' => 'page', 'capacity' => 100], $sent['registration']);
        $this->assertSame(1, $sent['notify']);
    }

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

    #[DataProvider('tabs')]
    public function test_tab_renders(string $tab, string $method, string $text): void
    {
        FakeClient::$responses = [
            'webinars.webinarToken' => ['success' => true, 'joinURL' => 'https://meethour.io/MH42?pcode=x'],
            'webinars.viewRegistration' => ['success' => true, 'registration' => ['mode' => 'page', 'capacity' => 50]],
            'webinars.listRegistrants' => ['success' => true, 'registrants' => [['id' => 7, 'first_name' => 'Pat', 'email' => 'pat@example.com']]],
            'webinars.listWebinarPayments' => ['success' => true, 'payments' => [['name' => 'Pat', 'amount' => 1999, 'currency' => 'usd', 'gateway' => 'stripe', 'status' => 'paid']]],
            'webinars.listParticipants' => ['success' => true, 'participants' => [['id' => 'host', 'name' => 'Host', 'role' => 'moderator'], ['id' => 'p1', 'name' => 'Pat', 'role' => 'panelist']]],
        ];
        $res = $this->get('/webinars?webinar=MH42&tab=' . $tab)->assertOk()->assertSee('class="mh-tabs"', false)->assertSee($text, false);
        foreach (['Overview', 'Registration', 'Registrants', 'Payments', 'People'] as $label) {
            $res->assertSee('>' . $label . '</a>', false);
        }
        $this->assertNotNull(FakeClient::lastCall($method), $method . ' was not called');
    }

    public function test_people_tab_shows_info_when_the_api_has_no_participants_endpoints(): void
    {
        FakeClient::$responses['webinars.listParticipants'] = 404;
        $this->get('/webinars?webinar=MH42&tab=people')->assertOk()
            ->assertSee('mh-alert mh-alert-info', false)->assertDontSee('mh-alert-danger', false);
    }

    public static function forms(): array
    {
        return [
            'registration' => ['registration', ['action' => 'registration', 'mode' => 'page', 'capacity' => '80', 'reminders' => ['1440', '15'], 'paid' => '1', 'price_amount' => '19.99', 'price_currency' => 'USD'],
                'webinars.updateRegistration', ['room' => 'MH42', 'mode' => 'page', 'capacity' => 80, 'reminders' => [1440, 15], 'price' => ['amount' => 19.99, 'currency' => 'usd']]],
            'add registrant' => ['registrants', ['action' => 'registrant', 'email' => 'a@example.com', 'first_name' => 'A'], 'webinars.createRegistrant', ['room' => 'MH42', 'email' => 'a@example.com']],
            'resend' => ['registrants', ['action' => 'resend', 'registrant_id' => '7'], 'webinars.resendRegistrantEmail', ['registrant_id' => 7]],
            'bulk delete' => ['registrants', ['action' => 'delete_registrants', 'registrant_ids' => ['7', '8']], 'webinars.deleteRegistrants', ['registrant_ids' => [7, 8]]],
            'import' => ['registrants', ['action' => 'import', 'paste' => "email,first_name\nb@example.com,B"], 'webinars.importRegistrants', ['registrants' => [['email' => 'b@example.com', 'first_name' => 'B']]]],
            'add person' => ['people', ['action' => 'add_person', 'name' => 'Pat', 'role' => 'panelist', 'initial_destination' => 'backstage', 'notify' => '1'], 'webinars.addParticipant', ['name' => 'Pat', 'role' => 'panelist', 'initial_destination' => 'backstage', 'notify' => 1]],
            'change person' => ['people', ['action' => 'update_person', 'participant_id' => 'p1', 'role' => 'presenter', 'initial_destination' => 'main'], 'webinars.updateParticipant', ['participant_id' => 'p1', 'role' => 'presenter']],
            'remove person' => ['people', ['action' => 'remove_person', 'participant_id' => 'p1', 'notify' => '1'], 'webinars.removeParticipant', ['participant_id' => 'p1', 'notify' => 1]],
        ];
    }

    #[DataProvider('forms')]
    public function test_form_calls_the_sdk_method(string $tab, array $post, string $method, array $expected): void
    {
        $this->post('/webinars?webinar=MH42&tab=' . $tab, $post)->assertStatus(303);
        $sent = FakeClient::lastCall($method);
        $this->assertNotNull($sent, $method . ' was not called');
        foreach ($expected as $key => $value) {
            $this->assertSame($value, $sent[$key], $method . ' ' . $key);
        }
    }

    public function test_banner_is_sent_as_an_sdk_upload(): void
    {
        $this->post('/webinars?webinar=MH42&tab=registration', ['action' => 'registration', 'mode' => 'page',
            'banner' => UploadedFile::fake()->create('banner.png', 5, 'image/png')])->assertStatus(303);
        $sent = FakeClient::lastCall('webinars.updateRegistration');
        $this->assertInstanceOf(\MeetHourApp\Client\Upload::class, $sent['banner']);
        $this->assertSame('banner.png', $sent['banner']->getFilename());
    }

    public function test_export_downloads_csv(): void
    {
        FakeClient::$responses['webinars.exportRegistrants'] = "email,first_name\npat@example.com,Pat\n";
        $res = $this->get('/webinars?webinar=MH42&tab=registrants&export=1')->assertOk();
        $this->assertStringStartsWith('text/csv', $res->headers->get('Content-Type'));
        $this->assertStringContainsString('filename="registrants-MH42.csv"', $res->headers->get('Content-Disposition'));
        $this->assertStringContainsString('pat@example.com', $res->getContent());
    }
}
