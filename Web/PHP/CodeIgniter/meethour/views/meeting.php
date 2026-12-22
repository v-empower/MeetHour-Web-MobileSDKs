<?php
/**
 * @var string $meetingId @var \MeetHour\Example\Result $result @var array<string, mixed> $meeting
 * @var array<string, mixed> $settings @var array<string, mixed> $organizer
 * @var array<int, array<string, mixed>> $attendees @var array<int, array<string, mixed>> $hosts
 * @var array<int, array<string, mixed>> $occurrences @var bool $isOrganizer
 */
$tz = $this->pick($meeting, ['timezone'], 'UTC');
$recurring = (string) $this->pick($meeting, ['is_recurring'], '0') === '1';
$self = $this->url('meeting', ['meeting_id' => $meetingId]);
?>
<p><a href="<?= $this->e($this->url('meetings')) ?>">&larr; All meetings</a></p>

<?= $this->partial('result', ['result' => $result, 'what' => 'The meeting']) ?>

<?php if ($result->ok()): ?>
<section class="mh-card">
  <div class="mh-card-header">
    <h2>Details</h2>
    <?= $recurring ? '<span class="mh-badge">Recurring · ' . $this->e($this->pick($meeting, ['recurrence_type', 'recurring_type'], '')) . '</span>' : '' ?>
  </div>
  <dl class="mh-kv">
    <dt>Meeting name</dt><dd><?= $this->e($this->pick($meeting, ['topic', 'meeting_name'])) ?></dd>
    <dt>Meeting ID</dt><dd class="mh-mono"><?= $this->e($meetingId) ?> <button type="button" class="mh-btn mh-btn-sm mh-btn-ghost" data-mh-copy="<?= $this->e($meetingId) ?>">Copy</button></dd>
    <dt>Passcode</dt><dd class="mh-mono"><?= $this->e($this->pick($meeting, ['passcode', 'pcode'])) ?></dd>
    <dt>Starts</dt><dd><?= $this->e($this->pick($meeting, ['start_time', 'meeting_at'])) ?></dd>
    <dt>Time zone</dt><dd><?= $this->e($tz) ?></dd>
    <dt>Duration</dt><dd><?= $this->e($this->duration($this->pick($meeting, ['duration'], ''))) ?></dd>
    <dt>Agenda</dt><dd><?= $this->e($this->pick($meeting, ['agenda'])) ?></dd>
    <dt>Organizer</dt><dd><?= $this->e($this->pick($organizer, ['email', 'name'])) ?></dd>
    <?php foreach (['WHITE_BOARD' => 'Whiteboard', 'LIVEPAD' => 'LivePad', 'PRESENTATION_MODE' => 'Presentation mode', 'SHARE_AUDIO' => 'Share audio', 'SHARE_VIDEO' => 'Share video'] as $key => $label): ?>
      <dt><?= $this->e($label) ?></dt><dd><?= $this->onOff(isset($settings[$key]) ? $settings[$key] : null, in_array($key, ['PRESENTATION_MODE', 'SHARE_AUDIO', 'SHARE_VIDEO'], true)) ?></dd>
    <?php endforeach; ?>
  </dl>
  <div class="mh-form-actions mh-mt">
    <a class="mh-btn" href="<?= $this->e($this->url('join', ['meeting_id' => $meetingId, 'pcode' => $this->pick($meeting, ['pcode'], '')])) ?>">Join</a>
    <?php if ($isOrganizer): ?>
      <a class="mh-btn mh-btn-secondary" href="<?= $this->e($this->url('schedule', ['meeting_id' => $meetingId])) ?>">Edit</a>
      <form method="post" action="<?= $this->e($self) ?>" data-mh-confirm="Archive <?= $this->e($meetingId) ?>? It moves to the Archived tab.">
        <?= $this->csrf() ?><input type="hidden" name="action" value="archive"><input type="hidden" name="id" value="<?= $this->e($this->pick($meeting, ['id'], '0')) ?>">
        <button type="submit" class="mh-btn mh-btn-ghost">Archive</button>
      </form>
      <form method="post" action="<?= $this->e($self) ?>" data-mh-confirm="Delete <?= $this->e($meetingId) ?> and all its occurrences? This cannot be undone.">
        <?= $this->csrf() ?><input type="hidden" name="action" value="delete">
        <button type="submit" class="mh-btn mh-btn-danger">Delete</button>
      </form>
    <?php else: ?>
      <form method="post" action="<?= $this->e($self) ?>" data-mh-confirm="Decline this meeting? The organizer is told you won't attend.">
        <?= $this->csrf() ?><input type="hidden" name="action" value="decline">
        <button type="submit" class="mh-btn mh-btn-ghost">Decline</button>
      </form>
    <?php endif; ?>
  </div>
</section>

<section class="mh-card">
  <div class="mh-card-header"><h2>People</h2></div>
  <?php if ($hosts === [] && $attendees === []): ?>
    <p class="mh-muted">No one is invited yet.</p>
  <?php else: ?>
    <div class="mh-table-wrap"><table class="mh-table">
      <thead><tr><th>Name</th><th>Email</th><th>Role</th></tr></thead>
      <tbody>
      <?php foreach ($hosts as $p): ?>
        <tr><td><?= $this->e($this->personName($p)) ?></td><td><?= $this->e($this->pick($p, ['email'])) ?></td><td><span class="mh-badge">Moderator</span></td></tr>
      <?php endforeach; ?>
      <?php foreach ($attendees as $p): ?>
        <tr><td><?= $this->e($this->personName($p)) ?></td><td><?= $this->e($this->pick($p, ['email'])) ?></td><td><?= (string) $this->pick($p, ['is_host'], '0') === '1' ? '<span class="mh-badge">Moderator</span>' : 'Participant' ?></td></tr>
      <?php endforeach; ?>
      </tbody>
    </table></div>
  <?php endif; ?>
</section>

<?php if ($isOrganizer && ($recurring || $occurrences !== [])): ?>
<section class="mh-card">
  <div class="mh-card-header"><h2>Occurrences</h2><span class="mh-muted">Change or remove one date without touching the rest.</span></div>
  <?php if ($occurrences === []): ?>
    <p class="mh-muted">No occurrences were returned.</p>
  <?php else: ?>
    <div class="mh-table-wrap"><table class="mh-table">
      <thead><tr><th>#</th><th>Starts</th><th>Edit this occurrence</th><th><span class="mh-sr-only">Delete</span></th></tr></thead>
      <tbody>
      <?php foreach ($occurrences as $o):
          $oid = $this->pick($o, ['occurrence_id', 'id'], '0');
          $at = strtotime($this->pick($o, ['meeting_at', 'start_time'], ''));
          ?>
        <tr>
          <td><?= $this->e($this->pick($o, ['occurrence'], $oid)) ?></td>
          <td><?= $this->e($this->pick($o, ['meeting_at', 'start_time'])) ?></td>
          <td>
            <form class="mh-row" method="post" action="<?= $this->e($self) ?>">
              <?= $this->csrf() ?><input type="hidden" name="action" value="update_occurrence"><input type="hidden" name="occurrence_id" value="<?= $this->e($oid) ?>"><input type="hidden" name="timezone" value="<?= $this->e($tz) ?>">
              <label class="mh-sr-only" for="od-<?= $this->e($oid) ?>">Date</label>
              <input class="mh-input" id="od-<?= $this->e($oid) ?>" type="date" name="date" value="<?= $at ? date('Y-m-d', $at) : '' ?>" required>
              <label class="mh-sr-only" for="ot-<?= $this->e($oid) ?>">Time</label>
              <input class="mh-input" id="ot-<?= $this->e($oid) ?>" type="time" name="time" value="<?= $at ? date('H:i', $at) : '' ?>" required>
              <button type="submit" class="mh-btn mh-btn-sm mh-btn-secondary">Edit this occurrence</button>
            </form>
          </td>
          <td>
            <form method="post" action="<?= $this->e($self) ?>" data-mh-confirm="Delete this occurrence? The other dates stay.">
              <?= $this->csrf() ?><input type="hidden" name="action" value="delete_occurrence"><input type="hidden" name="occurrence_id" value="<?= $this->e($oid) ?>">
              <button type="submit" class="mh-btn mh-btn-sm mh-btn-ghost">Delete this occurrence</button>
            </form>
          </td>
        </tr>
      <?php endforeach; ?>
      </tbody>
    </table></div>
  <?php endif; ?>
</section>
<?php endif; ?>
<?php endif; ?>
