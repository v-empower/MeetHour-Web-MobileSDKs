<?php
/**
 * @var bool $connected @var \MeetHour\Example\Result $result @var array<int, array<string, mixed>> $rows
 * @var bool $planMissing @var array<int, array<string, mixed>> $timezones
 */
$tz = date_default_timezone_get();
$start = date('Y-m-d\TH:i', (int) (ceil(time() / 3600) * 3600) + 86400);
$end = date('Y-m-d\TH:i', strtotime($start) + 3600);
$room = function (array $w): string {
    return $this->pick($w, ['room', 'meeting_id'], $this->pick(isset($w['schedule']) && is_array($w['schedule']) ? $w['schedule'] : [], ['room'], ''));
};
?>
<?php if ($planMissing): ?>
  <div class="mh-alert mh-alert-warning" role="status">
    <strong>Webinars need the Webinar plan</strong><?= $this->e($result->message) ?>
    <a href="https://meethour.io/pricing" target="_blank" rel="noopener">See plans and upgrade</a>
  </div>
<?php else: ?>
  <?= $this->partial('result', ['result' => $result, 'what' => 'The webinars']) ?>
<?php endif; ?>

<?php if ($result->ok()): ?>
<section class="mh-card">
  <div class="mh-card-header"><h2>Your webinars</h2></div>
  <?php if ($rows === []): ?>
    <div class="mh-empty"><h3>No webinars yet</h3><p>Schedule one below.</p></div>
  <?php else: ?>
    <div class="mh-table-wrap"><table class="mh-table">
      <thead><tr><th>Webinar</th><th>Starts</th><th>Ends</th><th><span class="mh-sr-only">Open</span></th></tr></thead>
      <tbody>
      <?php foreach ($rows as $w): $s = isset($w['schedule']) && is_array($w['schedule']) ? $w['schedule'] : $w; ?>
        <tr>
          <td><strong><?= $this->e($this->pick($w + $s, ['topic', 'title'], 'Webinar')) ?></strong><br><span class="mh-muted mh-mono"><?= $this->e($room($w)) ?></span></td>
          <td><?= $this->e($this->pick($s, ['startAt', 'start_time'])) ?></td>
          <td><?= $this->e($this->pick($s, ['endAt', 'end_time'])) ?></td>
          <td class="mh-actions"><a class="mh-btn mh-btn-sm" href="<?= $this->e($this->url('webinars', ['webinar' => $room($w)])) ?>">Open</a></td>
        </tr>
      <?php endforeach; ?>
      </tbody>
    </table></div>
  <?php endif; ?>
</section>
<?php endif; ?>

<?php if ($connected && !$planMissing): ?>
<section class="mh-schedule-layout" aria-labelledby="w-schedule">
  <form class="mh-form mh-schedule-main" method="post" action="<?= $this->e($this->url('webinars')) ?>">
    <?= $this->csrf() ?>
    <h2 id="w-schedule">Schedule a webinar</h2>
    <fieldset class="mh-section">
      <legend class="mh-section-title"><span class="mh-step">1</span>Basics</legend>
      <div class="mh-field"><label for="w-title">Title</label><input class="mh-input" id="w-title" name="title" required placeholder="Product launch"></div>
      <div class="mh-field"><label for="w-video">Prerecorded video (optional)</label><input class="mh-input" id="w-video" name="video_url" type="url" placeholder="https://… or a YouTube ID"><span class="mh-hint">Plays full screen for visitors at the start time.</span></div>
      <label class="mh-check"><input type="checkbox" name="visitors" value="1" checked> Audience (visitors watch and raise a hand to speak)</label>
    </fieldset>
    <fieldset class="mh-section">
      <legend class="mh-section-title"><span class="mh-step">2</span>When</legend>
      <div class="mh-form-row">
        <div class="mh-field"><label for="w-start">Starts</label><input class="mh-input" id="w-start" name="start" type="datetime-local" required value="<?= $this->e($start) ?>"></div>
        <div class="mh-field"><label for="w-end">Ends</label><input class="mh-input" id="w-end" name="end" type="datetime-local" required value="<?= $this->e($end) ?>"></div>
        <div class="mh-field"><label for="w-tz">Time zone</label>
          <select class="mh-select" id="w-tz" name="timezone">
            <?php if ($timezones === []): ?><option><?= $this->e($tz) ?></option><?php endif; ?>
            <?php foreach ($timezones as $zone): $value = $this->pick($zone, ['value'], ''); if ($value === '') { continue; } ?>
              <option value="<?= $this->e($value) ?>"<?= $value === $tz ? ' selected' : '' ?>><?= $this->e($this->pick($zone, ['name', 'value'])) ?></option>
            <?php endforeach; ?>
          </select>
        </div>
      </div>
    </fieldset>
    <fieldset class="mh-section">
      <legend class="mh-section-title"><span class="mh-step">3</span>Registration</legend>
      <div class="mh-form-row">
        <div class="mh-field"><label for="w-reg">Registration</label>
          <select class="mh-select" id="w-reg" name="registration_mode">
            <option value="none">None: anyone with the link joins</option>
            <option value="page">Registration page on Meet Hour</option>
            <option value="external">External page (your own form)</option>
          </select>
        </div>
        <div class="mh-field"><label for="w-cap">Capacity</label><input class="mh-input" id="w-cap" name="capacity" type="number" min="1" placeholder="No limit"></div>
        <div class="mh-field"><label for="w-ext">External registration URL</label><input class="mh-input" id="w-ext" name="external_url" type="url" placeholder="https://…"><span class="mh-hint">Only for an external page.</span></div>
      </div>
      <p class="mh-hint">Fields, questions, price and reminders are on the webinar's Registration tab.</p>
    </fieldset>
    <fieldset class="mh-section">
      <legend class="mh-section-title"><span class="mh-step">4</span>People</legend>
      <?php for ($i = 0; $i < 3; $i++): ?>
        <div class="mh-form-row">
          <div class="mh-field"><label for="p-name-<?= $i ?>">Name</label><input class="mh-input" id="p-name-<?= $i ?>" name="people[<?= $i ?>][name]"></div>
          <div class="mh-field"><label for="p-email-<?= $i ?>">Email</label><input class="mh-input" id="p-email-<?= $i ?>" name="people[<?= $i ?>][email]" type="email"></div>
          <div class="mh-field"><label for="p-role-<?= $i ?>">Role</label>
            <select class="mh-select" id="p-role-<?= $i ?>" name="people[<?= $i ?>][role]">
              <?php foreach (['panelist', 'presenter', 'moderator', 'participant', 'visitor'] as $role): ?><option value="<?= $role ?>"><?= ucfirst($role) ?></option><?php endforeach; ?>
            </select>
          </div>
        </div>
      <?php endfor; ?>
      <p class="mh-hint">You are always added as the first moderator. Leave rows empty to skip them.</p>
      <label class="mh-check"><input type="checkbox" name="notify" value="1"> Notify people (e-mail each person their role link)</label>
    </fieldset>
    <div class="mh-form-actions"><button type="submit" class="mh-btn">Schedule webinar</button></div>
  </form>
</section>
<?php endif; ?>
