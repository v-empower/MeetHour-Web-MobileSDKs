<?php

namespace App\Support;

use Illuminate\Contracts\Session\Session;
use MeetHour\Example\Store;

/** Keeps the example's tokens and settings in Laravel's session, under "meethour.*". */
final class LaravelSessionStore implements Store
{
    public function __construct(private readonly Session $session)
    {
    }

    public function get(string $key, $default = null)
    {
        return $this->session->get('meethour.' . $key, $default);
    }

    public function set(string $key, $value): void
    {
        $this->session->put('meethour.' . $key, $value);
    }

    public function forget(string $key): void
    {
        $this->session->forget('meethour.' . $key);
    }
}
