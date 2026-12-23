<?php

namespace MeetHour\Example;

/** What a page returns: HTML, a redirect or JSON. Each framework turns it into its own response. */
final class Response
{
    /** @var int */
    public $status;
    /** @var string */
    public $body;
    /** @var array<string, string> */
    public $headers;

    /**
     * @param array<string, string> $headers
     */
    public function __construct(string $body, int $status = 200, array $headers = [])
    {
        $this->body = $body;
        $this->status = $status;
        $this->headers = $headers + ['Content-Type' => 'text/html; charset=utf-8'];
    }

    public static function redirect(string $url): self
    {
        return new self('', 303, ['Location' => $url]);
    }

    /**
     * @param mixed $data
     */
    public static function json($data, int $status = 200): self
    {
        return new self((string) json_encode($data, JSON_UNESCAPED_SLASHES), $status, ['Content-Type' => 'application/json']);
    }

    public function isRedirect(): bool
    {
        return isset($this->headers['Location']);
    }

    /** Sends the response with PHP's own functions (plain PHP). */
    public function send(): void
    {
        http_response_code($this->status);
        foreach ($this->headers as $name => $value) {
            header($name . ': ' . $value);
        }
        echo $this->body;
    }
}
