<?php

namespace MeetHour\Example;

/**
 * Renders the plain-PHP templates in ../views. Inside a template, $this is this object:
 * $this->e() escapes, $this->url() builds a link, $this->csrf() prints the framework's CSRF field.
 */
final class View
{
    /** @var string */
    private $dir;
    /** @var callable(string, array<string, mixed>): string */
    private $urlFor;
    /** @var callable(): string */
    private $csrfField;
    /** @var string */
    private $assets;

    /**
     * @param callable(string, array<string, mixed>): string $urlFor  page slug + query => URL
     * @param callable(): string|null                        $csrfField HTML of the CSRF hidden input, if any
     */
    public function __construct(string $dir, callable $urlFor, ?callable $csrfField, string $assetsUrl)
    {
        $this->dir = rtrim($dir, '/\\');
        $this->urlFor = $urlFor;
        $this->csrfField = $csrfField !== null ? $csrfField : function (): string {
            return '';
        };
        $this->assets = rtrim($assetsUrl, '/');
    }

    /**
     * @param array<string, mixed> $vars
     */
    public function render(string $template, array $vars = []): string
    {
        $file = $this->dir . '/' . $template . '.php';
        $render = function (string $__file, array $__vars): string {
            extract($__vars, EXTR_SKIP);
            ob_start();
            try {
                include $__file;
            } catch (\Throwable $e) {
                ob_end_clean();
                throw $e;
            }

            return (string) ob_get_clean();
        };

        return \Closure::bind($render, $this, self::class)($file, $vars);
    }

    /** @var array<string, bool> */
    private $shown = [];

    /** True the first time it is called with $key on this page (so "Not connected" is shown once). */
    public function once(string $key): bool
    {
        if (isset($this->shown[$key])) {
            return false;
        }
        $this->shown[$key] = true;

        return true;
    }

    /**
     * @param mixed $value
     */
    public function e($value): string
    {
        if (is_array($value)) {
            $value = json_encode($value);
        } elseif (is_bool($value)) {
            $value = $value ? 'Yes' : 'No';
        }

        return htmlspecialchars((string) $value, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
    }

    /**
     * @param array<string, mixed> $query
     */
    public function url(string $page, array $query = []): string
    {
        return ($this->urlFor)($page, array_filter($query, function ($v) {
            return $v !== null && $v !== '';
        }));
    }

    public function asset(string $file): string
    {
        return $this->assets . '/' . $file;
    }

    public function csrf(): string
    {
        return ($this->csrfField)();
    }

    /**
     * @param mixed $data
     */
    public function json($data): string
    {
        return $this->e((string) json_encode($data, JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE));
    }

    /**
     * @param array<string, mixed> $vars
     */
    public function partial(string $name, array $vars = []): string
    {
        return $this->render('partials/' . $name, $vars);
    }

    /**
     * A field error from the API's "errors" object, if there is one for $field.
     *
     * @param array<string, mixed> $errors
     */
    public function fieldError(array $errors, string $field): string
    {
        if (!isset($errors[$field])) {
            return '';
        }
        $message = is_array($errors[$field]) ? implode(' ', array_map('strval', $errors[$field])) : (string) $errors[$field];

        return '<span class="mh-error-text">' . $this->e($message) . '</span>';
    }

    /**
     * A meeting setting as On/Off. $default is what a missing key means: Presentation mode, Share audio and Share
     * video are on unless set to 0; Whiteboard, LivePad and the other options are off unless set to 1.
     *
     * @param mixed $value
     */
    public function onOff($value, bool $default = false): string
    {
        if ($value === null || $value === '') {
            return $default ? 'On' : 'Off';
        }

        return (string) $value === '1' || $value === true ? 'On' : 'Off';
    }

    /**
     * First non-empty value among $keys of $row.
     *
     * @param array<string, mixed> $row
     * @param string[] $keys
     */
    public function pick(array $row, array $keys, string $default = '—'): string
    {
        foreach ($keys as $key) {
            if (isset($row[$key]) && is_scalar($row[$key]) && (string) $row[$key] !== '') {
                return (string) $row[$key];
            }
        }

        return $default;
    }

    /**
     * @param array<string, mixed> $person
     */
    public function personName(array $person, string $default = '—'): string
    {
        $name = trim($this->pick($person, ['first_name', 'firstname'], '') . ' ' . $this->pick($person, ['last_name', 'lastname'], ''));
        if ($name !== '') {
            return $name;
        }

        return $this->pick($person, ['name', 'email'], $default);
    }

    /**
     * A meeting duration as "1 h 30 min". The API sends "H:M" ("1:30"), or a number of hours.
     *
     * @param mixed $value
     */
    public function duration($value): string
    {
        $value = is_scalar($value) ? trim((string) $value) : '';
        if ($value === '') {
            return '—';
        }
        if (preg_match('/^(\d+):(\d{1,2})/', $value, $m)) {
            $h = (int) $m[1];
            $min = (int) $m[2];
        } elseif (is_numeric($value)) {
            $h = (int) floor((float) $value);
            $min = (int) round(((float) $value - $h) * 60);
        } else {
            return $value;
        }

        return trim(($h > 0 ? $h . ' h ' : '') . ($min > 0 || $h === 0 ? $min . ' min' : ''));
    }

    /**
     * @param mixed $bytes
     */
    public function size($bytes): string
    {
        if (!is_numeric($bytes)) {
            return is_string($bytes) && $bytes !== '' ? $bytes : '—';
        }
        $bytes = (float) $bytes;
        foreach (['B', 'KB', 'MB', 'GB'] as $unit) {
            if ($bytes < 1024 || $unit === 'GB') {
                return round($bytes, $unit === 'B' ? 0 : 1) . ' ' . $unit;
            }
            $bytes /= 1024;
        }

        return '—';
    }
}
