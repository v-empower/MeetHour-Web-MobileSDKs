<?php
/**
 * @var bool $connected @var string $editId @var array<string, mixed> $old @var array<string, mixed> $errors
 * @var \MeetHour\Example\Result|null $error @var array<string, mixed>|null $scheduled
 * @var array<int, array<string, mixed>> $timezones @var array<int, array<string, mixed>> $contacts
 */
$fresh = $old === [];
$val = function (string $key, $default = '') use ($old) {
    return array_key_exists($key, $old) ? $old[$key] : $default;
};
$checked = function (string $key, bool $default) use ($old, $fresh): string {
    $on = $fresh ? $default : (isset($old[$key]) && (string) $old[$key] === '1');

    return $on ? ' checked' : '';
};
$options = (array) $val('options', $fresh ? ['ALLOW_GUEST', 'WHITE_BOARD', 'LIVEPAD'] : []);
$attend = array_map('strval', (array) $val('attend', []));
$hostusers = array_map('strval', (array) $val('hostusers', []));
$weekdays = array_map('strval', (array) $val('weekdays', []));
$tz = (string) $val('timezone', date_default_timezone_get());
$repeat = (string) $val('recurring_type', '');
$invalid = function (string $field) use ($errors): string {
    return isset($errors[$field]) ? ' aria-invalid="true"' : '';
};
$action = $this->url('schedule', ['meeting_id' => $editId]);
?>
<?php if ($scheduled): ?>
  <section class="mh-card">
    <div class="mh-alert mh-alert-success"><strong><?= $scheduled['edited'] ? 'Meeting updated' : 'Meeting scheduled' ?></strong>Share the link or choose how to join.</div>
    <dl class="mh-kv">
      <dt>Meeting name</dt><dd><?= $this->e($scheduled['topic']) ?></dd>
      <dt>Meeting ID</dt><dd class="mh-mono"><?= $this->e($scheduled['meeting_id']) ?> <button type="button" class="mh-btn mh-btn-sm mh-btn-ghost" data-mh-copy="<?= $this->e($scheduled['meeting_id']) ?>">Copy</button></dd>
      <dt>Passcode</dt><dd class="mh-mono"><?= $this->e($scheduled['pcode']) ?></dd>
      <dt>Join link</dt><dd><?php if ($scheduled['join_url'] !== ''): ?><a href="<?= $this->e($scheduled['join_url']) ?>" target="_blank" rel="noopener"><?= $this->e($scheduled['join_url']) ?></a> <button type="button" class="mh-btn mh-btn-sm mh-btn-ghost" data-mh-copy="<?= $this->e($scheduled['join_url']) ?>">Copy</button><?php else: ?>—<?php endif; ?></dd>
    </dl>
    <div class="mh-form-actions mh-mt">
      <a class="mh-btn mh-btn-secondary" href="<?= $this->e($this->url('meeting', ['meeting_id' => $scheduled['meeting_id']])) ?>">View meeting</a>
      <a class="mh-btn" href="<?= $this->e($this->url('join', ['meeting_id' => $scheduled['meeting_id'], 'pcode' => $scheduled['pcode']])) ?>">Choose how to join</a>
    </div>
  </section>
<?php endif; ?>

<?php if (!$connected): ?>
  <div class="mh-alert mh-alert-warning" role="status"><strong>Not connected</strong>You can fill in the form, but scheduling needs a connection. <a href="<?= $this->e($this->url('settings')) ?>">Go to Settings</a></div>
<?php endif; ?>

<?php if ($error): ?>
  <div class="mh-alert mh-alert-danger" role="alert"><strong>The meeting could not be <?= $editId !== '' ? 'saved' : 'scheduled' ?></strong><?= $this->e($error->message) ?></div>
<?php endif; ?>

<div class="mh-schedule-layout">
  <form class="mh-form mh-schedule-main" method="post" action="<?= $this->e($action) ?>">
    <?= $this->csrf() ?>
    <fieldset class="mh-section">
      <legend class="mh-section-title"><span class="mh-step">1</span>Basics</legend>
      <?php if ($editId !== ''): ?>
        <p class="mh-muted">Editing <span class="mh-mono"><?= $this->e($editId) ?></span></p>
      <?php endif; ?>
      <div class="mh-form-row">
        <div class="mh-field"><label for="f-name">Meeting name</label><input class="mh-input" id="f-name" name="meeting_name" required maxlength="191" placeholder="Weekly sync" value="<?= $this->e($val('meeting_name')) ?>"<?= $invalid('meeting_name') ?>><?= $this->fieldError($errors, 'meeting_name') ?></div>
        <div class="mh-field"><label for="f-pass">Passcode</label><input class="mh-input" id="f-pass" name="passcode" required minlength="6" maxlength="20" placeholder="At least 6 characters" value="<?= $this->e($val('passcode', $fresh ? (string) random_int(100000, 999999) : '')) ?>"<?= $invalid('passcode') ?>><?= $this->fieldError($errors, 'passcode') ?></div>
      </div>
      <div class="mh-field"><label for="f-agenda">Agenda</label><textarea class="mh-textarea" id="f-agenda" name="agenda" rows="2" placeholder="Optional"><?= $this->e($val('agenda')) ?></textarea></div>
    </fieldset>

    <fieldset class="mh-section">
      <legend class="mh-section-title"><span class="mh-step">2</span>When</legend>
      <div class="mh-form-row">
        <div class="mh-field"><label for="f-date">Date</label><input class="mh-input" id="f-date" name="date" type="date" required value="<?= $this->e($val('date', date('Y-m-d'))) ?>"<?= $invalid('meeting_date') ?>><?= $this->fieldError($errors, 'meeting_date') ?></div>
        <div class="mh-field"><label for="f-time">Time</label><input class="mh-input" id="f-time" name="time" type="time" required value="<?= $this->e($val('time', date('H:i', (int) (ceil(time() / 900) * 900)))) ?>"<?= $invalid('meeting_time') ?>><?= $this->fieldError($errors, 'meeting_time') ?></div>
        <div class="mh-field"><label for="f-dur">Duration</label>
          <select class="mh-select" id="f-dur" name="duration">
            <?php foreach ([15 => '15 min', 30 => '30 min', 45 => '45 min', 60 => '1 h', 90 => '1 h 30 min', 120 => '2 h', 180 => '3 h', 240 => '4 h'] as $min => $label): ?>
              <option value="<?= $min ?>"<?= (int) $val('duration', 60) === $min ? ' selected' : '' ?>><?= $label ?></option>
            <?php endforeach; ?>
          </select>
        </div>
        <div class="mh-field"><label for="f-tz">Time zone</label>
          <select class="mh-select" id="f-tz" name="timezone"<?= $invalid('timezone') ?>>
            <?php if ($timezones === []): ?>
              <option value="<?= $this->e($tz) ?>"><?= $this->e($tz) ?></option>
            <?php endif; ?>
            <?php foreach ($timezones as $zone):
                $value = $this->pick($zone, ['value', 'timezone', 'tz'], '');
                if ($value === '') { continue; } ?>
              <option value="<?= $this->e($value) ?>"<?= $value === $tz ? ' selected' : '' ?>><?= $this->e($this->pick($zone, ['name', 'label', 'value'])) ?></option>
            <?php endforeach; ?>
          </select><?= $this->fieldError($errors, 'timezone') ?>
        </div>
      </div>
      <fieldset class="mh-fieldset">
        <legend>Repeat</legend>
        <div class="mh-form-row">
          <div class="mh-field"><label for="f-rep">Repeats</label>
            <select class="mh-select" id="f-rep" name="recurring_type">
              <?php foreach (['' => 'Does not repeat', 'daily' => 'Daily', 'weekly' => 'Weekly', 'monthly' => 'Monthly (same day of the month)'] as $key => $label): ?>
                <option value="<?= $key ?>"<?= $repeat === $key ? ' selected' : '' ?>><?= $label ?></option>
              <?php endforeach; ?>
            </select>
          </div>
          <div class="mh-field"><label for="f-int">Every</label><input class="mh-input" id="f-int" name="repeat_interval" type="number" min="1" max="15" value="<?= $this->e($val('repeat_interval', '1')) ?>"><span class="mh-hint">Days, weeks or months (1–15).</span></div>
          <div class="mh-field"><label for="f-endby">Ends</label>
            <select class="mh-select" id="f-endby" name="end_by">
              <option value="date"<?= $val('end_by', 'date') === 'date' ? ' selected' : '' ?>>On a date</option>
              <option value="count"<?= $val('end_by') === 'count' ? ' selected' : '' ?>>After a number of times</option>
            </select>
          </div>
          <div class="mh-field"><label for="f-end">End date</label><input class="mh-input" id="f-end" name="end_date" type="date" value="<?= $this->e($val('end_date', date('Y-m-d', strtotime('+1 month')))) ?>"></div>
          <div class="mh-field"><label for="f-times">Times</label><input class="mh-input" id="f-times" name="end_times" type="number" min="1" max="60" value="<?= $this->e($val('end_times', '5')) ?>"></div>
        </div>
        <p class="mh-hint mh-mt">Weekly meetings repeat on these days:</p>
        <div class="mh-checks">
          <?php foreach (['1' => 'Sun', '2' => 'Mon', '3' => 'Tue', '4' => 'Wed', '5' => 'Thu', '6' => 'Fri', '7' => 'Sat'] as $day => $label): ?>
            <label class="mh-check"><input type="checkbox" name="weekdays[]" value="<?= $day ?>"<?= in_array((string) $day, $weekdays, true) ? ' checked' : '' ?>> <?= $label ?></label>
          <?php endforeach; ?>
        </div>
        <?= $this->fieldError($errors, 'weeklyWeekDays') ?>
      </fieldset>
    </fieldset>

    <fieldset class="mh-section">
      <legend class="mh-section-title"><span class="mh-step">3</span>People</legend>
      <?php if ($contacts === []): ?>
        <p class="mh-muted">No contacts to invite yet. <a href="<?= $this->e($this->url('contacts')) ?>">Add contacts</a> first.</p>
      <?php else: ?>
        <div class="mh-form-row">
          <div class="mh-field"><label for="f-attend">Participants</label>
            <select class="mh-select" id="f-attend" name="attend[]" multiple size="5">
              <?php foreach ($contacts as $c): $cid = (string) $this->pick($c, ['id'], ''); ?>
                <option value="<?= $this->e($cid) ?>"<?= in_array($cid, $attend, true) ? ' selected' : '' ?>><?= $this->e($this->personName($c) . ' · ' . $this->pick($c, ['email'], '')) ?></option>
              <?php endforeach; ?>
            </select><span class="mh-hint">Ctrl/Cmd-click to choose several.</span>
          </div>
          <div class="mh-field"><label for="f-hosts">Moderators</label>
            <select class="mh-select" id="f-hosts" name="hostusers[]" multiple size="5">
              <?php foreach ($contacts as $c): $cid = (string) $this->pick($c, ['id'], ''); ?>
                <option value="<?= $this->e($cid) ?>"<?= in_array($cid, $hostusers, true) ? ' selected' : '' ?>><?= $this->e($this->personName($c) . ' · ' . $this->pick($c, ['email'], '')) ?></option>
              <?php endforeach; ?>
            </select><span class="mh-hint">They can join as moderators.</span>
          </div>
        </div>
      <?php endif; ?>
    </fieldset>

    <fieldset class="mh-section">
      <legend class="mh-section-title"><span class="mh-step">4</span>Meeting tools</legend>
      <div class="mh-tools">
        <label class="mh-tool"><span class="mh-tool-mark">W</span><span>Whiteboard</span><input type="checkbox" name="options[]" value="WHITE_BOARD"<?= in_array('WHITE_BOARD', $options, true) ? ' checked' : '' ?>></label>
        <label class="mh-tool"><span class="mh-tool-mark mh-tool-mark-warning">L</span><span>LivePad</span><input type="checkbox" name="options[]" value="LIVEPAD"<?= in_array('LIVEPAD', $options, true) ? ' checked' : '' ?>></label>
        <label class="mh-tool"><span class="mh-tool-mark mh-tool-mark-success">P</span><span>Presentation mode</span><input type="checkbox" name="presentation_mode" value="1"<?= $checked('presentation_mode', true) ?>></label>
        <label class="mh-tool"><span class="mh-tool-mark mh-tool-mark-violet">A</span><span>Share audio</span><input type="checkbox" name="share_audio" value="1"<?= $checked('share_audio', true) ?>></label>
        <label class="mh-tool"><span class="mh-tool-mark">V</span><span>Share video</span><input type="checkbox" name="share_video" value="1"<?= $checked('share_video', true) ?>></label>
      </div>
      <div class="mh-checks">
        <?php foreach (['ALLOW_GUEST' => 'Guests can join', 'ENABLE_LOBBY' => 'Lobby', 'JOIN_ANYTIME' => 'Join anytime'] as $key => $label): ?>
          <label class="mh-check"><input type="checkbox" name="options[]" value="<?= $key ?>"<?= in_array($key, $options, true) ? ' checked' : '' ?>> <?= $label ?></label>
        <?php endforeach; ?>
        <label class="mh-check"><input type="checkbox" name="send_calendar_invite" value="1"<?= $checked('send_calendar_invite', true) ?>> Send calendar invite</label>
      </div>
      <div class="mh-form-row">
        <div class="mh-field"><label for="f-storage">Recording storage</label>
          <select class="mh-select" id="f-storage" name="default_recording_storage">
            <?php foreach (['Local' => 'Meet Hour cloud', 'Custom' => 'Your AWS S3 bucket', 'Dropbox' => 'Dropbox', 'OneDrive' => 'OneDrive'] as $key => $label): ?>
              <option value="<?= $key ?>"<?= $val('default_recording_storage', 'Local') === $key ? ' selected' : '' ?>><?= $label ?></option>
            <?php endforeach; ?>
          </select>
        </div>
      </div>
      <p class="mh-hint">Unchecked tools are sent as 0. Moderators always have Presentation mode, Share audio and Share video in the meeting.</p>
    </fieldset>

    <div class="mh-form-actions">
      <a class="mh-btn mh-btn-secondary" href="<?= $this->e($this->url('meetings')) ?>">Cancel</a>
      <button type="submit" class="mh-btn"><?= $editId !== '' ? 'Save changes' : 'Schedule a meeting' ?></button>
    </div>
  </form>
</div>
