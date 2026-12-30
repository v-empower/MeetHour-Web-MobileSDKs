<?php

namespace App\Libraries;

use CodeIgniter\Session\Session;
use MeetHour\Example\Store;

/** Keeps the example's tokens and settings in CodeIgniter's session, under "meethour". */
final class CodeIgniterSessionStore implements Store
{
    public function __construct(private readonly Session $session)
    {
    }

    public function get(string $key, $default = null)
    {
        $data = (array) ($this->session->get('meethour') ?? []);

        return array_key_exists($key, $data) ? $data[$key] : $default;
    }

    public function set(string $key, $value): void
    {
        $data = (array) ($this->session->get('meethour') ?? []);
        $data[$key] = $value;
        $this->session->set('meethour', $data);
    }

    public function forget(string $key): void
    {
        $data = (array) ($this->session->get('meethour') ?? []);
        unset($data[$key]);
        $this->session->set('meethour', $data);
    }
}
