<?php

namespace MeetHour\Example;

/**
 * The last 50 webhook deliveries, kept in a JSON file (webhooks arrive from Meet Hour's servers, not from the
 * browser session, so they can't live in the session).
 */
final class WebhookLog
{
    private const KEEP = 50;

    /** @var string */
    private $file;

    public function __construct(string $dataDir)
    {
        if (!is_dir($dataDir)) {
            @mkdir($dataDir, 0775, true);
        }
        $this->file = rtrim($dataDir, '/\\') . DIRECTORY_SEPARATOR . 'meethour-webhooks.json';
    }

    /**
     * @param array<string, mixed>|null $event parsed event, null when the body could not be parsed
     */
    public function add(?array $event, bool $verified, string $rawBody, string $note = ''): void
    {
        $this->update(function (array $events) use ($event, $verified, $rawBody, $note): array {
            array_unshift($events, [
                'received_at' => gmdate('c'),
                'event_type' => $event !== null ? $event['event_type'] : 'unknown',
                'event_id' => $event !== null ? $event['event_id'] : null,
                'verified' => $verified,
                'note' => $note,
                'payload' => $event !== null ? $event : substr($rawBody, 0, 4000),
            ]);

            return array_slice($events, 0, self::KEEP);
        });
    }

    /** @return array<int, array<string, mixed>> */
    public function all(): array
    {
        if (!is_file($this->file)) {
            return [];
        }
        $events = json_decode((string) file_get_contents($this->file), true);

        return is_array($events) ? $events : [];
    }

    public function clear(): void
    {
        $this->update(function (): array {
            return [];
        });
    }

    public function isWritable(): bool
    {
        return is_file($this->file) ? is_writable($this->file) : is_writable(dirname($this->file));
    }

    private function update(callable $change): void
    {
        $handle = @fopen($this->file, 'c+');
        if ($handle === false) {
            return;
        }
        flock($handle, LOCK_EX);
        $events = json_decode((string) stream_get_contents($handle), true);
        $events = $change(is_array($events) ? $events : []);
        ftruncate($handle, 0);
        rewind($handle);
        fwrite($handle, (string) json_encode($events, JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES));
        fflush($handle);
        flock($handle, LOCK_UN);
        fclose($handle);
    }
}
