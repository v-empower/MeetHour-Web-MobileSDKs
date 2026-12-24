<?php

/**
 * Schedule a meeting in Full HD or Ultra HD, then get a join token for it.
 *
 * Run from this folder after `composer install` and filling in constants.php:
 *
 *     php schedule-meeting-video-quality.php            # Full HD (1080)
 *     php schedule-meeting-video-quality.php 2160       # Ultra HD (2160)
 *     php schedule-meeting-video-quality.php auto       # Automatic quality
 *
 * video_quality: "auto", "1080" (Full HD), "2160" (Ultra HD / 4K), or "" for the account's Config Settings.
 * 1080 / 2160 need the meeting owner's plan (Developer, Webinar, Enterprise or Enterprise Self Host) or
 * exclusive access from Meet Hour: otherwise the API answers code 1151. An unknown value answers code 1152.
 *
 * The request is sent with Guzzle (installed with the SDK), so it works with every SDK version. With an SDK
 * version that has ScheduleMeeting::$video_quality you can set it on the ScheduleMeeting object instead.
 */

require('./vendor/autoload.php');
require('./vendor/meethour/php-sdk/src/autoload.php');
require('constants.php');

use GuzzleHttp\Client;
use MeetHourApp\Services\MHApiService;
use MeetHourApp\Types\GenerateJwt;
use MeetHourApp\Types\Login;

$videoQuality = $argv[1] ?? '1080';
$baseUrl = 'https://api.meethour.io';

if (empty($CLIENT_ID) || empty($CLIENT_SECRET) || empty($USERNAME) || empty($PASSWORD)) {
    exit("Fill in the Meet Hour credentials in constants.php first.\n");
}

$meetHourApiService = new MHApiService();
$loginResponse = $meetHourApiService->login(new Login($CLIENT_ID, $CLIENT_SECRET, $GRANT_TYPE, $USERNAME, $PASSWORD));
if (empty($loginResponse->access_token)) {
    exit('Login failed: ' . json_encode($loginResponse) . "\n");
}
$accessToken = $loginResponse->access_token;

// 1. Schedule the meeting with its own video quality.
$http = new Client(['base_uri' => $baseUrl, 'http_errors' => false]);
$response = $http->post('/api/v1.2/meeting/schedulemeeting', [
    'headers' => ['Authorization' => 'Bearer ' . $accessToken, 'Accept' => 'application/json'],
    'json' => [
        'meeting_name' => 'Product demo in ' . ($videoQuality === '2160' ? 'Ultra HD' : ($videoQuality === '1080' ? 'Full HD' : 'automatic quality')),
        'passcode' => '123456',
        'meeting_date' => date('d-m-Y', strtotime('+1 day')),
        'meeting_time' => '10:00',
        'meeting_meridiem' => 'AM',
        'duration_hr' => 1,
        'duration_min' => 0,
        'timezone' => date_default_timezone_get(),
        'options' => ['ALLOW_GUEST', 'JOIN_ANYTIME'],
        'video_quality' => $videoQuality,
    ],
]);
$meeting = json_decode((string) $response->getBody());

if (empty($meeting->success)) {
    switch ($meeting->code ?? null) {
        case 1151:
            exit("This plan does not include Full HD / Ultra HD. Upgrade to Developer, Webinar or Enterprise, or schedule with video_quality \"auto\".\n");
        case 1152:
            exit("Invalid video_quality. Use auto, 1080 or 2160, or leave it empty for the account's setting.\n");
        default:
            exit('Scheduling failed: ' . json_encode($meeting) . "\n");
    }
}

$meetingId = $meeting->data->meeting_id;
echo "Meeting scheduled: {$meetingId} (video_quality {$videoQuality})\n";

// 2. A join token. config.customResolution 1080 / 2160 is a starting quality and ceiling, not a lock
//    (720, 480, 360 or 240 still lock the meeting to that quality). The meeting's own video_quality comes first.
$jwtBody = new GenerateJwt($meetingId);
if (in_array($videoQuality, ['1080', '2160'], true)) {
    $jwtBody->config = ['customResolution' => (int) $videoQuality];
}
$jwtResponse = $meetHourApiService->generateJwt($accessToken, $jwtBody);
if (empty($jwtResponse->jwt)) {
    exit('Generate JWT failed: ' . json_encode($jwtResponse) . "\n");
}

echo "Join link: https://{$CONFERENCE_URL}/{$meetingId}?mt={$jwtResponse->jwt}\n";

// In the meeting, Ultra HD is used only in one-to-one calls and Full HD for up to two videos at once. The quality
// steps down automatically on hot or slow devices, on cameras that cannot capture it and on slow connections.
// The mobile apps receive Full HD but never send it, and do not use Ultra HD.
