<?php
/**
 * @var bool $connected @var bool $hasCredentials @var array<string, mixed> $stats
 * @var \MeetHour\Example\Result|null $user @var \MeetHour\Example\Result|null $dashboard
 * @var \MeetHour\Example\Result|null $upcoming @var array<string, mixed>|null $next
 */
$quick = [
    ['schedule', 'Schedule a meeting', 'Now or for later', 'light'],
    ['join', 'Join a meeting', 'By meeting ID', 'warning'],
    ['contacts', 'Contacts', 'People you invite', 'success'],
    ['recordings', 'Recordings', 'Cloud recordings', 'violet'],
];
?>
<?php if ($connected): ?>
  <?= $this->partial('result', ['result' => $upcoming, 'what' => 'The next meeting']) ?>
  <section class="mh-next-meeting" aria-label="Next meeting">
    <?php if ($next):
        $id = $this->pick($next, ['meeting_id'], '');
        list($day, $time) = $this->when($next);
        ?>
      <div>
        <div class="mh-next-meeting-label">Next meeting</div>
        <div class="mh-next-meeting-title"><?= $this->e($this->pick($next, ['topic', 'meeting_name'], 'Untitled meeting')) ?></div>
        <div class="mh-next-meeting-meta"><?= $this->e(implode(' · ', array_filter([$day, $time, $id]))) ?></div>
      </div>
      <div class="mh-btn-group">
        <a class="mh-btn mh-btn-light" href="<?= $this->e($this->url('join', ['meeting_id' => $id, 'pcode' => $this->pick($next, ['pcode'], '')])) ?>"><i class="mh-ico mh-ico-join" aria-hidden="true"></i>Join now</a>
        <a class="mh-btn mh-btn-secondary" href="<?= $this->e($this->url('meetings')) ?>">All meetings</a>
      </div>
    <?php else: ?>
      <div>
        <div class="mh-next-meeting-label">Next meeting</div>
        <div class="mh-next-meeting-title">No upcoming meetings</div>
        <div class="mh-next-meeting-meta mh-empty-next">Schedule one now or for later.</div>
      </div>
      <div class="mh-btn-group">
        <a class="mh-btn mh-btn-light" href="<?= $this->e($this->url('schedule')) ?>"><i class="mh-ico mh-ico-plus" aria-hidden="true"></i>Schedule a meeting</a>
        <a class="mh-btn mh-btn-secondary" href="<?= $this->e($this->url('meetings')) ?>">All meetings</a>
      </div>
    <?php endif; ?>
  </section>
<?php else: ?>
  <section class="mh-card">
    <div class="mh-card-header">
      <h2>Connect your account</h2>
      <span class="mh-badge mh-badge-muted">Not connected</span>
    </div>
    <?php if ($hasCredentials): ?>
      <div class="mh-alert mh-alert-warning" role="status"><strong>Could not connect with the credentials in .env</strong>Check them on the Settings page.</div>
    <?php else: ?>
      <p>This example isn't connected to Meet Hour yet. Sign up on the Developer plan or higher, copy your Client ID and
        Client Secret from <strong>Developers</strong> in the portal, then add them on the Settings page or in <code>.env</code>.</p>
    <?php endif; ?>
    <div class="mh-form-actions mh-mt">
      <a class="mh-btn" href="<?= $this->e($this->url('settings')) ?>"><i class="mh-ico mh-ico-settings" aria-hidden="true"></i>Go to Settings</a>
    </div>
  </section>
<?php endif; ?>

<div class="mh-quick-actions">
  <?php foreach ($quick as $q): ?>
    <a class="mh-quick" href="<?= $this->e($this->url($q[0])) ?>"><span class="mh-icon-chip mh-icon-chip-sm mh-icon-chip-<?= $q[3] ?>"><i class="mh-ico mh-ico-<?= $q[0] ?>" aria-hidden="true"></i></span><span><?= $this->e($q[1]) ?><small><?= $this->e($q[2]) ?></small></span></a>
  <?php endforeach; ?>
</div>

<?= $this->partial('result', ['result' => $dashboard, 'what' => 'The dashboard']) ?>
<div class="mh-grid mh-grid-3">
  <?php foreach ($stats as $label => $value): ?>
    <div class="mh-card mh-stat"><span class="mh-stat-label"><?= $this->e($label) ?></span><span class="mh-stat-value"><?= $this->e($value) ?></span></div>
  <?php endforeach; ?>
</div>

<?php if (!$connected): ?>
<section class="mh-card">
  <div class="mh-card-header"><h2>Next steps</h2></div>
  <ol>
    <li><a href="<?= $this->e($this->url('settings')) ?>">Connect your developer account</a></li>
    <li><a href="<?= $this->e($this->url('schedule')) ?>">Schedule a meeting</a>, then <a href="<?= $this->e($this->url('join')) ?>">join it</a> in the page.</li>
    <li>Invite <a href="<?= $this->e($this->url('contacts')) ?>">contacts</a>, look at <a href="<?= $this->e($this->url('recordings')) ?>">recordings</a> and <a href="<?= $this->e($this->url('analytics')) ?>">analytics</a>.</li>
    <li>Receive <a href="<?= $this->e($this->url('webhooks')) ?>">webhooks</a> and try any endpoint in the <a href="<?= $this->e($this->url('explorer')) ?>">API Explorer</a>.</li>
  </ol>
</section>
<?php endif; ?>
