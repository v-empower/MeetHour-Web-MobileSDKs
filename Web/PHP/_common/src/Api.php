<?php

namespace MeetHour\Example;

use GuzzleHttp\Client as GuzzleClient;
use GuzzleHttp\HandlerStack;
use GuzzleHttp\Middleware;
use MeetHourApp\Client\Endpoints;
use MeetHourApp\Client\MeetHourClient;
use MeetHourApp\Exceptions\MeetHourApiException;
use MeetHourApp\Exceptions\MeetHourException;
use MeetHourApp\Exceptions\MeetHourNetworkException;
use MeetHourApp\Exceptions\MeetHourValidationException;

/**
 * The example's connection to Meet Hour: one MeetHourClient per request, with the tokens kept in the server-side
 * session. Every call goes through call(), which records the request and response for the "API calls on this page"
 * panel (secrets are masked).
 */
final class Api
{
    private const SECRET_FIELDS = ['client_secret', 'password', 'refresh_token', 'access_token', 'jwt', 'mt'];

    /**
     * Tests only: when set, client() returns what this returns instead of a real MeetHourClient
     * (see MeetHour\Example\Testing\FakeClient).
     *
     * @var callable|null
     */
    public static $clientFactory;

    /** @var Config */
    private $config;
    /** @var Store */
    private $store;
    /** @var MeetHourClient|null */
    private $client;
    /** @var array<int, array<string, mixed>> */
    private $history = [];
    /** @var array<int, array<string, mixed>> */
    private $calls = [];

    public function __construct(Config $config, Store $store)
    {
        $this->config = $config;
        $this->store = $store;
    }

    /**
     * The credentials in use: what was saved on the Settings page, else .env.
     *
     * @return array{client_id: string, client_secret: string, username: string, password: string, api_key: string}
     */
    public function credentials(): array
    {
        $saved = (array) $this->store->get('settings', []);
        $pick = function (string $field, string $env) use ($saved): string {
            return isset($saved[$field]) && $saved[$field] !== '' ? (string) $saved[$field] : $this->config->get($env);
        };

        return [
            'client_id' => $pick('client_id', 'MEETHOUR_CLIENT_ID'),
            'client_secret' => $pick('client_secret', 'MEETHOUR_CLIENT_SECRET'),
            'username' => $pick('username', 'MEETHOUR_USERNAME'),
            'password' => $pick('password', 'MEETHOUR_PASSWORD'),
            'api_key' => $pick('api_key', 'MEETHOUR_API_KEY'),
        ];
    }

    /**
     * @param array<string, string> $values
     */
    public function saveCredentials(array $values): void
    {
        $saved = (array) $this->store->get('settings', []);
        foreach (['client_id', 'client_secret', 'username', 'password', 'api_key'] as $field) {
            // Secrets left blank keep the value already saved (they are never sent back to the browser).
            if (isset($values[$field]) && $values[$field] !== '') {
                $saved[$field] = $values[$field];
            }
        }
        $this->store->set('settings', $saved);
    }

    public function hasCredentials(): bool
    {
        $c = $this->credentials();

        return $c['client_id'] !== '' && $c['client_secret'] !== '' && $c['username'] !== '' && $c['password'] !== '';
    }

    public function isConnected(): bool
    {
        return (string) $this->store->get('access_token', '') !== '';
    }

    public function accountEmail(): string
    {
        return (string) $this->store->get('account_email', '');
    }

    /**
     * The signed-in user's ID (account.getUserDetailsFromToken), to tell the meetings they organize (archive,
     * delete) from the ones they were invited to (decline). 0 when it can't be read.
     */
    public function userId(): int
    {
        if (!$this->isConnected()) {
            return 0;
        }
        $id = (int) $this->store->get('user_id', 0);
        if ($id === 0) {
            $me = $this->call('account.getUserDetailsFromToken');
            $id = (int) $me->get('success.id', $me->get('data.id', $me->get('user.id', 0)));
            if ($id > 0) {
                $this->store->set('user_id', $id);
            }
        }

        return $id;
    }

    public function config(): Config
    {
        return $this->config;
    }

    /**
     * Signs in once per session with the .env credentials, so the example is connected on the first visit when
     * .env is filled in. A failure is remembered, so it doesn't retry on every page.
     */
    public function autoConnect(): void
    {
        if ($this->isConnected() || !$this->hasCredentials() || $this->store->get('auto_connect_tried')) {
            return;
        }
        $this->store->set('auto_connect_tried', true);
        $this->connect();
    }

    /** Signs in with the password grant (auth.login) and keeps the tokens in the session. */
    public function connect(): Result
    {
        $c = $this->credentials();
        $this->store->forget('access_token');
        $this->client = null;
        $result = self::requireToken($this->call('auth.login', ['username' => $c['username'], 'password' => $c['password']]));
        if ($result->ok()) {
            $this->store->set('access_token', (string) $result->get('access_token', ''));
            $this->store->set('refresh_token', (string) $result->get('refresh_token', ''));
            $this->store->set('expires_at', time() + (int) $result->get('expires_in', 0));
            $this->store->set('account_email', $c['username']);
            $this->store->forget('user_id');
        }

        return $result;
    }

    /** Swaps the refresh token for a new access token (auth.refreshToken). */
    public function refresh(): Result
    {
        $result = self::requireToken($this->call('auth.refreshToken', ['refresh_token' => (string) $this->store->get('refresh_token', '')]));
        if ($result->ok()) {
            $this->store->set('access_token', (string) $result->get('access_token', ''));
            $this->store->set('refresh_token', (string) $result->get('refresh_token', $this->store->get('refresh_token', '')));
            $this->store->set('expires_at', time() + (int) $result->get('expires_in', 0));
        }

        return $result;
    }

    /**
     * The OAuth endpoint can answer HTTP 200 with {"error": "invalid_grant"} for wrong credentials, so a login only
     * counts when the answer has an access token.
     */
    private static function requireToken(Result $result): Result
    {
        if ($result->ok() && (string) $result->get('access_token', '') === '') {
            $message = (string) $result->get('error_description', $result->get('message', 'The API did not return an access token.'));

            return new Result(Result::API_ERROR, $result->data, $message, [], $result->status);
        }

        return $result;
    }

    public function disconnect(): void
    {
        foreach (['access_token', 'refresh_token', 'expires_at', 'account_email', 'user_id', 'settings'] as $key) {
            $this->store->forget($key);
        }
        $this->store->set('auto_connect_tried', true);
        $this->client = null;
    }

    public function expiresAt(): int
    {
        return (int) $this->store->get('expires_at', 0);
    }

    /** @return MeetHourClient */
    public function client()
    {
        if ($this->client === null && self::$clientFactory !== null) {
            $this->client = (self::$clientFactory)();
        }
        if ($this->client === null) {
            $stack = HandlerStack::create();
            $stack->push(Middleware::history($this->history));
            $c = $this->credentials();
            $options = [
                'base_url' => $this->config->baseUrl(),
                'client_id' => $c['client_id'],
                'client_secret' => $c['client_secret'],
                'http_client' => new GuzzleClient(['handler' => $stack]),
                'user_agent' => 'meethour-php-example',
            ];
            $token = (string) $this->store->get('access_token', '');
            if ($token !== '') {
                $options['access_token'] = $token;
            }
            $refresh = (string) $this->store->get('refresh_token', '');
            if ($refresh !== '') {
                $options['refresh_token'] = $refresh;
            }
            $this->client = new MeetHourClient($options);
        }

        return $this->client;
    }

    /**
     * Calls an SDK method by its catalogue name: "meetings.upcomingMeetings" ($client->meetings->upcomingMeetings())
     * or a bare endpoint name for the API Explorer ("upcomingMeetings", sent with $client->call()).
     *
     * @param array<string, mixed> $params
     */
    public function call(string $name, array $params = []): Result
    {
        $parts = explode('.', $name, 2);
        $endpoint = count($parts) === 2 ? $parts[1] : $parts[0];
        $group = count($parts) === 2 ? $parts[0] : null;
        $label = $group !== null ? $name : (isset(Endpoints::ALL[$endpoint]) ? Endpoints::ALL[$endpoint]['module'] . '.' . $endpoint : $endpoint);
        $needsAuth = isset(Endpoints::ALL[$endpoint]) ? Endpoints::ALL[$endpoint]['auth'] : true;

        if ($needsAuth && !$this->isConnected()) {
            $result = new Result(Result::NOT_CONNECTED, [], 'Not connected. Add your credentials on the Settings page.');
            $this->record($label, $params, null, $result);

            return $result;
        }

        if ($group !== null && $group !== 'auth' && !$this->hasMethod($group, $endpoint)) {
            $result = new Result(Result::SDK_MISSING, [], sprintf('The installed Meet Hour PHP SDK has no $client->%s->%s() yet. Run "composer update meethour/php-sdk" to get it.', $group, $endpoint));
            $this->record($label, $params, null, $result);

            return $result;
        }

        $before = count($this->history);
        try {
            $client = $this->client();
            if ($group !== null && $group !== 'auth') {
                $data = $client->{$group}->{$endpoint}($params);
            } else {
                $data = $client->call($endpoint, $params);
            }
            if (is_string($data)) {
                // Text endpoints (exportRegistrants) return the body as a string.
                $data = ['text' => $data];
            }
            $result = new Result(Result::OK, $data, isset($data['message']) && is_string($data['message']) ? $data['message'] : '');
        } catch (MeetHourApiException $e) {
            $result = new Result(Result::API_ERROR, (array) $e->getBody(), $e->getMessage(), $e->getErrors(), $e->getStatus());
        } catch (MeetHourValidationException $e) {
            $result = new Result(Result::VALIDATION, [], 'Missing required fields: ' . implode(', ', $e->getMissingFields()) . '.');
        } catch (MeetHourNetworkException $e) {
            $result = new Result(Result::NETWORK, [], 'Could not reach the Meet Hour API. Check MEETHOUR_BASE_URL and your connection.');
        } catch (MeetHourException $e) {
            $result = new Result(Result::API_ERROR, [], $e->getMessage());
        }

        // The SDK refreshes an expired token once by itself; keep the new one.
        if ($this->client !== null && $this->isConnected()) {
            $token = $this->client->getAccessToken();
            if ($token !== null && $token !== '' && $token !== $this->store->get('access_token')) {
                $this->store->set('access_token', $token);
                $this->store->set('refresh_token', (string) $this->client->getRefreshToken());
            }
        }
        if ($result->kind === Result::API_ERROR && $result->status === 401 && $endpoint !== 'login') {
            $this->store->forget('access_token');
            $result->message = 'Your Meet Hour session has expired. Connect again on the Settings page.';
        }

        $this->record($label, $params, count($this->history) > $before ? $this->history[count($this->history) - 1] : null, $result);

        return $result;
    }

    /** Whether the installed SDK has $client->{$group}->{$method}(). */
    public function hasMethod(string $group, string $method): bool
    {
        $client = $this->client();

        return isset($client->{$group}) && is_object($client->{$group}) && is_callable([$client->{$group}, $method]);
    }

    /**
     * The calls made while building this page, for the "API calls on this page" panel.
     *
     * @return array<int, array<string, mixed>>
     */
    public function calls(): array
    {
        return $this->calls;
    }

    /**
     * @param array<string, mixed> $params
     * @param array<string, mixed>|null $transfer Guzzle history entry
     */
    private function record(string $label, array $params, ?array $transfer, Result $result): void
    {
        $request = null;
        if ($transfer !== null && isset($transfer['request'])) {
            $r = $transfer['request'];
            $body = json_decode((string) $r->getBody(), true);
            $request = [
                'method' => $r->getMethod(),
                'url' => (string) $r->getUri(),
                'body' => is_array($body) ? self::mask($body) : null,
            ];
        }
        $response = $result->data !== [] ? self::mask($result->data) : ['success' => false, 'message' => $result->message];
        $this->calls[] = [
            'method' => $label,
            'params' => self::mask($params),
            'request' => $request,
            'status' => $transfer !== null && isset($transfer['response']) && $transfer['response'] ? $transfer['response']->getStatusCode() : null,
            'response' => self::truncate($response),
            'kind' => $result->kind,
        ];
    }

    /**
     * @param array<string, mixed> $data
     * @return array<string, mixed>
     */
    public static function mask(array $data): array
    {
        foreach ($data as $key => $value) {
            if (is_array($value)) {
                $data[$key] = self::mask($value);
            } elseif (in_array((string) $key, self::SECRET_FIELDS, true) && is_scalar($value) && (string) $value !== '') {
                $data[$key] = strlen((string) $value) >= 24 ? '••••' . substr((string) $value, -4) : '••••••';
            }
        }

        return $data;
    }

    /**
     * Long lists are cut so a page stays light.
     *
     * @param array<string, mixed> $data
     * @return array<string, mixed>
     */
    private static function truncate(array $data): array
    {
        $json = (string) json_encode($data);
        if (strlen($json) <= 20000) {
            return $data;
        }

        return ['note' => 'Response cut to 20 KB for display', 'preview' => substr($json, 0, 20000)];
    }
}
