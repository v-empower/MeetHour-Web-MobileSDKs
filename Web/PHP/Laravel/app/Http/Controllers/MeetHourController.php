<?php

namespace App\Http\Controllers;

use App\Support\LaravelSessionStore;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use MeetHour\Example\App;
use MeetHour\Example\Config;
use MeetHour\Example\Request as PageRequest;

/**
 * Hands every page to MeetHour\Example\App (meethour/src): the same pages, titles and SDK calls as the plain PHP
 * and CodeIgniter examples. Laravel provides the routing, session, CSRF protection and configuration.
 */
class MeetHourController extends Controller
{
    public function __invoke(Request $request, string $page = 'home'): Response
    {
        return $this->send($this->app($request)->handle($page, $this->pageRequest($request)));
    }

    /** POST /webhooks/receive: Meet Hour's servers call this (no session, no CSRF token). */
    public function webhook(Request $request): Response
    {
        return $this->send($this->app($request)->receiveWebhook($this->pageRequest($request)));
    }

    private function app(Request $request): App
    {
        $c = config('services.meethour');

        return new App(
            new Config([
                'MEETHOUR_CLIENT_ID' => $c['client_id'] ?? '',
                'MEETHOUR_CLIENT_SECRET' => $c['client_secret'] ?? '',
                'MEETHOUR_USERNAME' => $c['username'] ?? '',
                'MEETHOUR_PASSWORD' => $c['password'] ?? '',
                'MEETHOUR_API_KEY' => $c['api_key'] ?? '',
                'MEETHOUR_BASE_URL' => $c['base_url'] ?? '',
                'MEETHOUR_WEBHOOK_SECRET' => $c['webhook_secret'] ?? '',
                'MEETHOUR_CONFERENCE_DOMAIN' => $c['conference_domain'] ?? '',
                'MEETHOUR_API_RELEASE' => $c['api_release'] ?? '',
            ]),
            new LaravelSessionStore($request->session()),
            'Laravel',
            storage_path('app/meethour'),
            fn (string $page, array $query = []): string => url($page === 'home' ? '/' : $page) . ($query !== [] ? '?' . http_build_query($query) : ''),
            fn (): string => (string) csrf_field(),
            asset('assets'),
            $request->getSchemeAndHttpHost(),
        );
    }

    private function pageRequest(Request $request): PageRequest
    {
        return new PageRequest(
            $request->method(),
            $request->query(),
            $request->post(),
            $_FILES,
            $request->getContent(),
            array_map(fn ($values) => (string) ($values[0] ?? ''), $request->headers->all()),
        );
    }

    private function send(\MeetHour\Example\Response $out): Response
    {
        return response($out->body, $out->status, $out->headers);
    }
}
