<?php
/**
 * @var bool $connected @var bool $hasCredentials @var array<string, mixed> $stats
 * @var \MeetHour\Example\Result|null $user @var \MeetHour\Example\Result|null $dashboard
 */
$name = $user && $user->ok() ? $this->pick((array) $user->get('data', $user->get('user', [])), ['name', 'first_name', 'email'], '') : '';
?>
<section class="mh-card">
  <div class="mh-card-header">
    <h2>Connection</h2>
    <?php if ($connected): ?>
      <span class="mh-badge mh-badge-success">Connected</span>
    <?php else: ?>
      <span class="mh-badge mh-badge-muted">Not connected</span>
    <?php endif; ?>
  </div>
  <?php if ($connected): ?>
    <p>Signed in<?= $name !== '' ? ' as <strong>' . $this->e($name) . '</strong>' : '' ?>. The access token is kept on this server, in your session.</p>
  <?php elseif ($hasCredentials): ?>
    <div class="mh-alert mh-alert-warning" role="status"><strong>Could not connect with the credentials in .env</strong>Check them on the Settings page.</div>
  <?php else: ?>
    <p>This example isn't connected to Meet Hour yet. Sign up on the Developer plan or higher, copy your Client ID and
      Client Secret from <strong>Developers</strong> in the portal, then add them on the Settings page or in <code>.env</code>.</p>
  <?php endif; ?>
  <?= $this->partial('result', ['result' => $dashboard, 'what' => 'The dashboard']) ?>
</section>

<div class="mh-grid mh-grid-3 mh-mt">
  <?php foreach ($stats as $label => $value): ?>
    <div class="mh-card mh-stat"><span class="mh-stat-label"><?= $this->e($label) ?></span><span class="mh-stat-value"><?= $this->e($value) ?></span></div>
  <?php endforeach; ?>
</div>

<section class="mh-card mh-mt">
  <div class="mh-card-header"><h2>Next steps</h2></div>
  <ol>
    <li><a href="<?= $this->e($this->url('settings')) ?>">Connect your developer account</a><?= $connected ? ' <span class="mh-badge mh-badge-success">Done</span>' : '' ?></li>
    <li><a href="<?= $this->e($this->url('schedule')) ?>">Schedule a meeting</a>, then <a href="<?= $this->e($this->url('join')) ?>">join it</a> in the page.</li>
    <li>Invite <a href="<?= $this->e($this->url('contacts')) ?>">contacts</a>, look at <a href="<?= $this->e($this->url('recordings')) ?>">recordings</a> and <a href="<?= $this->e($this->url('analytics')) ?>">analytics</a>.</li>
    <li>Receive <a href="<?= $this->e($this->url('webhooks')) ?>">webhooks</a> and try any endpoint in the <a href="<?= $this->e($this->url('explorer')) ?>">API Explorer</a>.</li>
  </ol>
  <div class="mh-form-actions mh-mt">
    <a class="mh-btn" href="<?= $this->e($this->url('schedule')) ?>">Next: schedule a meeting</a>
  </div>
</section>
