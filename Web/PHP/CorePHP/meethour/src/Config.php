<?php

namespace MeetHour\Example;

/**
 * The example's settings, read from the environment (.env). Settings saved on the Settings page override them for
 * the current session only.
 */
final class Config
{
    public const KEYS = [
        'MEETHOUR_CLIENT_ID',
        'MEETHOUR_CLIENT_SECRET',
        'MEETHOUR_USERNAME',
        'MEETHOUR_PASSWORD',
        'MEETHOUR_API_KEY',
        'MEETHOUR_BASE_URL',
        'MEETHOUR_WEBHOOK_SECRET',
        'MEETHOUR_CONFERENCE_DOMAIN',
        'MEETHOUR_API_RELEASE',
    ];

    /** @var array<string, string> */
    private $values;

    /**
     * @param array<string, mixed> $values
     */
    public function __construct(array $values)
    {
        $this->values = [];
        foreach (self::KEYS as $key) {
            $value = isset($values[$key]) ? trim((string) $values[$key]) : '';
            $this->values[$key] = $value;
        }
    }

    /** Reads the MEETHOUR_* variables from getenv(), $_ENV and $_SERVER. */
    public static function fromEnvironment(): self
    {
        $values = [];
        foreach (self::KEYS as $key) {
            $value = getenv($key);
            if ($value === false || $value === '') {
                $value = isset($_ENV[$key]) ? $_ENV[$key] : (isset($_SERVER[$key]) ? $_SERVER[$key] : '');
            }
            $values[$key] = (string) $value;
        }

        return new self($values);
    }

    public function get(string $key, string $default = ''): string
    {
        return isset($this->values[$key]) && $this->values[$key] !== '' ? $this->values[$key] : $default;
    }

    public function baseUrl(): string
    {
        return rtrim($this->get('MEETHOUR_BASE_URL', 'https://api.meethour.io'), '/');
    }

    public function conferenceDomain(): string
    {
        return $this->get('MEETHOUR_CONFERENCE_DOMAIN', 'meethour.io');
    }

    public function apiRelease(): string
    {
        return $this->get('MEETHOUR_API_RELEASE', 'v2.4.6');
    }
}
