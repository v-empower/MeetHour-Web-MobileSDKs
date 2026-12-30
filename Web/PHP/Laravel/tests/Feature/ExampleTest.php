<?php

namespace Tests\Feature;

use Tests\TestCase;

class ExampleTest extends TestCase
{
    /** Every page opens without credentials and says it isn't connected. */
    public function test_every_page_opens_without_credentials(): void
    {
        config(['services.meethour.client_id' => null, 'services.meethour.username' => null]);

        foreach (['', 'settings', 'meetings', 'schedule', 'join', 'contacts', 'hosts', 'recordings', 'transcriptions',
            'analytics', 'webinars', 'subscription', 'notifications', 'webhooks', 'explorer'] as $page) {
            $this->get('/' . $page)->assertOk()->assertSee('Not connected')->assertSee('API calls on this page');
        }
    }

    public function test_webhook_with_a_bad_signature_is_rejected(): void
    {
        config(['services.meethour.webhook_secret' => 'secret']);

        $this->postJson('/webhooks/receive', ['event_type' => 'join_meeting', 'data' => []], ['X-Signature' => 'nope'])
            ->assertStatus(400);
    }

    public function test_webhook_with_a_good_signature_is_accepted(): void
    {
        config(['services.meethour.webhook_secret' => 'secret']);
        $body = '{"event_type":"join_meeting","event_id":"1","data":{"meeting_id":"MH1"}}';

        $this->call('POST', '/webhooks/receive', [], [], [], [
            'CONTENT_TYPE' => 'application/json',
            'HTTP_X_SIGNATURE' => hash_hmac('sha256', $body, 'secret'),
        ], $body)->assertOk()->assertJson(['received' => true]);
    }
}
