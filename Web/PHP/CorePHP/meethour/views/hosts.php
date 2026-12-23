<?php
/**
 * @var bool $connected @var \MeetHour\Example\Result $result @var array<int, array<string, mixed>> $rows
 * @var int $hostId @var array<string, string> $permissionLabels @var array<string, mixed>|null $host
 */
$contacts = isset($contacts) ? $contacts : [];
$subscriptions = isset($subscriptions) ? $subscriptions : [];
$granted = isset($granted) ? $granted : [];
?>
<section class="mh-card">
  <div class="mh-card-header"><h2>Hosts</h2></div>
  <?= $this->partial('result', ['result' => $result, 'what' => 'The hosts']) ?>
  <?php if ($result->ok() && $rows === []): ?>
    <div class="mh-empty"><h3>No hosts yet</h3><p>Hosts use a licence of your subscription and can schedule their own meetings.</p></div>
  <?php elseif ($rows !== []): ?>
    <div class="mh-table-wrap"><table class="mh-table">
      <thead><tr><th>Name</th><th>Email</th><th>Status</th><th><span class="mh-sr-only">Actions</span></th></tr></thead>
      <tbody>
      <?php foreach ($rows as $h): $hid = $this->pick($h, ['id', 'host_id'], ''); ?>
        <tr>
          <td><?= $this->e($this->personName($h)) ?></td>
          <td><?= $this->e($this->pick($h, ['email'])) ?></td>
          <td><span class="mh-badge mh-badge-muted"><?= $this->e($this->pick($h, ['status', 'host_status'], 'Host')) ?></span></td>
          <td class="mh-actions">
            <a class="mh-btn mh-btn-sm mh-btn-secondary" href="<?= $this->e($this->url('hosts', ['host' => $hid])) ?>">Permissions</a>
            <form method="post" action="<?= $this->e($this->url('hosts')) ?>" data-mh-confirm="Remove this host? The licence becomes free; the contact stays." style="display:inline">
              <?= $this->csrf() ?><input type="hidden" name="action" value="delete"><input type="hidden" name="host_id" value="<?= $this->e($hid) ?>">
              <button type="submit" class="mh-btn mh-btn-sm mh-btn-ghost">Remove</button>
            </form>
          </td>
        </tr>
      <?php endforeach; ?>
      </tbody>
    </table></div>
  <?php endif; ?>
</section>

<?php if ($connected): ?>
<section class="mh-card">
  <div class="mh-card-header"><h2>Add a host</h2><span class="mh-muted">Pick a contact; they get an invitation email.</span></div>
  <form class="mh-form" method="post" action="<?= $this->e($this->url('hosts')) ?>">
    <?= $this->csrf() ?><input type="hidden" name="action" value="add">
    <div class="mh-form-row">
      <div class="mh-field"><label for="h-contact">Contact</label>
        <select class="mh-select" id="h-contact" name="usercontact_id" required>
          <?php foreach ($contacts as $c): ?><option value="<?= $this->e($this->pick($c, ['id'], '')) ?>"><?= $this->e($this->personName($c) . ' · ' . $this->pick($c, ['email'], '')) ?></option><?php endforeach; ?>
        </select>
        <?php if ($contacts === []): ?><span class="mh-hint">No contacts that aren't hosts already. <a href="<?= $this->e($this->url('contacts')) ?>">Add a contact</a>.</span><?php endif; ?>
      </div>
      <div class="mh-field"><label for="h-sub">Subscription</label>
        <?php if ($subscriptions !== []): ?>
          <select class="mh-select" id="h-sub" name="subscription_id" required>
            <?php foreach ($subscriptions as $s): ?><option value="<?= $this->e($this->pick($s, ['id', 'subscription_id'], '')) ?>"><?= $this->e($this->pick($s, ['subscription_type', 'plan_name', 'name'], 'Subscription') . ' · ' . $this->pick($s, ['id', 'subscription_id'], '')) ?></option><?php endforeach; ?>
          </select>
        <?php else: ?>
          <input class="mh-input" id="h-sub" name="subscription_id" required placeholder="Subscription ID">
        <?php endif; ?>
      </div>
    </div>
    <div class="mh-form-actions"><button type="submit" class="mh-btn"<?= $contacts === [] ? ' disabled' : '' ?>>Add host</button></div>
  </form>
</section>
<?php endif; ?>

<?php if ($hostId > 0): ?>
<section class="mh-card">
  <div class="mh-card-header"><h2>Permissions<?= $host ? ' · ' . $this->e($this->personName($host)) : '' ?></h2><a class="mh-btn mh-btn-sm mh-btn-ghost" href="<?= $this->e($this->url('hosts')) ?>">Close</a></div>
  <?= $this->partial('result', ['result' => isset($current) ? $current : null, 'what' => 'The permissions']) ?>
  <form class="mh-form" method="post" action="<?= $this->e($this->url('hosts', ['host' => $hostId])) ?>">
    <?= $this->csrf() ?><input type="hidden" name="action" value="permissions">
    <div class="mh-checks">
      <?php foreach ($permissionLabels as $key => $label): ?>
        <label class="mh-check"><input type="checkbox" name="permissions[]" value="<?= $this->e($key) ?>"<?= in_array($key, $granted, true) ? ' checked' : '' ?>> <?= $this->e($label) ?></label>
      <?php endforeach; ?>
    </div>
    <div class="mh-form-actions"><button type="submit" class="mh-btn">Save permissions</button></div>
  </form>
  <?php if ($contacts !== []): ?>
    <form class="mh-form mh-mt" method="post" action="<?= $this->e($this->url('hosts', ['host' => $hostId])) ?>">
      <?= $this->csrf() ?><input type="hidden" name="action" value="edit">
      <div class="mh-field"><label for="h-swap">Give this licence to another contact</label>
        <select class="mh-select" id="h-swap" name="usercontact_id">
          <?php foreach ($contacts as $c): ?><option value="<?= $this->e($this->pick($c, ['id'], '')) ?>"><?= $this->e($this->personName($c) . ' · ' . $this->pick($c, ['email'], '')) ?></option><?php endforeach; ?>
        </select>
      </div>
      <div class="mh-form-actions"><button type="submit" class="mh-btn mh-btn-secondary">Change host</button></div>
    </form>
  <?php endif; ?>
</section>
<?php endif; ?>
