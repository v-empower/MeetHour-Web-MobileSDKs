<?php

namespace MeetHour\Example\Tests;

use MeetHour\Example\Store;

/** In-memory session for tests. */
final class ArrayStore implements Store
{
    /** @var array<string, mixed> */
    public $data = [];

    public function get(string $key, $default = null)
    {
        return array_key_exists($key, $this->data) ? $this->data[$key] : $default;
    }

    public function set(string $key, $value): void
    {
        $this->data[$key] = $value;
    }

    public function forget(string $key): void
    {
        unset($this->data[$key]);
    }
}
