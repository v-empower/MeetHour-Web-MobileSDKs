<?php

namespace MeetHour\Example;

use MeetHourApp\Client\Endpoints;
use MeetHourApp\Exceptions\MeetHourException;
use MeetHourApp\Webhooks\Webhook;

/**
 * Every page of the Meet Hour PHP examples (see Web/_shared/PAGES.md). Plain PHP, CodeIgniter and Laravel hand each
 * request to handle() and send back the Response, so the pages, titles and SDK calls are the same in every stack.
 *
 * A page method returns a Response (redirect, JSON) or [template, variables]. POST actions redirect back (with a
 * flash message and the calls they made) so a reload never repeats them.
 */
final class App
{
    /** slug => [nav label, h1, subtitle, nav section] */
    public const PAGES = [
        'home' => ['Home', 'Welcome', 'Connect your Meet Hour developer account, then schedule your first meeting.', 'Start'],
        'settings' => ['Settings', 'Settings', 'Your Meet Hour developer credentials. They stay on this server.', 'Start'],
        'meetings' => ['Meetings', 'Meetings', 'Upcoming, past, missed and archived meetings.', 'Meetings'],
        'schedule' => ['Schedule', 'Schedule', 'Create a meeting now, or schedule one for later.', 'Meetings'],
        'join' => ['Join', 'Join', 'Choose a meeting and how you want to join.', 'Meetings'],
        'contacts' => ['Contacts', 'Contacts', 'People you can invite to meetings.', 'People'],
        'hosts' => ['Hosts', 'Hosts', 'Licensed hosts on your subscription and what they may do.', 'People'],
        'recordings' => ['Recordings', 'Recordings', 'Cloud recordings of your meetings.', 'Content'],
        'transcriptions' => ['Transcriptions', 'Transcriptions', 'Meeting transcripts and your transcription quota.', 'Content'],
        'analytics' => ['Analytics', 'Analytics', 'How your meetings are used.', 'Insights'],
        'webinars' => ['Webinars', 'Webinars', 'Webinars with registration, panelists and an audience.', 'Webinars'],
        'subscription' => ['Subscription', 'Subscription', 'Your plan, licences and billing.', 'Account'],
        'notifications' => ['Notifications', 'Notifications', 'What Meet Hour has told you.', 'Account'],
        'webhooks' => ['Webhooks', 'Webhooks', 'Events Meet Hour sends to this example.', 'Developer'],
        'explorer' => ['API Explorer', 'API Explorer', 'Call any endpoint and see the raw request and response.', 'Developer'],
    ];

    /** Pages that are not in the sidebar, and the sidebar entry they belong to. */
    private const SUBPAGES = [
        'meeting' => ['meetings', 'Meeting details', 'Everything about one meeting, and its occurrences.'],
        'webinar' => ['webinars', 'Webinar', 'Schedule, role links and registrants of one webinar.'],
    ];

    public const PER_PAGE = 10;

    /** @var Api */
    private $api;
    /** @var Store */
    private $store;
    /** @var View */
    private $view;
    /** @var WebhookLog */
    private $webhooks;
    /** @var string */
    private $stack;
    /** @var callable(string, array<string, mixed>): string */
    private $urlFor;
    /** @var string */
    private $origin;

    /**
     * @param string                                         $stack     shown in the sidebar: "Plain PHP", "Laravel", ...
     * @param string                                         $dataDir   writable folder for the webhook log
     * @param callable(string, array<string, mixed>): string $urlFor    page slug + query => URL (path)
     * @param callable(): string|null                        $csrfField HTML of the framework's CSRF hidden input
     * @param string                                         $assetsUrl URL of the folder with meethour-ui.css / .js
     * @param string                                         $origin    scheme://host of the site, for the webhook URL
     */
    public function __construct(Config $config, Store $store, string $stack, string $dataDir, callable $urlFor, ?callable $csrfField, string $assetsUrl, string $origin = '')
    {
        $this->store = $store;
        $this->api = new Api($config, $store);
        $this->view = new View(dirname(__DIR__) . '/views', $urlFor, $csrfField, $assetsUrl);
        $this->webhooks = new WebhookLog($dataDir);
        $this->stack = $stack;
        $this->urlFor = $urlFor;
        $this->origin = rtrim($origin, '/');
    }

    public function api(): Api
    {
        return $this->api;
    }

    public function handle(string $page, Request $request): Response
    {
        $page = trim($page, '/');
        if ($page === '' || $page === 'index.php') {
            $page = 'home';
        }
        if ($page === 'webhooks/receive') {
            return $this->receiveWebhook($request);
        }
        $method = 'page' . str_replace(' ', '', ucwords(str_replace(['-', '/'], ' ', $page)));
        if (!isset(self::PAGES[$page]) && !isset(self::SUBPAGES[$page])) {
            return $this->layout('home', 'Page not found', 'There is no page at this address.', $this->view->render('not-found'), 404);
        }

        $this->api->autoConnect();
        $out = $this->{$method}($request);
        if ($out instanceof Response) {
            if ($out->isRedirect()) {
                $flash = (array) $this->store->get('flash', []);
                $flash['calls'] = array_merge(isset($flash['calls']) ? $flash['calls'] : [], $this->api->calls());
                $this->store->set('flash', $flash);
            }

            return $out;
        }

        list($template, $vars) = $out;
        if (isset(self::SUBPAGES[$page])) {
            list($nav, $title, $subtitle) = self::SUBPAGES[$page];
        } else {
            $nav = $page;
            $title = self::PAGES[$page][1];
            $subtitle = self::PAGES[$page][2];
        }
        if (isset($vars['title'])) {
            $title = $vars['title'];
        }
        $vars += ['connected' => $this->api->isConnected(), 'api' => $this->api];
        $content = $this->view->render($template, $vars);

        return $this->layout($nav, $title, $subtitle, $content, 200, isset($vars['actions']) ? $vars['actions'] : '');
    }

    private function layout(string $nav, string $title, string $subtitle, string $content, int $status = 200, string $actions = ''): Response
    {
        $flash = (array) $this->store->get('flash', []);
        $this->store->forget('flash');
        $calls = array_merge(isset($flash['calls']) ? $flash['calls'] : [], $this->api->calls());

        return new Response($this->view->render('layout', [
            'pages' => self::PAGES,
            'nav' => $nav,
            'title' => $title,
            'subtitle' => $subtitle,
            'content' => $content,
            'actions' => $actions,
            'stack' => $this->stack,
            'connected' => $this->api->isConnected(),
            'account' => $this->api->accountEmail(),
            'flash' => isset($flash['message']) ? $flash : null,
            'calls' => $calls,
        ]), $status);
    }

    // ----------------------------------------------------------------------------------------------- helpers

    /**
     * @param array<string, mixed> $query
     */
    private function back(string $page, array $query = []): Response
    {
        return Response::redirect(($this->urlFor)($page, $query));
    }

    private function flash(Result $result, string $success, string $failure): void
    {
        $this->store->set('flash', [
            'kind' => $result->ok() ? 'success' : ($result->kind === Result::NOT_CONNECTED ? 'warning' : 'danger'),
            'title' => $result->ok() ? $success : $failure,
            'message' => $result->ok() ? '' : $result->message,
        ]);
    }

    private function flashText(string $kind, string $title, string $message = ''): void
    {
        $this->store->set('flash', ['kind' => $kind, 'title' => $title, 'message' => $message]);
    }

    /**
     * An HTML date (Y-m-d) and time (H:i) as the API wants them: dd-mm-YYYY, hh:mm and AM/PM.
     *
     * @return array{0: string, 1: string, 2: string}
     */
    private static function apiDateTime(string $date, string $time): array
    {
        $ts = strtotime($date . ' ' . ($time !== '' ? $time : '00:00'));
        if ($ts === false) {
            return ['', '', ''];
        }

        return [date('d-m-Y', $ts), date('h:i', $ts), date('A', $ts)];
    }

    /**
     * @param mixed $value
     * @return int[]
     */
    private static function ids($value): array
    {
        if (!is_array($value)) {
            $value = $value === null || $value === '' ? [] : explode(',', (string) $value);
        }

        return array_values(array_filter(array_map('intval', $value)));
    }

    /**
     * Settings of a meeting, decoded (the API sends them as an object or as a JSON string).
     *
     * @param mixed $settings
     * @return array<string, mixed>
     */
    private static function settings($settings): array
    {
        if (is_string($settings)) {
            $settings = json_decode($settings, true);
        }

        return is_array($settings) ? $settings : [];
    }

    private function totalPages(Result $result): int
    {
        foreach (['total_pages', 'data.total_pages', 'meetings.last_page', 'contacts.last_page', 'last_page', 'pagination.total_pages'] as $path) {
            $value = $result->get($path);
            if (is_numeric($value)) {
                return max(1, (int) $value);
            }
        }

        return 1;
    }

    // ------------------------------------------------------------------------------------------------ pages

    /** @return array{0: string, 1: array<string, mixed>} */
    private function pageHome(Request $r): array
    {
        $user = null;
        $dashboard = null;
        if ($this->api->isConnected()) {
            $user = $this->api->call('account.getUserDetails');
            $dashboard = $this->api->call('account.getDashboard');
        }
        $summary = $dashboard !== null ? $dashboard->get('data.summary_report.0', $dashboard->get('data.summary_report', [])) : [];

        return ['home', [
            'user' => $user,
            'dashboard' => $dashboard,
            'stats' => [
                'Upcoming meetings' => is_array($summary) && isset($summary['total_upcoming_meeting']) ? $summary['total_upcoming_meeting'] : ($dashboard ? $dashboard->get('data.total_upcoming_meeting', '0') : '—'),
                'Contacts' => $dashboard ? $dashboard->get('data.total_user_contacts', '0') : '—',
                'Recordings' => $dashboard ? $dashboard->get('data.total_user_recordings', '0') : '—',
            ],
            'hasCredentials' => $this->api->hasCredentials(),
        ]];
    }

    /** @return array{0: string, 1: array<string, mixed>}|Response */
    private function pageSettings(Request $r)
    {
        if ($r->isPost()) {
            $action = $r->str('action');
            if ($action === 'disconnect') {
                $this->api->disconnect();
                $this->flashText('success', 'Disconnected', 'The tokens and the credentials saved in this session were removed. .env is unchanged.');

                return $this->back('settings');
            }
            if ($action === 'refresh') {
                $this->flash($this->api->refresh(), 'Access token refreshed', 'The token could not be refreshed');

                return $this->back('settings');
            }
            $this->api->saveCredentials([
                'client_id' => $r->str('client_id'),
                'client_secret' => $r->str('client_secret'),
                'username' => $r->str('username'),
                'password' => $r->str('password'),
                'api_key' => $r->str('api_key'),
            ]);
            if (!$this->api->hasCredentials()) {
                $this->flashText('warning', 'Credentials saved', 'Fill in the client ID, client secret, username and password to connect.');

                return $this->back('settings');
            }
            $this->flash($this->api->connect(), 'Connected to Meet Hour', 'Could not connect');

            return $this->back('settings');
        }

        $saved = (array) $this->store->get('settings', []);
        $config = $this->api->config();

        return ['settings', [
            'credentials' => $this->api->credentials(),
            'source' => function (string $field, string $env) use ($saved, $config): string {
                if (isset($saved[$field]) && $saved[$field] !== '') {
                    return 'Saved on this page';
                }

                return $config->get($env) !== '' ? 'From .env' : 'Not set';
            },
            'baseUrl' => $config->baseUrl(),
            'expiresAt' => $this->api->expiresAt(),
            'hasRefresh' => (string) $this->store->get('refresh_token', '') !== '',
        ]];
    }

    /** @return array{0: string, 1: array<string, mixed>}|Response */
    private function pageMeetings(Request $r)
    {
        $tabs = [
            'upcoming' => ['Upcoming', 'meetings.upcomingMeetings'],
            'completed' => ['Completed', 'meetings.completedMeetings'],
            'missed' => ['Missed', 'meetings.missedMeetings'],
            'archived' => ['Archived', 'meetings.archivedMeetings'],
        ];
        $tab = isset($tabs[$r->str('tab')]) ? $r->str('tab') : 'upcoming';
        $page = max(1, $r->int('p', 1));

        if ($r->isPost()) {
            $meetingId = $r->str('meeting_id');
            switch ($r->str('action')) {
                case 'decline':
                    // cancelMeeting is the invitee's "decline": the API refuses it (403) for the meeting's organizer.
                    $this->flash($this->api->call('meetings.cancelMeeting', ['meeting_id' => $meetingId]), 'Meeting declined', 'The meeting could not be declined');
                    break;
                case 'delete':
                    $this->flash($this->api->call('meetings.deleteMeeting', ['meeting_id' => $meetingId]), 'Meeting deleted', 'The meeting could not be deleted');
                    break;
                case 'archive':
                    $this->flash($this->api->call('meetings.archiveMeeting', ['id' => $r->int('id'), 'meeting_id' => $meetingId]), 'Meeting archived', 'The meeting could not be archived');
                    break;
            }

            return $this->back('meetings', ['tab' => $tab, 'p' => $page > 1 ? $page : null]);
        }

        $result = $this->api->call($tabs[$tab][1], ['limit' => self::PER_PAGE, 'page' => $page]);

        return ['meetings', [
            'tabs' => $tabs,
            'tab' => $tab,
            'page' => $page,
            'result' => $result,
            'rows' => $result->rows(['meetings', 'data.meetings', 'data']),
            'totalPages' => $this->totalPages($result),
            'userId' => $result->ok() ? $this->api->userId() : 0,
            'actions' => '<a class="mh-btn" href="' . $this->view->e($this->view->url('schedule')) . '">Schedule a meeting</a>',
        ]];
    }

    /** @return array{0: string, 1: array<string, mixed>}|Response */
    private function pageMeeting(Request $r)
    {
        $meetingId = $r->str('meeting_id');
        if ($meetingId === '') {
            return $this->back('meetings');
        }
        if ($r->isPost()) {
            $occurrence = $r->int('occurrence_id');
            switch ($r->str('action')) {
                case 'update_occurrence':
                    list($d, $t, $m) = self::apiDateTime($r->str('date'), $r->str('time'));
                    $this->flash($this->api->call('meetings.updateOccurrence', [
                        'meeting_id' => $meetingId,
                        'occurrence_id' => $occurrence,
                        'meeting_date' => $d,
                        'meeting_time' => $t,
                        'meeting_meridiem' => $m,
                        'timezone' => $r->str('timezone', 'UTC'),
                    ]), 'Occurrence moved', 'The occurrence could not be changed');
                    break;
                case 'delete_occurrence':
                    $this->flash($this->api->call('meetings.deleteOccurrence', ['meeting_id' => $meetingId, 'occurrence_id' => $occurrence]), 'Occurrence deleted', 'The occurrence could not be deleted');
                    break;
                case 'decline':
                    // The invitee's decline; the API refuses it (403) for the meeting's organizer.
                    $this->flash($this->api->call('meetings.cancelMeeting', ['meeting_id' => $meetingId]), 'Meeting declined', 'The meeting could not be declined');
                    break;
                case 'archive':
                    $result = $this->api->call('meetings.archiveMeeting', ['id' => $r->int('id'), 'meeting_id' => $meetingId]);
                    $this->flash($result, 'Meeting archived', 'The meeting could not be archived');
                    if ($result->ok()) {
                        return $this->back('meetings', ['tab' => 'archived']);
                    }
                    break;
                case 'delete':
                    $result = $this->api->call('meetings.deleteMeeting', ['meeting_id' => $meetingId]);
                    $this->flash($result, 'Meeting deleted', 'The meeting could not be deleted');
                    if ($result->ok()) {
                        return $this->back('meetings');
                    }
                    break;
            }

            return $this->back('meeting', ['meeting_id' => $meetingId]);
        }

        $result = $this->api->call('meetings.viewMeeting', ['meeting_id' => $meetingId]);
        $meeting = (array) $result->get('meeting', []);

        return ['meeting', [
            'meetingId' => $meetingId,
            'result' => $result,
            'meeting' => $meeting,
            'settings' => self::settings(isset($meeting['settings']) ? $meeting['settings'] : null),
            'organizer' => (array) $result->get('organizer', []),
            'attendees' => $result->rows(['meeting_attendees', 'meeting.meeting_attendees']),
            'hosts' => $result->rows(['meeting.hosts', 'hosts']),
            'occurrences' => $result->rows(['occurrences', 'meeting.occurrences']),
            'isOrganizer' => self::isOrganizer($meeting, $result->ok() ? $this->api->userId() : 0),
            'title' => isset($meeting['topic']) && $meeting['topic'] !== '' ? (string) $meeting['topic'] : 'Meeting details',
        ]];
    }

    /**
     * Whether the signed-in user organizes $meeting (its user_id). When the user's ID is unknown, the meeting is
     * treated as theirs, since the lists show the meetings they own.
     *
     * @param array<string, mixed> $meeting
     */
    public static function isOrganizer(array $meeting, int $userId): bool
    {
        return $userId === 0 || !isset($meeting['user_id']) || (int) $meeting['user_id'] === $userId;
    }

    /** @return array{0: string, 1: array<string, mixed>}|Response */
    private function pageSchedule(Request $r)
    {
        $editId = $r->str('meeting_id');
        $old = [];
        $errors = [];
        $error = null;

        if ($r->isPost()) {
            $params = $this->meetingParams($r);
            if ($editId !== '') {
                $params['meeting_id'] = $editId;
                $result = $this->api->call('meetings.editMeeting', $params);
            } else {
                $result = $this->api->call('meetings.scheduleMeeting', $params);
            }
            if ($result->ok()) {
                $data = (array) $result->get('data', []);
                $this->store->set('scheduled', [
                    'edited' => $editId !== '',
                    'topic' => isset($data['topic']) ? $data['topic'] : $params['meeting_name'],
                    'meeting_id' => isset($data['meeting_id']) ? $data['meeting_id'] : $editId,
                    'pcode' => isset($data['pcode']) ? $data['pcode'] : (isset($data['passcode']) ? $data['passcode'] : $params['passcode']),
                    'join_url' => isset($data['joinURL']) ? $data['joinURL'] : '',
                ]);

                return $this->back('schedule', ['done' => 1]);
            }
            $old = $r->post;
            $errors = $result->errors;
            $error = $result;
        }

        $scheduled = null;
        if ($r->str('done') !== '') {
            $scheduled = $this->store->get('scheduled');
            $this->store->forget('scheduled');
        }

        if ($editId !== '' && !$r->isPost()) {
            $view = $this->api->call('meetings.viewMeeting', ['meeting_id' => $editId]);
            $old = $this->formFromMeeting((array) $view->get('meeting', []));
            if (!$view->ok()) {
                $error = $view;
            }
        }

        $timezones = $this->api->call('utility.getTimezones');
        $contacts = $this->api->isConnected() ? $this->api->call('contacts.listContacts', ['limit' => 100, 'page' => 1]) : null;

        return ['schedule', [
            'editId' => $editId,
            'old' => $old,
            'errors' => $errors,
            'error' => $error,
            'scheduled' => is_array($scheduled) ? $scheduled : null,
            'timezones' => $timezones->rows(['timezones', 'data']),
            'contacts' => $contacts ? $contacts->rows(['contacts', 'data.contacts']) : [],
            'title' => $editId !== '' ? 'Edit meeting' : 'Schedule',
        ]];
    }

    /**
     * The scheduleMeeting / editMeeting body from the Schedule form.
     *
     * @return array<string, mixed>
     */
    private function meetingParams(Request $r): array
    {
        list($date, $time, $meridiem) = self::apiDateTime($r->str('date'), $r->str('time'));
        $duration = max(5, $r->int('duration', 60));
        $options = array_values(array_intersect((array) $r->input('options', []), ['ALLOW_GUEST', 'ENABLE_LOBBY', 'JOIN_ANYTIME', 'WHITE_BOARD', 'LIVEPAD']));

        $params = [
            'meeting_name' => $r->str('meeting_name'),
            'passcode' => $r->str('passcode'),
            'agenda' => $r->str('agenda'),
            'meeting_date' => $date,
            'meeting_time' => $time,
            'meeting_meridiem' => $meridiem,
            'duration_hr' => intdiv($duration, 60),
            'duration_min' => $duration % 60,
            'timezone' => $r->str('timezone', 'UTC'),
            'attend' => self::ids($r->input('attend', [])),
            'hostusers' => self::ids($r->input('hostusers', [])),
            'options' => $options,
            'presentation_mode' => $r->str('presentation_mode') === '1' ? 1 : 0,
            'share_audio' => $r->str('share_audio') === '1' ? 1 : 0,
            'share_video' => $r->str('share_video') === '1' ? 1 : 0,
            'enable_visitors_mode' => $r->str('enable_visitors_mode') === '1' ? 1 : 0,
            'default_recording_storage' => in_array($r->str('default_recording_storage'), ['Local', 'Custom', 'Dropbox', 'OneDrive'], true) ? $r->str('default_recording_storage') : 'Local',
            'send_calendar_invite' => $r->str('send_calendar_invite') === '1' ? 1 : 0,
            'is_show_portal' => 1,
            'is_recurring' => 0,
        ];

        $repeat = $r->str('recurring_type');
        if (in_array($repeat, ['daily', 'weekly', 'monthly'], true)) {
            $params['is_recurring'] = 1;
            $params['recurring_type'] = $repeat;
            $params['repeat_interval'] = min(15, max(1, $r->int('repeat_interval', 1)));
            if ($repeat === 'weekly') {
                $params['weeklyWeekDays'] = self::ids($r->input('weekdays', []));
            }
            if ($repeat === 'monthly') {
                $params['monthlyBy'] = 'BYMONTHDAY';
                $params['monthlyByDay'] = (int) substr($date, 0, 2);
            }
            if ($r->str('end_by') === 'count') {
                $params['endBy'] = 'END_TIMES';
                $params['end_times'] = max(1, $r->int('end_times', 5));
            } else {
                $params['endBy'] = 'END_DATETIME';
                $end = strtotime($r->str('end_date'));
                $params['end_date_time'] = $end !== false ? date('d-m-Y', $end) : '';
            }
        }

        return $params;
    }

    /**
     * Schedule form values from a viewMeeting answer, to edit the meeting.
     *
     * @param array<string, mixed> $m
     * @return array<string, mixed>
     */
    private function formFromMeeting(array $m): array
    {
        $settings = self::settings(isset($m['settings']) ? $m['settings'] : null);
        $start = isset($m['meeting_at']) ? strtotime((string) $m['meeting_at']) : (isset($m['start_time']) ? strtotime((string) $m['start_time']) : false);
        $options = [];
        foreach (['ALLOW_GUEST', 'ENABLE_LOBBY', 'JOIN_ANYTIME', 'WHITE_BOARD', 'LIVEPAD'] as $key) {
            if (isset($settings[$key]) && (string) $settings[$key] === '1') {
                $options[] = $key;
            }
        }
        $duration = 60;
        if (isset($m['duration']) && preg_match('/^(\d+):(\d{1,2})/', (string) $m['duration'], $d)) {
            $duration = (int) $d[1] * 60 + (int) $d[2]; // "H:M", as the API sends it
        } elseif (isset($m['duration']) && is_numeric($m['duration'])) {
            $duration = (int) round((float) $m['duration'] * 60);
        }

        return [
            'meeting_name' => isset($m['topic']) ? $m['topic'] : '',
            'passcode' => isset($m['passcode']) ? $m['passcode'] : (isset($m['pcode']) ? $m['pcode'] : ''),
            'agenda' => isset($m['agenda']) ? $m['agenda'] : '',
            'date' => $start ? date('Y-m-d', $start) : '',
            'time' => $start ? date('H:i', $start) : '',
            'duration' => $duration > 0 ? $duration : 60,
            'timezone' => isset($m['timezone']) ? $m['timezone'] : '',
            'options' => $options,
            'presentation_mode' => !isset($settings['PRESENTATION_MODE']) || (string) $settings['PRESENTATION_MODE'] === '1' ? '1' : '',
            'share_audio' => !isset($settings['SHARE_AUDIO']) || (string) $settings['SHARE_AUDIO'] === '1' ? '1' : '',
            'share_video' => !isset($settings['SHARE_VIDEO']) || (string) $settings['SHARE_VIDEO'] === '1' ? '1' : '',
            'enable_visitors_mode' => isset($settings['ENABLE_VISITORS_MODE']) && (string) $settings['ENABLE_VISITORS_MODE'] === '1' ? '1' : '',
        ];
    }

    /** @return array{0: string, 1: array<string, mixed>}|Response */
    private function pageJoin(Request $r)
    {
        $meetingId = $r->str('meeting_id');
        // A pasted join link (https://meethour.io/MH123...?pcode=...) works too.
        if (preg_match('~meethour\.io/([A-Za-z0-9]+)~', $meetingId, $m)) {
            parse_str((string) parse_url($meetingId, PHP_URL_QUERY), $q);
            $meetingId = $m[1];
            if (isset($q['pcode']) && $r->str('pcode') === '') {
                $r->query['pcode'] = $q['pcode'];
            }
        }
        $pcode = $r->str('pcode');
        $jwt = null;
        $joinError = null;
        $as = null;

        if ($r->isPost() && $meetingId !== '') {
            $mode = $r->str('mode');
            $contactId = $r->int('contact_id');
            if ($mode === 'guest') {
                $as = 'Guest';
            } else {
                $params = ['meeting_id' => $meetingId];
                if ($contactId > 0) {
                    $params['contact_id'] = $contactId;
                }
                if ($mode === 'moderator' && $contactId === 0) {
                    $params['is_host'] = 1;
                }
                $result = $this->api->call('meetings.generateJwt', $params);
                if ($result->ok() && is_string($result->get('jwt'))) {
                    $jwt = (string) $result->get('jwt');
                    $as = $mode === 'moderator' ? 'Moderator' : 'Participant';
                } else {
                    $joinError = $result;
                }
            }
        }

        $details = null;
        $people = [];
        if ($meetingId !== '' && $as === null) {
            $details = $this->api->call('meetings.viewMeeting', ['meeting_id' => $meetingId]);
            if ($details->ok()) {
                if ($pcode === '') {
                    $pcode = (string) $details->get('meeting.pcode', $details->get('meeting.passcode', ''));
                }
                $organizer = (array) $details->get('organizer', []);
                $people[] = ['mode' => 'moderator', 'contact_id' => 0, 'name' => $this->view->personName($organizer, 'Organizer'), 'role' => 'Organizer · Moderator'];
                $hostIds = [];
                foreach ($details->rows(['meeting.hosts', 'hosts']) as $host) {
                    $id = (int) $this->view->pick($host, ['id', 'contact_id'], '0');
                    $hostIds[$id] = true;
                    $people[] = ['mode' => 'moderator', 'contact_id' => $id, 'name' => $this->view->personName($host), 'role' => 'Moderator'];
                }
                foreach ($details->rows(['meeting_attendees', 'meeting.meeting_attendees']) as $a) {
                    $id = (int) $this->view->pick($a, ['contact_id', 'id'], '0');
                    if ($id > 0 && !isset($hostIds[$id])) {
                        $people[] = ['mode' => 'participant', 'contact_id' => $id, 'name' => $this->view->personName($a), 'role' => 'Participant'];
                    }
                }
            }
        }

        $config = $this->api->config();

        return ['join', [
            'meetingId' => $meetingId,
            'pcode' => $pcode,
            'details' => $details,
            'people' => $people,
            'jwt' => $jwt,
            'as' => $as,
            'joinError' => $joinError,
            'apiKey' => $this->api->credentials()['api_key'],
            'domain' => $config->conferenceDomain(),
            'release' => $config->apiRelease(),
        ]];
    }

    /** @return array{0: string, 1: array<string, mixed>}|Response */
    private function pageContacts(Request $r)
    {
        $tab = $r->str('tab') === 'groups' ? 'groups' : 'contacts';
        $groupId = $r->int('group');

        if ($r->isPost()) {
            $back = ['tab' => $tab, 'group' => $groupId ?: null];
            switch ($r->str('action')) {
                case 'save_contact':
                    $params = [
                        'firstname' => $r->str('firstname'),
                        'lastname' => $r->str('lastname'),
                        'email' => $r->str('email'),
                        'phone' => $r->str('phone'),
                        'country_code' => $r->str('country_code'),
                    ];
                    if ($r->int('contact_id') > 0) {
                        $params['contact_id'] = $r->int('contact_id');
                        $this->flash($this->api->call('contacts.editContact', $params), 'Contact saved', 'The contact could not be saved');
                    } else {
                        $this->flash($this->api->call('contacts.addContact', $params), 'Contact added', 'The contact could not be added');
                    }
                    break;
                case 'delete_contact':
                    $this->flash($this->api->call('contacts.deleteContact', ['contact_id' => $r->int('contact_id')]), 'Contact deleted', 'The contact could not be deleted');
                    break;
                case 'add_to_group':
                    $this->flash($this->api->call('contacts.addContactsToGroup', ['group_id' => $r->int('group_id'), 'contact_id' => self::ids($r->input('contact_ids', []))]), 'Contacts added to the group', 'The contacts could not be added');
                    break;
                case 'remove_from_group':
                    $this->flash($this->api->call('contacts.removeContactsFromGroup', ['group_id' => $groupId, 'contact_id' => self::ids($r->input('contact_ids', []))]), 'Contacts removed from the group', 'The contacts could not be removed');
                    break;
                case 'save_group':
                    $params = ['name' => $r->str('name'), 'description' => $r->str('description')];
                    if ($r->int('group_id') > 0) {
                        $params['group_id'] = $r->int('group_id');
                        $this->flash($this->api->call('contacts.editGroup', $params), 'Group saved', 'The group could not be saved');
                    } else {
                        $this->flash($this->api->call('contacts.addGroup', $params), 'Group added', 'The group could not be added');
                    }
                    break;
                case 'delete_group':
                    $this->flash($this->api->call('contacts.deleteGroup', ['group_id' => $r->int('group_id')]), 'Group deleted', 'The group could not be deleted');
                    $back['group'] = null;
                    break;
                case 'import':
                    $rows = $this->readCsv(isset($r->files['csv']) ? $r->files['csv'] : null);
                    if ($rows === []) {
                        $this->flashText('danger', 'Nothing to import', 'Choose a CSV file with an email column (and first_name, last_name).');
                    } else {
                        $this->flash($this->api->call('contacts.importGroupContacts', ['group_id' => $groupId, 'contacts' => $rows]), count($rows) . ' contacts sent for import', 'The contacts could not be imported');
                    }
                    break;
            }

            return $this->back('contacts', $back);
        }

        $search = $r->str('q');
        $page = max(1, $r->int('p', 1));
        $vars = ['tab' => $tab, 'search' => $search, 'page' => $page, 'groupId' => $groupId, 'editContact' => null, 'editGroup' => null];
        $groups = $this->api->call('contacts.listGroups');
        $vars['groups'] = $groups->rows(['groups', 'data.groups', 'data']);
        $vars['groupsResult'] = $groups;

        if ($tab === 'contacts') {
            $result = $search !== ''
                ? $this->api->call('contacts.searchContacts', ['search_string' => $search])
                : $this->api->call('contacts.listContacts', ['limit' => self::PER_PAGE, 'page' => $page]);
            $vars['result'] = $result;
            // listContacts answers with "contacts", searchContacts with "usercontacts".
            $vars['rows'] = $result->rows(['contacts', 'usercontacts', 'data.contacts', 'data']);
            $vars['totalPages'] = $search !== '' ? 1 : $this->totalPages($result);
            foreach ($vars['rows'] as $row) {
                if (isset($row['id']) && (int) $row['id'] === $r->int('edit')) {
                    $vars['editContact'] = $row;
                }
            }
        } else {
            $vars['result'] = $groups;
            foreach ($vars['groups'] as $g) {
                if (isset($g['id']) && (int) $g['id'] === $r->int('edit_group')) {
                    $vars['editGroup'] = $g;
                }
            }
            if ($groupId > 0) {
                $members = $this->api->call('contacts.listGroupContacts', ['group_id' => $groupId, 'limit' => 100, 'page' => 1]);
                $vars['members'] = $members->rows(['contacts', 'data.contacts', 'group_contacts', 'data']);
                $vars['membersResult'] = $members;
            }
        }

        $vars['actions'] = $this->api->isConnected()
            ? '<button type="button" class="mh-btn" onclick="document.getElementById(\'contact-dialog\').showModal()">Add contact</button>'
            : '';

        return ['contacts', $vars];
    }

    /**
     * Reads an uploaded CSV with a header row (email, first_name, last_name or name).
     *
     * @param array<string, mixed>|null $file
     * @return array<int, array<string, string>>
     */
    private function readCsv(?array $file): array
    {
        if ($file === null || !isset($file['tmp_name']) || (int) $file['error'] !== UPLOAD_ERR_OK || !is_uploaded_file((string) $file['tmp_name'])) {
            return [];
        }
        $handle = fopen((string) $file['tmp_name'], 'r');
        if ($handle === false) {
            return [];
        }
        $header = array_map(function ($h) {
            return strtolower(trim((string) $h, " \t\n\r\0\x0B\xEF\xBB\xBF"));
        }, (array) fgetcsv($handle, 0, ',', '"', '\\'));
        $rows = [];
        while (($line = fgetcsv($handle, 0, ',', '"', '\\')) !== false && count($rows) < 5000) {
            $row = [];
            foreach ($header as $i => $name) {
                $name = str_replace(['firstname', 'lastname'], ['first_name', 'last_name'], $name);
                if (in_array($name, ['email', 'first_name', 'last_name', 'name'], true) && isset($line[$i])) {
                    $row[$name] = trim((string) $line[$i]);
                }
            }
            if (isset($row['email']) && $row['email'] !== '') {
                $rows[] = $row;
            }
        }
        fclose($handle);

        return $rows;
    }

    /** @return array{0: string, 1: array<string, mixed>}|Response */
    private function pageHosts(Request $r)
    {
        $hostId = $r->int('host');
        if ($r->isPost()) {
            switch ($r->str('action')) {
                case 'add':
                    $this->flash($this->api->call('hosts.addHost', ['usercontact_id' => $r->int('usercontact_id'), 'subscription_id' => $r->str('subscription_id')]), 'Host added', 'The host could not be added');
                    break;
                case 'edit':
                    $this->flash($this->api->call('hosts.editHost', ['host_id' => $hostId, 'usercontact_id' => $r->int('usercontact_id')]), 'Host changed', 'The host could not be changed');
                    break;
                case 'delete':
                    $this->flash($this->api->call('hosts.deleteHost', ['host_id' => $r->int('host_id')]), 'Host removed', 'The host could not be removed');

                    return $this->back('hosts');
                case 'permissions':
                    $params = ['host_id' => $hostId];
                    $chosen = (array) $r->input('permissions', []);
                    foreach (self::HOST_PERMISSIONS as $key => $label) {
                        $params[$key] = in_array($key, $chosen, true) ? 1 : 0;
                    }
                    $this->flash($this->api->call('hosts.saveHostPermissions', $params), 'Permissions saved', 'The permissions could not be saved');
                    break;
            }

            return $this->back('hosts', ['host' => $hostId ?: null]);
        }

        $hosts = $this->api->call('hosts.listHosts');
        $vars = [
            'result' => $hosts,
            'rows' => $hosts->rows(['hosts', 'data.hosts', 'data']),
            'hostId' => $hostId,
            'permissionLabels' => self::HOST_PERMISSIONS,
            'host' => null,
        ];
        if ($this->api->isConnected()) {
            $vars['contacts'] = $this->api->call('contacts.listContacts', ['limit' => 100, 'page' => 1, 'exclude_hosts' => 1])->rows(['contacts', 'data.contacts']);
            $vars['subscriptions'] = $this->api->call('subscriptions.listUserSubscriptions')->rows(['subscriptions', 'data.subscriptions', 'data']);
        }
        if ($hostId > 0) {
            foreach ($vars['rows'] as $row) {
                if ((int) $this->view->pick($row, ['id', 'host_id'], '0') === $hostId) {
                    $vars['host'] = $row;
                }
            }
            $vars['catalogue'] = $this->api->call('hosts.listHostPermissions');
            $current = $this->api->call('hosts.getHostPermissions', ['host_id' => $hostId]);
            $vars['current'] = $current;
            $perm = $current->get('permissions', $current->get('data', $current->data));
            $vars['granted'] = [];
            foreach (self::HOST_PERMISSIONS as $key => $label) {
                if (is_array($perm) && isset($perm[$key]) && (string) $perm[$key] === '1') {
                    $vars['granted'][] = $key;
                }
            }
        }

        return ['hosts', $vars];
    }

    /** Host permissions accepted by hosts.saveHostPermissions. */
    private const HOST_PERMISSIONS = [
        'create_contact' => 'Create contacts',
        'get_own_contacts' => 'See own contacts',
        'get_all_contacts' => 'See all contacts',
        'get_own_recordings' => 'See own recordings',
        'get_all_recordings' => 'See all recordings',
        'get_own_analytics' => 'See own analytics',
        'get_all_analytics' => 'See all analytics',
        'get_own_invoice' => 'See own invoices',
        'get_all_invoices' => 'See all invoices',
        'config_settings' => 'Conference settings',
        'ui_settings' => 'UI settings',
        'theme_settings' => 'Theme settings',
        'developer_settings' => 'Developer settings',
    ];

    /** @return array{0: string, 1: array<string, mixed>}|Response */
    private function pageRecordings(Request $r)
    {
        $page = max(1, $r->int('p', 1));
        if ($r->isPost()) {
            if ($r->str('action') === 'delete') {
                $this->flash($this->api->call('recordings.deleteRecording', ['recording_id' => $r->int('recording_id')]), 'Recording deleted', 'The recording could not be deleted');
            } elseif ($r->str('action') === 'storage') {
                $this->flash($this->api->call('storage.saveDefaultStorage', ['default_recording_storage' => $r->str('default_recording_storage')]), 'Default storage saved', 'The default storage could not be saved');
            }

            return $this->back('recordings', ['p' => $page > 1 ? $page : null]);
        }

        $result = $this->api->call('recordings.listRecordings', ['limit' => self::PER_PAGE, 'page' => $page]);
        $play = null;
        if ($r->int('play') > 0) {
            $play = $this->api->call('recordings.getRecording', ['recording_id' => $r->int('play')]);
        }

        return ['recordings', [
            'result' => $result,
            'rows' => $result->rows(['recordings', 'data.recordings', 'video_recordings', 'data']),
            'page' => $page,
            'totalPages' => $this->totalPages($result),
            'play' => $play,
        ]];
    }

    /** @return array{0: string, 1: array<string, mixed>} */
    private function pageTranscriptions(Request $r): array
    {
        $page = max(1, $r->int('p', 1));
        $quota = $this->api->call('recordings.getTranscriptionQuota');
        $list = $this->api->call('recordings.listTranscriptions', ['limit' => self::PER_PAGE, 'page' => $page]);
        $view = $r->int('view') > 0 ? $this->api->call('recordings.viewTranscription', ['transcription_id' => $r->int('view')]) : null;

        return ['transcriptions', [
            'quota' => $quota,
            'result' => $list,
            'rows' => $list->rows(['transcriptions', 'data.transcriptions', 'data']),
            'page' => $page,
            'totalPages' => $this->totalPages($list),
            'view' => $view,
        ]];
    }

    /** @return array{0: string, 1: array<string, mixed>} */
    private function pageAnalytics(Request $r): array
    {
        $to = $r->str('to', date('Y-m-d'));
        $from = $r->str('from', date('Y-m-d', strtotime('-30 days')));
        $page = max(1, $r->int('p', 1));
        $range = ['from_date' => $from, 'to_date' => $to];

        $usage = $this->api->call('analytics.usageAnalytics', $range);
        $list = $this->api->call('analytics.listAnalytics', $range + ['limit' => self::PER_PAGE, 'page' => $page]);
        $feedback = $this->api->call('analytics.meetingFeedback', $range + ['limit' => self::PER_PAGE, 'page' => 1]);
        $meeting = null;
        $meetingV13 = null;
        if ($r->str('meeting') !== '') {
            $meeting = $this->api->call('analytics.meetingAnalytics', ['meeting_id' => $r->str('meeting')]);
            $meetingV13 = $this->api->call('analytics.meetingAnalyticsV13', ['meeting_id' => $r->str('meeting')]);
        }

        return ['analytics', [
            'from' => $from,
            'to' => $to,
            'page' => $page,
            'usage' => $usage,
            'tiles' => $this->usageTiles($usage),
            'result' => $list,
            'rows' => $list->rows(['analytics', 'data.analytics', 'meetings', 'data']),
            'totalPages' => $this->totalPages($list),
            'feedback' => $feedback,
            'feedbackRows' => $feedback->rows(['feedback', 'data.feedback', 'feedbacks', 'data']),
            'meetingId' => $r->str('meeting'),
            'meeting' => $meeting,
            'meetingV13' => $meetingV13,
        ]];
    }

    /**
     * Stat tiles from usageAnalytics: meetings, minutes and participants first, then any other totals.
     *
     * @return array<string, string>
     */
    private function usageTiles(Result $usage): array
    {
        if (!$usage->ok()) {
            return ['Meetings' => '—', 'Minutes' => '—', 'Participants' => '—'];
        }
        $flat = [];
        $walk = function ($data, string $prefix) use (&$walk, &$flat) {
            foreach ((array) $data as $key => $value) {
                if (is_array($value) && !isset($value[0]) && strlen($prefix) < 40) {
                    $walk($value, $prefix . $key . '.');
                } elseif (is_numeric($value)) {
                    $flat[$prefix . $key] = (string) $value;
                }
            }
        };
        $walk($usage->get('data', $usage->data), '');
        $tiles = [];
        foreach (['Meetings' => 'meeting', 'Minutes' => 'minute', 'Participants' => 'participant'] as $label => $needle) {
            foreach ($flat as $key => $value) {
                if (stripos($key, $needle) !== false && stripos($key, 'previous') === false && stripos($key, 'change') === false) {
                    $tiles[$label] = $value;
                    break;
                }
            }
            if (!isset($tiles[$label])) {
                $tiles[$label] = '0';
            }
        }

        return $tiles;
    }

    /** @return array{0: string, 1: array<string, mixed>}|Response */
    private function pageWebinars(Request $r)
    {
        if ($r->isPost()) {
            $tz = $r->str('timezone', 'UTC');
            $people = [];
            foreach ((array) $r->input('people', []) as $p) {
                if (is_array($p) && (isset($p['email']) && trim((string) $p['email']) !== '' || isset($p['name']) && trim((string) $p['name']) !== '')) {
                    $people[] = array_filter([
                        'name' => trim((string) (isset($p['name']) ? $p['name'] : '')),
                        'email' => trim((string) (isset($p['email']) ? $p['email'] : '')),
                        'role' => in_array(isset($p['role']) ? $p['role'] : '', ['moderator', 'panelist', 'presenter', 'participant', 'visitor'], true) ? $p['role'] : 'participant',
                    ]);
                }
            }
            $params = [
                'title' => $r->str('title'),
                'topic' => $r->str('title'),
                'startAt' => str_replace('T', ' ', $r->str('start')),
                'endAt' => str_replace('T', ' ', $r->str('end')),
                'timezone' => $tz,
                'setup' => ['visitors' => $r->str('visitors') === '1'],
                'people' => $people,
            ];
            if ($r->str('video_url') !== '') {
                $params['videoSource'] = 'url';
                $params['videoUrl'] = $r->str('video_url');
            }
            $result = $this->api->call('webinars.scheduleWebinar', $params);
            $this->flash($result, 'Webinar scheduled', 'The webinar could not be scheduled');
            $room = (string) $result->get('room', $result->get('data.room', $result->get('meeting_id', '')));
            if ($result->ok() && $room !== '') {
                return $this->back('webinar', ['room' => $room]);
            }

            return $this->back('webinars');
        }

        $list = $this->api->call('webinars.listWebinars');
        $timezones = $this->api->call('utility.getTimezones');

        return ['webinars', [
            'result' => $list,
            'rows' => $list->rows(['schedules', 'webinars', 'data.webinars', 'data']),
            'planMissing' => $list->isPlanMissing(),
            'timezones' => $timezones->rows(['timezones', 'data']),
        ]];
    }

    /** @return array{0: string, 1: array<string, mixed>}|Response */
    private function pageWebinar(Request $r)
    {
        $room = $r->str('room');
        if ($room === '') {
            return $this->back('webinars');
        }
        if ($r->isPost()) {
            if ($r->str('action') === 'delete') {
                $result = $this->api->call('webinars.deleteWebinar', ['room' => $room]);
                $this->flash($result, 'Webinar deleted', 'The webinar could not be deleted');
                if ($result->ok()) {
                    return $this->back('webinars');
                }
            } elseif ($r->str('action') === 'registrant') {
                $this->flash($this->api->call('webinars.createRegistrant', [
                    'room' => $room,
                    'email' => $r->str('email'),
                    'first_name' => $r->str('first_name'),
                    'last_name' => $r->str('last_name'),
                ]), 'Registrant added', 'The registrant could not be added');
            }

            return $this->back('webinar', ['room' => $room]);
        }

        $view = $this->api->call('webinars.viewWebinar', ['room' => $room]);
        $links = [];
        // webinarToken works for any room you own, so the links are shown even if viewWebinar fails.
        if ($view->ok() || $view->kind === Result::API_ERROR) {
            foreach (['moderator', 'panelist', 'presenter', 'participant', 'visitor'] as $role) {
                $token = $this->api->call('webinars.webinarToken', ['room' => $room, 'role' => $role, 'name' => ucfirst($role)]);
                $links[$role] = $token->ok() ? (string) $token->get('joinURL', $token->get('mainJoinURL', '')) : '';
            }
        }
        $registrants = $this->api->call('webinars.listRegistrants', ['room' => $room]);
        $schedule = (array) $view->get('schedule', $view->get('webinar', $view->get('data', [])));
        $meeting = (array) $view->get('meeting', []);

        return ['webinar', [
            'room' => $room,
            'view' => $view,
            'schedule' => $schedule,
            'meeting' => $meeting,
            'links' => $links,
            'registrants' => $registrants,
            'registrantRows' => $registrants->rows(['registrants', 'data.registrants', 'data']),
            'title' => $this->view->pick($meeting + $schedule, ['topic', 'title'], 'Webinar ' . $room),
        ]];
    }

    /** @return array{0: string, 1: array<string, mixed>}|Response */
    private function pageSubscription(Request $r)
    {
        if ($r->isPost()) {
            switch ($r->str('action')) {
                case 'quantity':
                    $this->flash($this->api->call('subscriptions.updateLicenceQuantity', ['qty' => $r->int('qty')]), 'Licence quantity updated', 'The licence quantity could not be changed');
                    break;
                case 'pause':
                    $this->flash($this->api->call('subscriptions.pauseSubscription', ['months' => $r->int('months', 1)]), 'Subscription paused', 'The subscription could not be paused');
                    break;
                case 'resume':
                    $this->flash($this->api->call('subscriptions.resumeSubscription'), 'Subscription resumed', 'The subscription could not be resumed');
                    break;
                case 'cancel':
                    $this->flash($this->api->call('subscriptions.cancelSubscription', ['cancel_type' => $r->str('cancel_type', 'end_of_period')]), 'Subscription cancelled', 'The subscription could not be cancelled');
                    break;
                case 'cancel_change':
                    $this->flash($this->api->call('subscriptions.cancelScheduledChange'), 'Scheduled change cancelled', 'The scheduled change could not be cancelled');
                    break;
                case 'switch':
                    $this->flash($this->api->call('subscriptions.switchSubscription', ['subscription_id' => $r->str('subscription_id')]), 'Switched subscription', 'Could not switch subscription');
                    break;
            }

            return $this->back('subscription');
        }

        $mine = $this->api->call('subscriptions.mySubscription');
        $features = $this->api->call('account.getCurrentSubscriptionFeatures');
        $all = $this->api->call('subscriptions.listUserSubscriptions');
        $preview = $r->str('preview') !== '' ? $this->api->call('subscriptions.refundPreview') : null;

        return ['subscription', [
            'result' => $mine,
            'sub' => (array) $mine->get('subscription', []),
            'features' => $features,
            'featureRows' => (array) $features->get('data', $features->get('features', [])),
            'all' => $all->rows(['subscriptions', 'data.subscriptions', 'data']),
            'preview' => $preview,
        ]];
    }

    /** @return array{0: string, 1: array<string, mixed>}|Response */
    private function pageNotifications(Request $r)
    {
        if ($r->isPost()) {
            if ($r->str('action') === 'read_all') {
                $this->flash($this->api->call('notifications.markNotificationsRead', ['ids' => self::ids($r->input('ids', [])), 'all' => 1]), 'Marked as read', 'Could not mark the notifications as read');
            } elseif ($r->str('action') === 'settings') {
                $params = [];
                foreach (['email_notification', 'sms_notification', 'push_notification', 'participant_notify_email'] as $key) {
                    $params[$key] = $r->str($key) === '1' ? 1 : 0;
                }
                $this->store->set('notification_settings', $params);
                $this->flash($this->api->call('notifications.saveNotificationSettings', $params), 'Notification settings saved', 'The settings could not be saved');
            }

            return $this->back('notifications');
        }

        $result = $this->api->call('notifications.notificationCentre', ['limit' => 20, 'page' => 1]);
        $rows = $result->rows(['notifications', 'data.notifications', 'data']);
        $settings = (array) $this->store->get('notification_settings', []);
        foreach (['email_notification', 'sms_notification', 'push_notification', 'participant_notify_email'] as $key) {
            $value = $result->get('settings.' . $key, $result->get($key));
            if ($value !== null) {
                $settings[$key] = (int) $value;
            }
        }

        return ['notifications', [
            'result' => $result,
            'rows' => $rows,
            'settings' => $settings,
        ]];
    }

    /** @return array{0: string, 1: array<string, mixed>}|Response */
    private function pageWebhooks(Request $r)
    {
        $secret = $this->api->config()->get('MEETHOUR_WEBHOOK_SECRET');
        if ($r->isPost()) {
            if ($r->str('action') === 'clear') {
                $this->webhooks->clear();
                $this->flashText('success', 'Event log cleared');
            } elseif ($r->str('action') === 'test') {
                // Signs a sample event with your secret and runs it through the same receiver code.
                $raw = (string) json_encode([
                    'event_type' => Webhook::JOIN_MEETING,
                    'event_id' => 'test-' . bin2hex(random_bytes(4)),
                    'timestamp' => gmdate('c'),
                    'data' => ['meeting_id' => 'MH0000000000', 'name' => 'Test participant', 'email' => 'test@example.com'],
                ]);
                $signature = $secret !== '' ? hash_hmac('sha256', $raw, $secret) : '';
                $response = $this->receiveWebhook(new Request('POST', [], [], [], $raw, ['x-signature' => $signature]));
                $this->flashText($response->status === 200 ? 'success' : 'warning', 'Test event sent', $response->status === 200 ? 'The signature matched.' : 'Rejected: set MEETHOUR_WEBHOOK_SECRET in .env.');
            }

            return $this->back('webhooks');
        }

        $path = ($this->urlFor)('webhooks/receive', []);

        return ['webhooks', [
            'receiver' => preg_match('~^https?://~', $path) ? $path : $this->origin . $path,
            'isLocal' => (bool) preg_match('~//(localhost|127\.|0\.0\.0\.0|\[::1\])~', $this->origin),
            'hasSecret' => $secret !== '',
            'events' => $this->webhooks->all(),
            'writable' => $this->webhooks->isWritable(),
        ]];
    }

    /**
     * The webhook receiver (POST {base}/webhooks/receive). Verifies X-Signature with MEETHOUR_WEBHOOK_SECRET,
     * stores the event for the Webhooks page and answers 200, or 400 when the signature doesn't match.
     */
    public function receiveWebhook(Request $r): Response
    {
        if (!$r->isPost()) {
            return Response::json(['message' => 'Send webhooks here with POST.'], 405);
        }
        $secret = $this->api->config()->get('MEETHOUR_WEBHOOK_SECRET');
        $signature = $r->header('x-signature');
        $verified = $secret !== '' && Webhook::verifySignature($r->rawBody, $signature, $secret);
        $event = null;
        try {
            $event = Webhook::parseEvent($r->rawBody);
        } catch (MeetHourException $e) {
            $event = null;
        }
        $note = $verified ? 'Signature matches' : ($secret === '' ? 'MEETHOUR_WEBHOOK_SECRET is not set' : ($signature ? 'Signature does not match' : 'No X-Signature header'));
        $this->webhooks->add($event, $verified, $r->rawBody, $note);

        if (!$verified || $event === null) {
            return Response::json(['received' => false, 'message' => $event === null ? 'Not a Meet Hour webhook payload.' : $note], 400);
        }

        return Response::json(['received' => true]);
    }

    /** @return array{0: string, 1: array<string, mixed>} */
    private function pageExplorer(Request $r): array
    {
        $groups = [];
        foreach (Endpoints::ALL as $name => $def) {
            $groups[$def['module']][$name] = $def;
        }
        ksort($groups);
        $endpoint = $r->str('endpoint', 'upcomingMeetings');
        if (!isset(Endpoints::ALL[$endpoint])) {
            $endpoint = 'upcomingMeetings';
        }
        $def = Endpoints::ALL[$endpoint];
        $template = [];
        foreach ($def['required'] as $field) {
            if (!in_array($field, ['client_id', 'client_secret', 'username', 'password', 'refresh_token'], true)) {
                $template[$field] = '';
            }
        }
        $body = $r->isPost() ? $r->str('body', '{}') : (string) json_encode($template === [] ? new \stdClass() : $template, JSON_PRETTY_PRINT);
        $result = null;
        $parseError = null;
        if ($r->isPost()) {
            $decoded = json_decode($body === '' ? '{}' : $body, true);
            if (!is_array($decoded)) {
                $parseError = 'The body is not valid JSON: ' . json_last_error_msg() . '.';
            } elseif (in_array($endpoint, ['login', 'refreshToken'], true)) {
                $parseError = 'Use the Settings page to sign in: login and refreshToken are not sent from here, so your password stays out of the page.';
            } else {
                $result = $this->api->call($endpoint, $decoded);
            }
        }
        $calls = $this->api->calls();

        return ['explorer', [
            'groups' => $groups,
            'endpoint' => $endpoint,
            'def' => $def,
            'body' => $body,
            'result' => $result,
            'parseError' => $parseError,
            'last' => $calls !== [] ? $calls[count($calls) - 1] : null,
        ]];
    }
}
