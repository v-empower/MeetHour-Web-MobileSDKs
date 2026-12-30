<?php
/**
 * @var bool $connected @var \MeetHour\Example\Result $result @var array<int, array<string, mixed>> $rows
 * @var array<string, int> $settings
 */
$unread = [];
foreach ($rows as $n) {
    $read = $this->pick($n, ['is_read', 'read'], '') === '1' || $this->pick($n, ['read_at'], '') !== '';
    if (!$read) {
        $unread[] = $this->pick($n, ['id'], '');
    }
}
?>
<section class="mh-card">
  <div class="mh-card-header">
    <h2>Notification centre <?= $unread !== [] ? '<span class="mh-badge mh-badge-warning">' . count($unread) . ' unread</span>' : '' ?></h2>
    <?php if ($rows !== []): ?>
      <form method="post" action="<?= $this->e($this->url('notifications')) ?>">
        <?= $this->csrf() ?><input type="hidden" name="action" value="read_all">
        <?php foreach ($unread as $id): ?><input type="hidden" name="ids[]" value="<?= $this->e($id) ?>"><?php endforeach; ?>
        <button type="submit" class="mh-btn mh-btn-sm mh-btn-secondary"<?= $unread === [] ? ' disabled' : '' ?>>Mark all read</button>
      </form>
    <?php endif; ?>
  </div>
  <?= $this->partial('result', ['result' => $result, 'what' => 'The notifications']) ?>
  <?php if ($result->ok() && $rows === []): ?>
    <div class="mh-empty"><h3>No notifications</h3><p>Meeting reminders and account messages appear here.</p></div>
  <?php elseif ($rows !== []): ?>
    <div class="mh-table-wrap"><table class="mh-table">
      <thead><tr><th>Message</th><th>When</th><th>Status</th></tr></thead>
      <tbody>
      <?php foreach ($rows as $n): $isUnread = in_array($this->pick($n, ['id'], ''), $unread, true); ?>
        <tr>
          <td><?= $isUnread ? '<strong>' : '' ?><?= $this->e($this->pick($n, ['title', 'subject'], '')) ?><?= $isUnread ? '</strong>' : '' ?><br><span class="mh-muted"><?= $this->e($this->pick($n, ['message', 'body', 'description'], '')) ?></span></td>
          <td><?= $this->e($this->pick($n, ['created_at', 'date'])) ?></td>
          <td><?= $isUnread ? '<span class="mh-badge mh-badge-warning">Unread</span>' : '<span class="mh-badge mh-badge-muted">Read</span>' ?></td>
        </tr>
      <?php endforeach; ?>
      </tbody>
    </table></div>
  <?php endif; ?>
</section>

<?php if ($connected): ?>
<section class="mh-card">
  <div class="mh-card-header"><h2>Settings</h2></div>
  <form class="mh-form" method="post" action="<?= $this->e($this->url('notifications')) ?>">
    <?= $this->csrf() ?><input type="hidden" name="action" value="settings">
    <div class="mh-checks">
      <?php foreach (['participant_notify_email' => 'Email me when a participant joins my room', 'push_notification' => 'Push notifications in the mobile apps', 'email_notification' => 'Promotional emails from Meet Hour', 'sms_notification' => 'Promotional SMS from Meet Hour'] as $key => $label): ?>
        <label class="mh-check"><input type="checkbox" name="<?= $key ?>" value="1"<?= !empty($settings[$key]) ? ' checked' : '' ?>> <?= $this->e($label) ?></label>
      <?php endforeach; ?>
    </div>
    <div class="mh-form-actions"><button type="submit" class="mh-btn">Save settings</button></div>
  </form>
</section>
<?php endif; ?>
