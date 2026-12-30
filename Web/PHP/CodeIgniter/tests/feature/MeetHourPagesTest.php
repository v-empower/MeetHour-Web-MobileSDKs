<?php

use CodeIgniter\Test\CIUnitTestCase;
use CodeIgniter\Test\FeatureTestTrait;

/**
 * @internal
 */
final class MeetHourPagesTest extends CIUnitTestCase
{
    use FeatureTestTrait;

    protected function setUp(): void
    {
        parent::setUp();
        foreach (['MEETHOUR_CLIENT_ID', 'MEETHOUR_USERNAME'] as $key) {
            putenv($key . '=');
            $_ENV[$key] = '';
            $_SERVER[$key] = '';
        }
    }

    /** Every page opens without credentials and says it isn't connected. */
    public function testEveryPageOpensWithoutCredentials(): void
    {
        foreach (['/', 'settings', 'meetings', 'schedule', 'join', 'contacts', 'hosts', 'recordings', 'transcriptions',
            'analytics', 'webinars', 'subscription', 'notifications', 'webhooks', 'explorer'] as $page) {
            $result = $this->get($page);
            $result->assertOK();
            $result->assertSee('Not connected');
            $result->assertSee('API calls on this page');
        }
    }

    public function testWebhookSignatureIsChecked(): void
    {
        $this->setSecret('secret');
        $body = '{"event_type":"join_meeting","event_id":"1","data":{"meeting_id":"MH1"}}';

        $this->withBody($body)->withHeaders(['X-Signature' => 'nope'])->post('webhooks/receive')->assertStatus(400);
        $this->withBody($body)->withHeaders(['X-Signature' => hash_hmac('sha256', $body, 'secret')])->post('webhooks/receive')->assertStatus(200);
        $this->setSecret('');
    }

    /** CodeIgniter's env() reads $_ENV and $_SERVER (filled from .env) before getenv(). */
    private function setSecret(string $value): void
    {
        putenv('MEETHOUR_WEBHOOK_SECRET=' . $value);
        $_ENV['MEETHOUR_WEBHOOK_SECRET'] = $value;
        $_SERVER['MEETHOUR_WEBHOOK_SECRET'] = $value;
    }
}
