<?php
/**
 * @var string $room @var \MeetHour\Example\Result $view @var array<string, mixed> $schedule @var array<string, mixed> $meeting
 * @var array<string, string> $links @var \MeetHour\Example\Result $registrants @var array<int, array<string, mixed>> $registrantRows
 */
$self = $this->url('webinar', ['room' => $room]);
?>
<p><a href="<?= $this->e($this->url('webinars')) ?>">&larr; All webinars</a></p>
<?= $this->partial('result', ['result' => $view, 'what' => 'The webinar', 'planAware' => true]) ?>

<?php if ($view->ok()): ?>
<section class="mh-card">
  <div class="mh-card-header"><h2>Schedule</h2></div>
  <dl class="mh-kv">
    <dt>Room</dt><dd class="mh-mono"><?= $this->e($room) ?> <button type="button" class="mh-btn mh-btn-sm mh-btn-ghost" data-mh-copy="<?= $this->e($room) ?>">Copy</button></dd>
    <dt>Starts</dt><dd><?= $this->e($this->pick($schedule, ['startAt', 'start_time'])) ?></dd>
    <dt>Ends</dt><dd><?= $this->e($this->pick($schedule, ['endAt', 'end_time'])) ?></dd>
    <dt>Time zone</dt><dd><?= $this->e($this->pick($schedule + $meeting, ['timezone'])) ?></dd>
  </dl>
  <div class="mh-form-actions mh-mt">
    <form method="post" action="<?= $this->e($self) ?>" data-mh-confirm="Delete this webinar? The role links stop working.">
      <?= $this->csrf() ?><input type="hidden" name="action" value="delete">
      <button type="submit" class="mh-btn mh-btn-danger">Delete webinar</button>
    </form>
  </div>
</section>

<?php endif; ?>

<?php if (array_filter($links)): ?>
<section class="mh-card">
  <div class="mh-card-header"><h2>Role links</h2><span class="mh-muted">One join link per role, from webinarToken. Treat them like passwords.</span></div>
  <div class="mh-table-wrap"><table class="mh-table">
    <thead><tr><th>Role</th><th>Link</th><th><span class="mh-sr-only">Copy</span></th></tr></thead>
    <tbody>
    <?php foreach ($links as $role => $url): ?>
      <tr>
        <td><span class="mh-badge<?= $role === 'visitor' ? ' mh-badge-muted' : '' ?>"><?= $this->e(ucfirst($role)) ?></span></td>
        <td class="mh-mono" style="word-break:break-all"><?= $url !== '' ? $this->e(substr($url, 0, 70)) . (strlen($url) > 70 ? '…' : '') : '<span class="mh-muted">Not available</span>' ?></td>
        <td class="mh-actions"><?php if ($url !== ''): ?><button type="button" class="mh-btn mh-btn-sm mh-btn-secondary" data-mh-copy="<?= $this->e($url) ?>">Copy</button> <a class="mh-btn mh-btn-sm" href="<?= $this->e($url) ?>" target="_blank" rel="noopener">Open</a><?php endif; ?></td>
      </tr>
    <?php endforeach; ?>
    </tbody>
  </table></div>
</section>
<?php endif; ?>

<section class="mh-card">
  <div class="mh-card-header"><h2>Registrants</h2></div>
  <?= $this->partial('result', ['result' => $registrants, 'what' => 'The registrants', 'planAware' => true]) ?>
  <?php if ($registrants->ok() && $registrantRows === []): ?>
    <p class="mh-muted">No one has registered yet.</p>
  <?php elseif ($registrantRows !== []): ?>
    <div class="mh-table-wrap"><table class="mh-table">
      <thead><tr><th>Name</th><th>Email</th><th>Registered</th><th>Source</th></tr></thead>
      <tbody>
      <?php foreach ($registrantRows as $p): ?>
        <tr><td><?= $this->e($this->personName($p)) ?></td><td><?= $this->e($this->pick($p, ['email'])) ?></td><td><?= $this->e($this->pick($p, ['registered_at', 'created_at'])) ?></td><td><span class="mh-badge mh-badge-muted"><?= $this->e($this->pick($p, ['source'], 'api')) ?></span></td></tr>
      <?php endforeach; ?>
      </tbody>
    </table></div>
  <?php endif; ?>
  <?php if ($view->ok()): ?>
    <form class="mh-form mh-mt" method="post" action="<?= $this->e($self) ?>">
      <?= $this->csrf() ?><input type="hidden" name="action" value="registrant">
      <div class="mh-form-row">
        <div class="mh-field"><label for="r-first">First name</label><input class="mh-input" id="r-first" name="first_name" required></div>
        <div class="mh-field"><label for="r-last">Last name</label><input class="mh-input" id="r-last" name="last_name"></div>
        <div class="mh-field"><label for="r-email">Email</label><input class="mh-input" id="r-email" name="email" type="email" required></div>
      </div>
      <div class="mh-form-actions"><button type="submit" class="mh-btn mh-btn-secondary">Add registrant</button></div>
    </form>
  <?php endif; ?>
</section>
