<?php

/**
 * Meet Hour plain PHP example: front controller.
 *
 *   php -S localhost:8000 -t public public/index.php
 *
 * Every page is handled by MeetHour\Example\App (meethour/src), which calls the API with the Meet Hour PHP SDK.
 */

use MeetHour\Example\App;
use MeetHour\Example\Config;
use MeetHour\Example\NativeSessionStore;
use MeetHour\Example\Request;

$root = dirname(__DIR__);

// The built-in server serves the CSS and JS files directly.
if (PHP_SAPI === 'cli-server') {
    $file = __DIR__ . parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH);
    if ($file !== __DIR__ . '/' && is_file($file)) {
        return false;
    }
}

if (!is_file($root . '/vendor/autoload.php')) {
    http_response_code(500);
    echo 'Run "composer install" in ' . htmlspecialchars($root) . ' first.';
    exit;
}
require $root . '/vendor/autoload.php';

// .env next to composer.json; real environment variables win.
if (is_file($root . '/.env')) {
    Dotenv\Dotenv::createImmutable($root)->safeLoad();
}

$store = new NativeSessionStore();

// A per-session token protects every form against cross-site requests.
if ($store->get('csrf') === null) {
    $store->set('csrf', bin2hex(random_bytes(16)));
}
$csrf = (string) $store->get('csrf');

$path = trim((string) parse_url(isset($_SERVER['REQUEST_URI']) ? $_SERVER['REQUEST_URI'] : '/', PHP_URL_PATH), '/');
$request = Request::fromGlobals();

if ($request->isPost() && $path !== 'webhooks/receive' && !hash_equals($csrf, (string) $request->str('_token'))) {
    http_response_code(419);
    echo 'This form has expired. Go back, reload the page and try again.';
    exit;
}

$https = (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off') || (isset($_SERVER['HTTP_X_FORWARDED_PROTO']) && $_SERVER['HTTP_X_FORWARDED_PROTO'] === 'https');
$origin = ($https ? 'https' : 'http') . '://' . (isset($_SERVER['HTTP_HOST']) ? $_SERVER['HTTP_HOST'] : 'localhost:8000');

$app = new App(
    Config::fromEnvironment(),
    $store,
    'Plain PHP',
    $root . '/storage',
    function (string $page, array $query = []): string {
        return '/' . ($page === 'home' ? '' : $page) . ($query !== [] ? '?' . http_build_query($query) : '');
    },
    function () use ($csrf): string {
        return '<input type="hidden" name="_token" value="' . htmlspecialchars($csrf, ENT_QUOTES) . '">';
    },
    '/assets',
    $origin
);

$app->handle($path, $request)->send();
