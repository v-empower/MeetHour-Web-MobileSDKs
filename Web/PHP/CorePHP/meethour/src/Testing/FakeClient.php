<?php

namespace MeetHour\Example\Testing;

/**
 * Test double for MeetHourClient: $client->webinars->listRegistrants([...]) is recorded in $calls and answered from
 * $responses ("webinars.listRegistrants" => array, or an int HTTP status to throw MeetHourApiException). Used by
 * the examples' tests through Api::$clientFactory; it makes no HTTP request.
 */
final class FakeClient
{
    /** @var array<int, array{0: string, 1: array<string, mixed>}> every call, as [group.method, params] */
    public static $calls = [];

    /** @var array<string, array<string, mixed>|string|int> a string answers a text endpoint (exportRegistrants) */
    public static $responses = [];

    /** @var array<string, FakeGroup> */
    private $groups = [];

    public static function reset(): void
    {
        self::$calls = [];
        self::$responses = [];
    }

    /**
     * The params of the last call to $method ("webinars.addParticipant"), or null if it wasn't called.
     *
     * @return array<string, mixed>|null
     */
    public static function lastCall(string $method): ?array
    {
        for ($i = count(self::$calls) - 1; $i >= 0; $i--) {
            if (self::$calls[$i][0] === $method) {
                return self::$calls[$i][1];
            }
        }

        return null;
    }

    public function __get(string $group): FakeGroup
    {
        if (!isset($this->groups[$group])) {
            $this->groups[$group] = new FakeGroup($group);
        }

        return $this->groups[$group];
    }

    public function __isset(string $group): bool
    {
        return true;
    }

    /**
     * @param array<int, mixed> $args
     * @return array<string, mixed>|string
     */
    public function __call(string $method, array $args)
    {
        return FakeGroup::answer('client.' . $method, isset($args[0]) ? (array) $args[0] : []);
    }

    public function getAccessToken(): ?string
    {
        return null;
    }

    public function getRefreshToken(): ?string
    {
        return null;
    }
}
