<?php

namespace MeetHour\Example;

/** Store on top of PHP's own sessions ($_SESSION). */
final class NativeSessionStore implements Store
{
    /** @var string */
    private $namespace;

    public function __construct(string $namespace = 'meethour')
    {
        if (session_status() !== PHP_SESSION_ACTIVE) {
            session_start(['cookie_httponly' => true, 'cookie_samesite' => 'Lax']);
        }
        $this->namespace = $namespace;
        if (!isset($_SESSION[$namespace]) || !is_array($_SESSION[$namespace])) {
            $_SESSION[$namespace] = [];
        }
    }

    public function get(string $key, $default = null)
    {
        return array_key_exists($key, $_SESSION[$this->namespace]) ? $_SESSION[$this->namespace][$key] : $default;
    }

    public function set(string $key, $value): void
    {
        $_SESSION[$this->namespace][$key] = $value;
    }

    public function forget(string $key): void
    {
        unset($_SESSION[$this->namespace][$key]);
    }
}
