<?php

use CodeIgniter\Router\RouteCollection;

/** @var RouteCollection $routes */

// Meet Hour calls this from its servers: no session and no CSRF token (the signature is checked instead).
$routes->post('webhooks/receive', 'MeetHour::webhook');

// Every page of the example (Home, Settings, Meetings, ...). The pages are in meethour/src/App.php.
$routes->match(['GET', 'POST'], '/', 'MeetHour::index');
$routes->match(['GET', 'POST'], '(:segment)', 'MeetHour::index/$1');
