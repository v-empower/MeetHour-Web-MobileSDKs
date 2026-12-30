<?php

return [

    /*
    |--------------------------------------------------------------------------
    | Third Party Services
    |--------------------------------------------------------------------------
    |
    | This file is for storing the credentials for third party services such
    | as Resend, Postmark, AWS, and more. This file provides the de facto
    | location for this type of information, allowing packages to have
    | a conventional file to locate the various service credentials.
    |
    */

    'meethour' => [
        // Developer credentials (portal.meethour.io > Developers). The SDK's service provider reads client_id and
        // client_secret from here; the rest is used by the example's pages.
        'client_id' => env('MEETHOUR_CLIENT_ID'),
        'client_secret' => env('MEETHOUR_CLIENT_SECRET'),
        'username' => env('MEETHOUR_USERNAME'),
        'password' => env('MEETHOUR_PASSWORD'),
        'api_key' => env('MEETHOUR_API_KEY'),
        'base_url' => env('MEETHOUR_BASE_URL', 'https://api.meethour.io'),
        'webhook_secret' => env('MEETHOUR_WEBHOOK_SECRET'),
        'conference_domain' => env('MEETHOUR_CONFERENCE_DOMAIN', 'meethour.io'),
        'api_release' => env('MEETHOUR_API_RELEASE', 'v2.4.6'),
    ],

    'postmark' => [
        'key' => env('POSTMARK_API_KEY'),
    ],

    'resend' => [
        'key' => env('RESEND_API_KEY'),
    ],

    'ses' => [
        'key' => env('AWS_ACCESS_KEY_ID'),
        'secret' => env('AWS_SECRET_ACCESS_KEY'),
        'region' => env('AWS_DEFAULT_REGION', 'us-east-1'),
    ],

    'slack' => [
        'notifications' => [
            'bot_user_oauth_token' => env('SLACK_BOT_USER_OAUTH_TOKEN'),
            'channel' => env('SLACK_BOT_USER_DEFAULT_CHANNEL'),
        ],
    ],

];
