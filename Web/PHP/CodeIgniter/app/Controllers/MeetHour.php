<?php

namespace App\Controllers;

use App\Libraries\CodeIgniterSessionStore;
use CodeIgniter\HTTP\ResponseInterface;
use MeetHour\Example\App;
use MeetHour\Example\Config;
use MeetHour\Example\Request as PageRequest;
use MeetHour\Example\Response as PageResponse;

/**
 * Hands every page to MeetHour\Example\App (meethour/src): the same pages, titles and SDK calls as the plain PHP
 * and Laravel examples. CodeIgniter provides the routing, session, CSRF filter and .env configuration.
 */
class MeetHour extends BaseController
{
    public function index(string ...$segments): ResponseInterface
    {
        $page = $segments === [] ? 'home' : implode('/', $segments);

        return $this->send($this->app()->handle($page, $this->pageRequest()));
    }

    /** POST /webhooks/receive: Meet Hour's servers call this (no session; the CSRF filter skips it). */
    public function webhook(): ResponseInterface
    {
        return $this->send($this->app()->receiveWebhook($this->pageRequest()));
    }

    private function app(): App
    {
        $values = [];
        foreach (Config::KEYS as $key) {
            $values[$key] = (string) env($key, '');
        }
        $uri = $this->request->getUri();
        $origin = $uri->getScheme() . '://' . $uri->getAuthority();

        return new App(
            new Config($values),
            new CodeIgniterSessionStore(session()),
            'CodeIgniter',
            WRITEPATH . 'meethour',
            static fn (string $page, array $query = []): string => site_url($page === 'home' ? '/' : $page) . ($query !== [] ? '?' . http_build_query($query) : ''),
            static fn (): string => csrf_field(),
            base_url('assets'),
            $origin,
        );
    }

    private function pageRequest(): PageRequest
    {
        $headers = [];
        foreach ($this->request->headers() as $name => $header) {
            $headers[strtolower($name)] = is_array($header) ? (string) ($header[0]?->getValueLine() ?? '') : $header->getValueLine();
        }

        return new PageRequest(
            $this->request->getMethod(),
            (array) $this->request->getGet(),
            (array) $this->request->getPost(),
            $_FILES,
            (string) $this->request->getBody(),
            $headers,
        );
    }

    private function send(PageResponse $out): ResponseInterface
    {
        $this->response->setStatusCode($out->status)->setBody($out->body);
        foreach ($out->headers as $name => $value) {
            $this->response->setHeader($name, $value);
        }

        return $this->response;
    }
}
