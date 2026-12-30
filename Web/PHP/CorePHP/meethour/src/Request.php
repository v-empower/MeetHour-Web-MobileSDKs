<?php

namespace MeetHour\Example;

/** The parts of an HTTP request the pages read. Each framework builds one from its own request object. */
final class Request
{
    /** @var string */
    public $method;
    /** @var array<string, mixed> */
    public $query;
    /** @var array<string, mixed> */
    public $post;
    /** @var array<string, array{name: string, tmp_name: string, error: int, size: int}> */
    public $files;
    /** @var string */
    public $rawBody;
    /** @var array<string, string> lower-case header names */
    public $headers;

    /**
     * @param array<string, mixed> $query
     * @param array<string, mixed> $post
     * @param array<string, mixed> $files
     * @param array<string, string> $headers
     */
    public function __construct(string $method, array $query = [], array $post = [], array $files = [], string $rawBody = '', array $headers = [])
    {
        $this->method = strtoupper($method);
        $this->query = $query;
        $this->post = $post;
        $this->files = $files;
        $this->rawBody = $rawBody;
        $this->headers = array_change_key_case($headers, CASE_LOWER);
    }

    public static function fromGlobals(): self
    {
        $headers = [];
        foreach ($_SERVER as $key => $value) {
            if (strpos($key, 'HTTP_') === 0) {
                $headers[strtolower(str_replace('_', '-', substr($key, 5)))] = (string) $value;
            }
        }
        $raw = (string) file_get_contents('php://input');

        return new self(isset($_SERVER['REQUEST_METHOD']) ? $_SERVER['REQUEST_METHOD'] : 'GET', $_GET, $_POST, $_FILES, $raw, $headers);
    }

    public function isPost(): bool
    {
        return $this->method === 'POST';
    }

    /**
     * @param mixed $default
     * @return mixed
     */
    public function input(string $key, $default = null)
    {
        if (array_key_exists($key, $this->post)) {
            return $this->post[$key];
        }

        return array_key_exists($key, $this->query) ? $this->query[$key] : $default;
    }

    public function str(string $key, string $default = ''): string
    {
        $value = $this->input($key, $default);

        return is_scalar($value) ? trim((string) $value) : $default;
    }

    public function int(string $key, int $default = 0): int
    {
        $value = $this->input($key, $default);

        return is_numeric($value) ? (int) $value : $default;
    }

    public function header(string $name): ?string
    {
        $name = strtolower($name);

        return isset($this->headers[$name]) ? $this->headers[$name] : null;
    }
}
