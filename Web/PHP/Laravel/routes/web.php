<?php

use App\Http\Controllers\MeetHourController;
use Illuminate\Support\Facades\Route;

// Meet Hour calls this from its servers: no session and no CSRF token (the signature is checked instead).
Route::post('/webhooks/receive', [MeetHourController::class, 'webhook'])->name('meethour.webhook');

// Every page of the example (Home, Settings, Meetings, ...). The pages are in meethour/src/App.php.
Route::match(['get', 'post'], '/{page?}', MeetHourController::class)
    ->where('page', '[a-z][a-z-]*')
    ->name('meethour.page');
