<?php

namespace MeetHour\Example;

/**
 * The Webinars page (Web/_shared/PAGES.md): the list and schedule form, and one webinar (?webinar=<meeting_id>) with
 * the Overview, Registration, Registrants, Payments and People tabs. Part of App; uses its api, view, flash and back.
 */
trait WebinarPages
{
    /** Roles a webinar link or participant can have. */
    private static $webinarRoles = ['moderator', 'panelist', 'presenter', 'participant', 'visitor'];

    /** Tabs of one webinar: key => label. */
    private static $webinarTabs = [
        'overview' => 'Overview',
        'registration' => 'Registration',
        'registrants' => 'Registrants',
        'payments' => 'Payments',
        'people' => 'People',
    ];

    /** @return array{0: string, 1: array<string, mixed>}|Response */
    private function pageWebinars(Request $r)
    {
        $room = $r->str('webinar');
        if ($room !== '') {
            return $this->webinarDetail($r, $room);
        }
        if ($r->isPost()) {
            return $this->scheduleWebinar($r);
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

    /** The old /webinar?room= address opens the same webinar on the Webinars page. */
    private function pageWebinar(Request $r): Response
    {
        $room = $r->str('room', $r->str('webinar'));

        return $this->back('webinars', $room !== '' ? ['webinar' => $room] : []);
    }

    private function scheduleWebinar(Request $r): Response
    {
        $people = [];
        foreach ((array) $r->input('people', []) as $p) {
            if (is_array($p) && (trim((string) (isset($p['email']) ? $p['email'] : '')) !== '' || trim((string) (isset($p['name']) ? $p['name'] : '')) !== '')) {
                $people[] = array_filter([
                    'name' => trim((string) (isset($p['name']) ? $p['name'] : '')),
                    'email' => trim((string) (isset($p['email']) ? $p['email'] : '')),
                    'role' => self::webinarRole(isset($p['role']) ? (string) $p['role'] : ''),
                ]);
            }
        }
        $params = [
            'title' => $r->str('title'),
            'topic' => $r->str('title'),
            'startAt' => str_replace('T', ' ', $r->str('start')),
            'endAt' => str_replace('T', ' ', $r->str('end')),
            'timezone' => $r->str('timezone', 'UTC'),
            'setup' => ['visitors' => $r->str('visitors') === '1'],
            'people' => $people,
            'notify' => $r->str('notify') === '1' ? 1 : 0,
        ];
        $mode = in_array($r->str('registration_mode'), ['none', 'page', 'external'], true) ? $r->str('registration_mode') : 'none';
        if ($mode !== 'none') {
            $params['registration'] = array_filter([
                'mode' => $mode,
                'capacity' => $r->int('capacity') > 0 ? $r->int('capacity') : null,
                'external_url' => $mode === 'external' ? $r->str('external_url') : null,
            ], function ($v) {
                return $v !== null && $v !== '';
            });
        }
        if ($r->str('video_url') !== '') {
            $params['videoSource'] = 'url';
            $params['videoUrl'] = $r->str('video_url');
        }
        $result = $this->api->call('webinars.scheduleWebinar', $params);
        $this->flash($result, 'Webinar scheduled', 'The webinar could not be scheduled');
        $room = (string) $result->get('room', $result->get('data.room', $result->get('meeting_id', '')));
        if ($result->ok() && $room !== '') {
            return $this->back('webinars', ['webinar' => $room]);
        }

        return $this->back('webinars');
    }

    /** @return array{0: string, 1: array<string, mixed>}|Response */
    private function webinarDetail(Request $r, string $room)
    {
        $tab = isset(self::$webinarTabs[$r->str('tab')]) ? $r->str('tab') : 'overview';
        if ($r->isPost()) {
            return $this->webinarAction($r, $room, $tab);
        }
        if ($tab === 'registrants' && $r->str('export') !== '') {
            $export = $this->webinarExport($room);
            if ($export !== null) {
                return $export;
            }
        }

        $view = $this->api->call('webinars.viewWebinar', ['room' => $room]);
        $schedule = (array) $view->get('schedule', $view->get('webinar', $view->get('data', [])));
        $meeting = (array) $view->get('meeting', []);
        $vars = [
            'room' => $room,
            'tab' => $tab,
            'tabs' => self::$webinarTabs,
            'roles' => self::$webinarRoles,
            'view' => $view,
            'schedule' => $schedule,
            'meeting' => $meeting,
            'title' => $this->view->pick($meeting + $schedule, ['topic', 'title'], 'Webinar ' . $room),
            'detail' => $this->store->get('webinar_detail'),
        ];
        $this->store->forget('webinar_detail');

        switch ($tab) {
            case 'overview':
                $links = [];
                // webinarToken works for any room you own, so the links are shown even if viewWebinar fails.
                if ($view->ok() || $view->kind === Result::API_ERROR) {
                    foreach (self::$webinarRoles as $role) {
                        $token = $this->api->call('webinars.webinarToken', ['room' => $room, 'role' => $role, 'name' => ucfirst($role)]);
                        $links[$role] = $token->ok() ? (string) $token->get('joinURL', $token->get('mainJoinURL', '')) : '';
                    }
                }
                $vars['links'] = $links;
                break;
            case 'registration':
                $registration = $this->api->call('webinars.viewRegistration', ['room' => $room]);
                $vars['registration'] = $registration;
                $vars['reg'] = (array) $registration->get('registration', []);
                break;
            case 'registrants':
                $list = $this->api->call('webinars.listRegistrants', ['room' => $room]);
                $vars['registrants'] = $list;
                $vars['registrantRows'] = $list->rows(['registrants', 'data.registrants', 'data']);
                $vars['groups'] = $this->api->isConnected() ? $this->api->call('contacts.listGroups')->rows(['groups', 'data.groups', 'data']) : [];
                if ($r->str('registrant') !== '') {
                    $vars['one'] = $this->api->call('webinars.viewRegistrant', ['room' => $room, 'registrant_id' => $r->int('registrant')]);
                }
                break;
            case 'payments':
                $payments = $this->api->call('webinars.listWebinarPayments', ['room' => $room]);
                $vars['payments'] = $payments;
                $vars['paymentRows'] = $payments->rows(['payments', 'data.payments', 'data']);
                break;
            case 'people':
                $people = $this->api->call('webinars.listParticipants', ['room' => $room]);
                $vars['people'] = $people;
                $vars['peopleRows'] = $people->rows(['participants', 'data.participants', 'data']);
                // The participants endpoints come with portal PR #1581; before it is deployed the API answers 404.
                $vars['peopleMissing'] = $people->kind === Result::API_ERROR && $people->status === 404;
                break;
        }

        return ['webinar', $vars];
    }

    private function webinarAction(Request $r, string $room, string $tab): Response
    {
        $back = function () use ($room, $tab): Response {
            return $this->back('webinars', ['webinar' => $room, 'tab' => $tab === 'overview' ? null : $tab]);
        };
        switch ($r->str('action')) {
            case 'delete':
                $result = $this->api->call('webinars.deleteWebinar', ['room' => $room]);
                $this->flash($result, 'Webinar deleted', 'The webinar could not be deleted');

                return $result->ok() ? $this->back('webinars') : $back();

            case 'registration':
                $params = $this->registrationParams($r, $room);
                $this->flash($this->api->call('webinars.updateRegistration', $params), 'Registration saved', 'The registration could not be saved');

                return $back();

            case 'media':
                $file = $this->sdkFile($r, 'media_file');
                if ($file === null) {
                    $this->flashText('danger', 'Choose a file to upload');

                    return $back();
                }
                $result = $this->api->call('webinars.uploadRegistrationMedia', ['room' => $room, 'kind' => in_array($r->str('kind'), ['image', 'photo', 'video'], true) ? $r->str('kind') : 'image', 'file' => $file]);
                $this->flash($result, 'Uploaded', 'The file could not be uploaded');
                if ($result->ok()) {
                    $this->store->set('webinar_detail', ['title' => 'Uploaded file', 'rows' => ['URL' => (string) $result->get('url', ''), 'Kind' => (string) $result->get('kind', '')]]);
                }

                return $back();

            case 'registrant':
                $this->flash($this->api->call('webinars.createRegistrant', [
                    'room' => $room,
                    'email' => $r->str('email'),
                    'first_name' => $r->str('first_name'),
                    'last_name' => $r->str('last_name'),
                ]), 'Registrant added', 'The registrant could not be added');

                return $back();

            case 'resend':
                $this->flash($this->api->call('webinars.resendRegistrantEmail', ['room' => $room, 'registrant_id' => $r->int('registrant_id')]), 'E-mail sent again', 'The e-mail could not be sent');

                return $back();

            case 'delete_registrants':
                $ids = $r->int('registrant_id') > 0 ? [$r->int('registrant_id')] : self::ids($r->input('registrant_ids', []));
                if ($ids === []) {
                    $this->flashText('warning', 'Select registrants first');

                    return $back();
                }
                $params = count($ids) === 1 ? ['room' => $room, 'registrant_id' => $ids[0]] : ['room' => $room, 'registrant_ids' => $ids];
                $result = $this->api->call('webinars.deleteRegistrants', $params);
                $this->flash($result, count($ids) === 1 ? 'Registrant deleted' : count($ids) . ' registrants deleted', 'The registrants could not be deleted');

                return $back();

            case 'import':
                $params = ['room' => $room];
                $rows = $this->registrantRows($r);
                if ($rows !== []) {
                    $params['registrants'] = $rows;
                }
                if ($r->int('contact_group_id') > 0) {
                    $params['contact_group_id'] = $r->int('contact_group_id');
                }
                if (count($params) === 1) {
                    $this->flashText('warning', 'Nothing to import', 'Paste or upload CSV rows with an email column, or choose a contact group.');

                    return $back();
                }
                $result = $this->api->call('webinars.importRegistrants', $params);
                $this->flash($result, 'Import finished', 'The registrants could not be imported');
                if ($result->ok()) {
                    $errors = [];
                    foreach ((array) $result->get('errors', []) as $e) {
                        $errors[] = is_array($e) ? trim((isset($e['email']) ? $e['email'] . ': ' : '') . (isset($e['message']) ? $e['message'] : '')) : (string) $e;
                    }
                    $this->store->set('webinar_detail', ['title' => 'Import result', 'rows' => [
                        'Added' => (string) $result->get('added', 0),
                        'Already registered' => (string) $result->get('already', 0),
                        'Skipped' => (string) $result->get('skipped', 0),
                        'Errors' => $errors === [] ? 'None' : implode('; ', $errors),
                    ]]);
                }

                return $back();

            case 'add_person':
                $result = $this->api->call('webinars.addParticipant', array_filter([
                    'room' => $room,
                    'name' => $r->str('name'),
                    'email' => $r->str('email'),
                    'role' => self::webinarRole($r->str('role')),
                    'initial_destination' => $r->str('initial_destination') === 'backstage' ? 'backstage' : 'main',
                    'notify' => $r->str('notify') === '1' ? 1 : 0,
                ], function ($v) {
                    return $v !== '';
                }));
                $this->flash($result, 'Person added', 'The person could not be added');

                return $back();

            case 'update_person':
                $this->flash($this->api->call('webinars.updateParticipant', [
                    'room' => $room,
                    'participant_id' => $r->str('participant_id'),
                    'role' => self::webinarRole($r->str('role')),
                    'initial_destination' => $r->str('initial_destination') === 'backstage' ? 'backstage' : 'main',
                    'notify' => $r->str('notify') === '1' ? 1 : 0,
                ]), 'Person updated', 'The person could not be updated');

                return $back();

            case 'remove_person':
                $this->flash($this->api->call('webinars.removeParticipant', [
                    'room' => $room,
                    'participant_id' => $r->str('participant_id'),
                    'notify' => $r->str('notify') === '1' ? 1 : 0,
                ]), 'Person removed', 'The person could not be removed');

                return $back();
        }

        return $back();
    }

    /**
     * The updateRegistration body from the Registration form.
     *
     * @return array<string, mixed>
     */
    private function registrationParams(Request $r, string $room): array
    {
        $levels = ['off', 'optional', 'required'];
        $fields = [];
        foreach (['phone', 'org', 'job_title', 'country'] as $f) {
            $v = $r->str('field_' . $f, 'off');
            $fields[$f] = in_array($v, $levels, true) ? $v : 'off';
        }
        $questions = [];
        foreach ((array) $r->input('questions', []) as $q) {
            if (!is_array($q) || trim((string) (isset($q['label']) ? $q['label'] : '')) === '') {
                continue;
            }
            $type = in_array(isset($q['type']) ? $q['type'] : '', ['text', 'textarea', 'number', 'select', 'checkbox'], true) ? $q['type'] : 'text';
            $question = ['label' => trim((string) $q['label']), 'type' => $type, 'required' => !empty($q['required'])];
            if ($type === 'select') {
                $question['options'] = array_values(array_filter(array_map('trim', explode(',', (string) (isset($q['options']) ? $q['options'] : '')))));
            }
            $questions[] = $question;
        }
        $mode = in_array($r->str('mode'), ['none', 'page', 'external'], true) ? $r->str('mode') : 'page';
        $params = [
            'room' => $room,
            'mode' => $mode,
            'open' => $r->str('open') === '1',
            'external_url' => $r->str('external_url'),
            'capacity' => $r->int('capacity') > 0 ? $r->int('capacity') : null,
            'closes_at' => $r->str('closes_at') !== '' ? str_replace('T', ' ', $r->str('closes_at')) : null,
            'fields' => $fields,
            'questions' => $questions,
            'highlights' => array_values(array_filter(array_map('trim', preg_split('/\R/', $r->str('highlights')) ?: []))),
            'show_speakers' => $r->str('show_speakers') === '1',
            'show_host' => $r->str('show_host') === '1',
            'show_seats_left' => $r->str('show_seats_left') === '1',
            'price' => null,
            'reminders' => array_values(array_intersect(array_map('intval', (array) $r->input('reminders', [])), [1440, 60, 15])),
        ];
        if ($r->str('paid') === '1' && (float) $r->str('price_amount') > 0) {
            $params['price'] = [
                'amount' => (float) $r->str('price_amount'),
                'currency' => strtolower($r->str('price_currency', 'usd')),
            ];
        }
        if ($r->str('remove_banner') === '1') {
            $params['remove_banner'] = true;
        }
        $banner = $this->sdkFile($r, 'banner');
        if ($banner !== null) {
            // A banner makes the SDK send the request as multipart/form-data.
            $params['banner'] = $banner;
        }

        return $params;
    }

    /**
     * An uploaded file as the SDK's Upload (sent as multipart/form-data), or null when none was chosen.
     *
     * @return \MeetHourApp\Client\Upload|null
     */
    private function sdkFile(Request $r, string $field)
    {
        if (!isset($r->files[$field]) || (int) $r->files[$field]['error'] !== UPLOAD_ERR_OK) {
            return null;
        }
        $file = $r->files[$field];
        $type = isset($file['type']) && $file['type'] !== '' ? (string) $file['type'] : null;

        // Keep the browser's file name: PHP's temporary upload name has no extension.
        return \MeetHourApp\Client\Upload::fromPath((string) $file['tmp_name'], basename((string) $file['name']), $type);
    }

    /**
     * Registrants from the pasted text or the uploaded CSV (header row with email, first_name, last_name).
     *
     * @return array<int, array<string, string>>
     */
    private function registrantRows(Request $r): array
    {
        $text = $r->str('paste');
        if (isset($r->files['csv']) && (int) $r->files['csv']['error'] === UPLOAD_ERR_OK) {
            $text .= "\n" . (string) file_get_contents((string) $r->files['csv']['tmp_name']);
        }
        $lines = array_values(array_filter(array_map('trim', preg_split('/\R/', $text) ?: [])));
        if ($lines === []) {
            return [];
        }
        $header = array_map(function ($h) {
            return str_replace(['firstname', 'lastname'], ['first_name', 'last_name'], strtolower(trim($h, " \"\xEF\xBB\xBF")));
        }, str_getcsv($lines[0], ',', '"', '\\'));
        if (!in_array('email', $header, true)) {
            $header = ['email', 'first_name', 'last_name'];
        } else {
            array_shift($lines);
        }
        $rows = [];
        foreach ($lines as $line) {
            $cells = str_getcsv($line, ',', '"', '\\');
            $row = [];
            foreach ($header as $i => $name) {
                if (in_array($name, ['email', 'first_name', 'last_name', 'phone', 'org', 'job_title', 'country'], true) && isset($cells[$i]) && trim($cells[$i]) !== '') {
                    $row[$name] = trim($cells[$i]);
                }
            }
            if (isset($row['email'])) {
                $rows[] = $row;
            }
            if (count($rows) >= 500) {
                break;
            }
        }

        return $rows;
    }

    /** exportRegistrants as a .csv download, or null (with a flash) when the call failed. */
    private function webinarExport(string $room): ?Response
    {
        $result = $this->api->call('webinars.exportRegistrants', ['room' => $room]);
        if (!$result->ok()) {
            $this->flash($result, '', 'The registrants could not be exported');

            return null;
        }
        $csv = $result->get('text', '');

        return new Response(is_string($csv) ? $csv : '', 200, [
            'Content-Type' => 'text/csv; charset=utf-8',
            'Content-Disposition' => 'attachment; filename="registrants-' . preg_replace('/[^A-Za-z0-9_-]/', '', $room) . '.csv"',
        ]);
    }

    private static function webinarRole(string $role): string
    {
        return in_array($role, self::$webinarRoles, true) ? $role : 'participant';
    }

    /**
     * An amount in minor units with its currency ("1999", "usd" => "USD 19.99"; zero-decimal currencies stay whole).
     *
     * @param mixed $amount
     */
    public static function money($amount, string $currency): string
    {
        $currency = strtoupper($currency !== '' ? $currency : 'usd');
        $zeroDecimal = ['BIF', 'CLP', 'DJF', 'GNF', 'JPY', 'KMF', 'KRW', 'MGA', 'PYG', 'RWF', 'UGX', 'VND', 'VUV', 'XAF', 'XOF', 'XPF'];
        $value = is_numeric($amount) ? (float) $amount : 0.0;

        return in_array($currency, $zeroDecimal, true)
            ? $currency . ' ' . number_format($value, 0)
            : $currency . ' ' . number_format($value / 100, 2);
    }
}
