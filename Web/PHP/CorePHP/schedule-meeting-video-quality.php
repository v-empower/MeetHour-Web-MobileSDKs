<?php

/**
 * Schedule a meeting in Full HD or Ultra HD, then get a join link for it.
 *
 * Run from this folder after `composer install` and filling in .env (see README):
 *
 *     php schedule-meeting-video-quality.php            # Full HD (1080)
 *     php schedule-meeting-video-quality.php 2160       # Ultra HD (2160)
 *     php schedule-meeting-video-quality.php auto       # Automatic quality
 *
 * video_quality: "auto", "1080" (Full HD), "2160" (Ultra HD / 4K), or "" for the account's Config Settings.
 * 1080 / 2160 need the meeting owner's plan (Developer, Webinar, Enterprise or Enterprise Self Host) or
 * exclusive access from Meet Hour: otherwise the API answers code 1151. An unknown value answers code 1152.
 * The SDK sends fields it doesn't list as they are, so video_quality works with every 1.2 SDK build.
 */

require __DIR__ . '/vendor/autoload.php';

use MeetHour\Example\Config;
use MeetHourApp\Client\MeetHourClient;
use MeetHourApp\Exceptions\MeetHourApiException;
use MeetHourApp\Exceptions\MeetHourException;

if (is_file(__DIR__ . '/.env')) {
    Dotenv\Dotenv::createImmutable(__DIR__)->safeLoad();
}
$config = Config::fromEnvironment();
$videoQuality = $argv[1] ?? '1080';

foreach (['MEETHOUR_CLIENT_ID', 'MEETHOUR_CLIENT_SECRET', 'MEETHOUR_USERNAME', 'MEETHOUR_PASSWORD'] as $key) {
    if ($config->get($key) === '') {
        exit("Fill in {$key} in .env first.\n");
    }
}

$client = new MeetHourClient([
    'base_url' => $config->baseUrl(),
    'client_id' => $config->get('MEETHOUR_CLIENT_ID'),
    'client_secret' => $config->get('MEETHOUR_CLIENT_SECRET'),
    'user_agent' => 'meethour-php-example',
]);

try {
    $client->login(['username' => $config->get('MEETHOUR_USERNAME'), 'password' => $config->get('MEETHOUR_PASSWORD')]);

    // 1. Schedule the meeting with its own video quality.
    $label = $videoQuality === '2160' ? 'Ultra HD' : ($videoQuality === '1080' ? 'Full HD' : 'automatic quality');
    $meeting = $client->meetings->scheduleMeeting([
        'meeting_name' => 'Product demo in ' . $label,
        'passcode' => '123456',
        'meeting_date' => date('d-m-Y', strtotime('+1 day')),
        'meeting_time' => '10:00',
        'meeting_meridiem' => 'AM',
        'duration_hr' => 1,
        'duration_min' => 0,
        'timezone' => date_default_timezone_get(),
        'options' => ['ALLOW_GUEST', 'JOIN_ANYTIME'],
        'video_quality' => $videoQuality,
    ]);
    $meetingId = $meeting['data']['meeting_id'];
    echo "Meeting scheduled: {$meetingId} (video_quality {$videoQuality})\n";

    // 2. A join token. config.customResolution 1080 / 2160 is a starting quality and ceiling, not a lock
    //    (720, 480, 360 or 240 still lock the meeting to that quality). The meeting's own video_quality comes first.
    $jwtBody = ['meeting_id' => $meetingId];
    if (in_array($videoQuality, ['1080', '2160'], true)) {
        $jwtBody['config'] = ['customResolution' => (int) $videoQuality];
    }
    $jwt = $client->meetings->generateJwt($jwtBody);

    echo 'Join link: https://' . $config->conferenceDomain() . "/{$meetingId}?mt={$jwt['jwt']}\n";
} catch (MeetHourApiException $e) {
    switch ($e->getApiCode()) {
        case 1151:
            exit("This plan does not include Full HD / Ultra HD. Upgrade to Developer, Webinar or Enterprise, or use \"auto\".\n");
        case 1152:
            exit("Invalid video_quality. Use auto, 1080 or 2160, or leave it empty for the account's setting.\n");
        default:
            exit('Meet Hour API error ' . $e->getStatus() . ': ' . $e->getMessage() . "\n");
    }
} catch (MeetHourException $e) {
    exit('Meet Hour: ' . $e->getMessage() . "\n");
}

// In the meeting, Ultra HD is used only in one-to-one calls and Full HD for up to two videos at once. The quality
// steps down automatically on hot or slow devices, on cameras that cannot capture it and on slow connections.
// The mobile apps receive Full HD but never send it, and do not use Ultra HD.
