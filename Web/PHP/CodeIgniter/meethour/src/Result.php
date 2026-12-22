<?php

namespace MeetHour\Example;

/** The outcome of one SDK call, ready for a template. */
final class Result
{
    public const OK = 'ok';
    public const API_ERROR = 'api';
    public const VALIDATION = 'validation';
    public const NETWORK = 'network';
    public const NOT_CONNECTED = 'not_connected';
    /** The installed SDK doesn't have this method yet (update meethour/php-sdk). */
    public const SDK_MISSING = 'sdk_missing';

    /** @var string */
    public $kind;
    /** @var array<string, mixed> decoded response body */
    public $data;
    /** @var string */
    public $message;
    /** @var array<string, mixed> field errors from the API */
    public $errors;
    /** @var int */
    public $status;

    /**
     * @param array<string, mixed> $data
     * @param array<string, mixed> $errors
     */
    public function __construct(string $kind, array $data = [], string $message = '', array $errors = [], int $status = 200)
    {
        $this->kind = $kind;
        $this->data = $data;
        $this->message = $message;
        $this->errors = $errors;
        $this->status = $status;
    }

    public function ok(): bool
    {
        return $this->kind === self::OK;
    }

    /**
     * A value from the response by dotted path ("meeting.topic", "data.summary_report.0").
     *
     * @param mixed $default
     * @return mixed
     */
    public function get(string $path, $default = null)
    {
        $value = $this->data;
        foreach (explode('.', $path) as $part) {
            if (is_array($value) && array_key_exists($part, $value)) {
                $value = $value[$part];
            } else {
                return $default;
            }
        }

        return $value;
    }

    /**
     * A list from the response: the first of $paths that holds an array.
     *
     * @param string[] $paths
     * @return array<int, array<string, mixed>>
     */
    public function rows(array $paths): array
    {
        foreach ($paths as $path) {
            $value = $this->get($path);
            if (is_string($value) && $value !== '' && ($value[0] === '[' || $value[0] === '{')) {
                $value = json_decode($value, true);
            }
            if (is_array($value)) {
                // A paginator ({"data": [...]}) or a plain list.
                if (isset($value['data']) && is_array($value['data'])) {
                    $value = $value['data'];
                }

                return array_values(array_filter($value, 'is_array'));
            }
        }

        return [];
    }

    /** A message for a "Webinar plan required" style answer. */
    public function isPlanMissing(): bool
    {
        if ($this->kind !== self::API_ERROR) {
            return false;
        }
        $m = strtolower($this->message);

        return $this->status === 403 || strpos($m, 'plan') !== false || strpos($m, 'upgrade') !== false || strpos($m, 'subscription') !== false;
    }
}
