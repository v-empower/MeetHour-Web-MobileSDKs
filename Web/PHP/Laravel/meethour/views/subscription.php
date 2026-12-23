<?php
/**
 * @var bool $connected @var \MeetHour\Example\Result $result @var array<string, mixed> $sub
 * @var \MeetHour\Example\Result $features @var array<string, mixed> $featureRows @var array<int, array<string, mixed>> $all
 * @var \MeetHour\Example\Result|null $preview
 */
$self = $this->url('subscription');
$pending = isset($sub['pending_change']) && is_array($sub['pending_change']) ? $sub['pending_change'] : null;
$paused = !empty($sub['paused']);
$months = isset($sub['pause_months']) && is_array($sub['pause_months']) && $sub['pause_months'] !== [] ? $sub['pause_months'] : [1, 2, 3];
?>
<?= $this->partial('result', ['result' => $result, 'what' => 'Your subscription']) ?>

<?php if ($result->ok()): ?>
<div class="mh-alert mh-alert-warning" role="status"><strong>Billing changes are real</strong>The actions below change your actual Meet Hour subscription and invoices. Each one asks first.</div>

<div class="mh-grid mh-grid-3 mh-mt">
  <div class="mh-card mh-stat"><span class="mh-stat-label">Plan</span><span class="mh-stat-value"><?= $this->e($this->pick($sub, ['subscription_type'])) ?></span></div>
  <div class="mh-card mh-stat"><span class="mh-stat-label">Licences in use</span><span class="mh-stat-value"><?= $this->e($this->pick($sub, ['activated_hostaccounts'], '0')) ?> / <?= !empty($sub['unlimited_hostaccounts']) ? 'Unlimited' : $this->e($this->pick($sub, ['total_hostaccounts'], '—')) ?></span></div>
  <div class="mh-card mh-stat"><span class="mh-stat-label">Renews or ends</span><span class="mh-stat-value"><?= $this->e($this->pick($sub, ['expirydate'])) ?></span></div>
</div>

<section class="mh-card mh-mt">
  <div class="mh-card-header">
    <h2>Plan</h2>
    <?php if ($paused): ?><span class="mh-badge mh-badge-warning">Paused</span><?php elseif (!empty($sub['cancel_at_period_end'])): ?><span class="mh-badge mh-badge-danger">Ends <?= $this->e($this->pick($sub, ['ends_at'], '')) ?></span><?php else: ?><span class="mh-badge mh-badge-success">Active</span><?php endif; ?>
  </div>
  <dl class="mh-kv">
    <dt>Plan</dt><dd><?= $this->e($this->pick($sub, ['subscription_type'])) ?> <span class="mh-muted"><?= $this->e($this->pick($sub, ['subscription_description'], '')) ?></span></dd>
    <dt>Billing period</dt><dd><?= $this->e($this->pick($sub, ['subscription_tenture'])) ?></dd>
    <dt>Billing model</dt><dd><?= $this->e($this->pick($sub, ['billing_modal'], !empty($sub['pay_as_you_go']) ? 'Pay as you go' : 'Licensed')) ?></dd>
    <dt>Participants per meeting</dt><dd><?= $this->e($this->pick($sub, ['effective_host_participants', 'host_participants'])) ?></dd>
    <dt>Free licences</dt><dd><?= $this->e($this->pick($sub, ['remaining_hostaccounts'], '—')) ?></dd>
    <?php if ($pending): ?><dt>Scheduled change</dt><dd><?= $this->e($this->pick($pending, ['plan_name'], 'Plan change')) ?> on <?= $this->e($this->pick($pending, ['effective_at'], 'renewal')) ?></dd><?php endif; ?>
  </dl>
</section>

<section class="mh-card">
  <div class="mh-card-header"><h2>Features</h2></div>
  <?= $this->partial('result', ['result' => $features, 'what' => 'The plan features']) ?>
  <div class="mh-checks">
    <?php foreach ($featureRows as $key => $value):
        if (is_array($value)) { $label = $this->pick($value, ['name', 'title', 'slug'], (string) $key); $on = !isset($value['enabled']) || (string) $value['enabled'] === '1' || $value['enabled'] === true; } else { $label = (string) $key; $on = (string) $value !== '0' && $value !== false && $value !== ''; } ?>
      <span class="mh-badge<?= $on ? ' mh-badge-success' : ' mh-badge-muted' ?>"><?= $this->e(str_replace(['_', '-'], ' ', $label)) ?><?= !is_array($value) && !is_bool($value) && !in_array((string) $value, ['0', '1'], true) ? ': ' . $this->e($value) : '' ?></span>
    <?php endforeach; ?>
  </div>
</section>

<section class="mh-card">
  <div class="mh-card-header"><h2>Change your subscription</h2></div>
  <div class="mh-grid mh-grid-2">
    <form class="mh-form" method="post" action="<?= $this->e($self) ?>" data-mh-confirm="Change the number of licences? Your next invoice changes; adding licences may charge a prorated amount now.">
      <?= $this->csrf() ?><input type="hidden" name="action" value="quantity">
      <div class="mh-field"><label for="s-qty">Licence quantity</label><input class="mh-input" id="s-qty" name="qty" type="number" min="1" value="<?= $this->e($this->pick($sub, ['total_hostaccounts'], '1')) ?>"></div>
      <div class="mh-form-actions"><a class="mh-btn mh-btn-ghost" href="<?= $this->e($this->url('subscription', ['preview' => 1])) ?>">Refund preview</a><button type="submit" class="mh-btn mh-btn-secondary">Update licences</button></div>
    </form>
    <?php if (!$paused): ?>
      <form class="mh-form" method="post" action="<?= $this->e($self) ?>" data-mh-confirm="Pause the subscription? The account moves to the Free plan until it resumes.">
        <?= $this->csrf() ?><input type="hidden" name="action" value="pause">
        <div class="mh-field"><label for="s-months">Pause for</label>
          <select class="mh-select" id="s-months" name="months"><?php foreach ($months as $mo): ?><option value="<?= (int) $mo ?>"><?= (int) $mo ?> month<?= (int) $mo === 1 ? '' : 's' ?></option><?php endforeach; ?></select>
        </div>
        <div class="mh-form-actions"><button type="submit" class="mh-btn mh-btn-secondary"<?= isset($sub['can_pause']) && !$sub['can_pause'] ? ' disabled' : '' ?>>Pause subscription</button></div>
      </form>
    <?php endif; ?>
  </div>
  <div class="mh-form-actions mh-mt">
    <?php if ($paused): ?>
      <form method="post" action="<?= $this->e($self) ?>" data-mh-confirm="Resume the subscription now? Billing restarts today.">
        <?= $this->csrf() ?><input type="hidden" name="action" value="resume"><button type="submit" class="mh-btn">Resume subscription</button>
      </form>
    <?php endif; ?>
    <?php if ($pending): ?>
      <form method="post" action="<?= $this->e($self) ?>" data-mh-confirm="Cancel the scheduled plan change? The subscription stays as it is.">
        <?= $this->csrf() ?><input type="hidden" name="action" value="cancel_change"><button type="submit" class="mh-btn mh-btn-secondary">Cancel scheduled change</button>
      </form>
    <?php endif; ?>
    <form method="post" action="<?= $this->e($self) ?>" data-mh-confirm="Cancel the subscription? It ends at the end of the billing period and the account moves to the Free plan.">
      <?= $this->csrf() ?><input type="hidden" name="action" value="cancel"><input type="hidden" name="cancel_type" value="end_of_period"><button type="submit" class="mh-btn mh-btn-danger">Cancel subscription</button>
    </form>
  </div>
</section>

<?php if ($preview): ?>
  <section class="mh-card">
    <div class="mh-card-header"><h2>Refund preview</h2></div>
    <?= $this->partial('result', ['result' => $preview, 'what' => 'The refund preview']) ?>
    <?php if ($preview->ok()): ?><pre class="mh-code"><?= $this->json($preview->get('data', $preview->data)) ?></pre><?php endif; ?>
  </section>
<?php endif; ?>

<?php if (count($all) > 1): ?>
<section class="mh-card">
  <div class="mh-card-header"><h2>Your subscriptions</h2><span class="mh-muted">Switch which one this account works in.</span></div>
  <div class="mh-table-wrap"><table class="mh-table">
    <thead><tr><th>Plan</th><th>ID</th><th><span class="mh-sr-only">Switch</span></th></tr></thead>
    <tbody>
    <?php foreach ($all as $s): $sid = $this->pick($s, ['subscription_id', 'id'], ''); ?>
      <tr>
        <td><?= $this->e($this->pick($s, ['subscription_type', 'plan_name', 'name'])) ?></td>
        <td class="mh-mono"><?= $this->e($sid) ?></td>
        <td class="mh-actions">
          <form method="post" action="<?= $this->e($self) ?>" data-mh-confirm="Switch to this subscription? Meetings and hosts you see change with it.">
            <?= $this->csrf() ?><input type="hidden" name="action" value="switch"><input type="hidden" name="subscription_id" value="<?= $this->e($sid) ?>"><button type="submit" class="mh-btn mh-btn-sm mh-btn-secondary">Switch</button>
          </form>
        </td>
      </tr>
    <?php endforeach; ?>
    </tbody>
  </table></div>
</section>
<?php endif; ?>
<?php endif; ?>
