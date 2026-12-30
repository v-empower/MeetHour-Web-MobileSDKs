<?php

namespace MeetHour\Example\Testing;

use MeetHourApp\Exceptions\MeetHourApiException;

/** One endpoint group of FakeClient ($client->webinars). */
final class FakeGroup
{
    /** @var string */
    private $group;

    public function __construct(string $group)
    {
        $this->group = $group;
    }

    /**
     * @param array<int, mixed> $args
     * @return array<string, mixed>|string
     */
    public function __call(string $method, array $args)
    {
        return self::answer($this->group . '.' . $method, isset($args[0]) ? (array) $args[0] : []);
    }

    /**
     * @param array<string, mixed> $params
     * @return array<string, mixed>|string
     */
    public static function answer(string $name, array $params)
    {
        FakeClient::$calls[] = [$name, $params];
        $response = isset(FakeClient::$responses[$name]) ? FakeClient::$responses[$name] : ['success' => true];
        if (is_int($response)) {
            throw new MeetHourApiException($response, ['success' => false, 'message' => 'HTTP ' . $response], '');
        }

        return $response;
    }
}
