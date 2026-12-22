<?php

namespace MeetHour\Example;

/**
 * Server-side session storage. Each framework passes its own (PHP sessions, Laravel's session, CodeIgniter's
 * session). Tokens and credentials saved on the Settings page live here and never reach the browser.
 */
interface Store
{
    /**
     * @param mixed $default
     * @return mixed
     */
    public function get(string $key, $default = null);

    /**
     * @param mixed $value
     */
    public function set(string $key, $value): void;

    public function forget(string $key): void;
}
