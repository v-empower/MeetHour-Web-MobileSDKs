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
            $this->files(),
            (string) $this->request->getBody(),
            $headers,
        );
    }

    /**
     * Uploaded files in the $_FILES shape the pages read.
     *
     * @return array<string, array{name: string, type: string, tmp_name: string, error: int, size: int}>
     */
    private function files(): array
    {
        $files = [];
        foreach ($this->request->getFiles() as $field => $file) {
            if ($file instanceof \CodeIgniter\HTTP\Files\UploadedFile) {
                $files[$field] = [
                    'name' => $file->getClientName(),
                    'type' => (string) $file->getClientMimeType(),
                    'tmp_name' => $file->getTempName(),
                    'error' => $file->getError(),
                    'size' => (int) $file->getSize(),
                ];
            }
        }

        return $files;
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
