<?php
/**
 * One webinar (?webinar=<meeting_id>) with the Overview, Registration, Registrants, Payments and People tabs.
 *
 * @var string $room @var string $tab @var array<string, string> $tabs @var string[] $roles
 * @var \MeetHour\Example\Result $view @var array<string, mixed> $schedule @var array<string, mixed> $meeting
 * @var array{title: string, rows: array<string, string>}|null $detail
 */
$self = function (array $extra = []) use ($room, $tab) {
    return $this->url('webinars', $extra + ['webinar' => $room, 'tab' => $tab === 'overview' ? null : $tab]);
};
$sel = function ($a, $b) {
    return (string) $a === (string) $b ? ' selected' : '';
};
$chk = function ($on) {
    return $on ? ' checked' : '';
};
?>
<p><a href="<?= $this->e($this->url('webinars')) ?>">&larr; All webinars</a></p>

<div class="mh-tabs" role="tablist">
  <?php foreach ($tabs as $key => $label): ?>
    <a role="tab" href="<?= $this->e($this->url('webinars', ['webinar' => $room, 'tab' => $key === 'overview' ? null : $key])) ?>" aria-selected="<?= $key === $tab ? 'true' : 'false' ?>"><?= $this->e($label) ?></a>
  <?php endforeach; ?>
</div>

<?php if ($detail): ?>
  <section class="mh-card">
    <div class="mh-card-header"><h2><?= $this->e($detail['title']) ?></h2></div>
    <dl class="mh-kv">
      <?php foreach ($detail['rows'] as $k => $v): ?><dt><?= $this->e($k) ?></dt><dd><?= $this->e($v) ?></dd><?php endforeach; ?>
    </dl>
  </section>
<?php endif; ?>

<?php if ($tab === 'overview'): ?>
  <?= $this->partial('result', ['result' => $view, 'what' => 'The webinar', 'planAware' => true]) ?>
  <section class="mh-card">
    <div class="mh-card-header"><h2>Details</h2></div>
    <dl class="mh-kv">
      <dt>Room</dt><dd class="mh-mono"><?= $this->e($room) ?> <button type="button" class="mh-btn mh-btn-sm mh-btn-ghost" data-mh-copy="<?= $this->e($room) ?>">Copy</button></dd>
      <dt>Title</dt><dd><?= $this->e($this->pick($meeting + $schedule, ['topic', 'title'])) ?></dd>
      <dt>Starts</dt><dd><?= $this->e($this->pick($schedule, ['startAt', 'start_time'])) ?></dd>
      <dt>Ends</dt><dd><?= $this->e($this->pick($schedule, ['endAt', 'end_time'])) ?></dd>
      <dt>Time zone</dt><dd><?= $this->e($this->pick($schedule + $meeting, ['timezone'])) ?></dd>
    </dl>
    <div class="mh-form-actions mh-mt">
      <form method="post" action="<?= $this->e($self()) ?>" data-mh-confirm="Delete this webinar? The role links stop working.">
        <?= $this->csrf() ?><input type="hidden" name="action" value="delete">
        <button type="submit" class="mh-btn mh-btn-danger">Delete webinar</button>
      </form>
    </div>
  </section>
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

<?php elseif ($tab === 'registration'): ?>
  <?= $this->partial('result', ['result' => $registration, 'what' => 'The registration', 'planAware' => true]) ?>
  <?php $fields = isset($reg['fields']) && is_array($reg['fields']) ? $reg['fields'] : []; $price = isset($reg['price']) && is_array($reg['price']) ? $reg['price'] : null; $reminders = isset($reg['reminders']) && is_array($reg['reminders']) ? array_map('intval', $reg['reminders']) : []; $questions = isset($reg['questions']) && is_array($reg['questions']) ? array_values($reg['questions']) : []; ?>
  <?php if ($registration->ok() || $registration->kind === 'sdk_missing'): ?>
  <section class="mh-card">
    <div class="mh-card-header"><h2>Registration</h2><span class="mh-muted"><?= $this->e($this->pick($reg, ['registered', 'count'], '0')) ?> registered</span></div>
    <form class="mh-form" method="post" action="<?= $this->e($self()) ?>" enctype="multipart/form-data">
      <?= $this->csrf() ?><input type="hidden" name="action" value="registration">
      <div class="mh-form-row">
        <div class="mh-field"><label for="r-mode">Mode</label>
          <select class="mh-select" id="r-mode" name="mode">
            <option value="none"<?= $sel($this->pick($reg, ['mode'], 'none'), 'none') ?>>None</option>
            <option value="page"<?= $sel($this->pick($reg, ['mode'], ''), 'page') ?>>Registration page on Meet Hour</option>
            <option value="external"<?= $sel($this->pick($reg, ['mode'], ''), 'external') ?>>External page</option>
          </select>
        </div>
        <div class="mh-field"><label for="r-ext">External URL</label><input class="mh-input" id="r-ext" name="external_url" type="url" value="<?= $this->e($this->pick($reg, ['external_url'], '')) ?>"></div>
        <div class="mh-field"><label for="r-cap">Capacity</label><input class="mh-input" id="r-cap" name="capacity" type="number" min="1" placeholder="No limit" value="<?= $this->e($this->pick($reg, ['capacity'], '')) ?>"></div>
        <div class="mh-field"><label for="r-close">Closes at</label><input class="mh-input" id="r-close" name="closes_at" type="datetime-local" value="<?= $this->e(str_replace(' ', 'T', substr($this->pick($reg, ['closes_at'], ''), 0, 16))) ?>"></div>
      </div>
      <label class="mh-check"><input type="checkbox" name="open" value="1"<?= $chk(!isset($reg['open']) || !empty($reg['open'])) ?>> Registration open</label>

      <fieldset class="mh-fieldset mh-mt">
        <legend>Fields</legend>
        <div class="mh-form-row">
          <?php foreach (['phone' => 'Phone', 'org' => 'Organization', 'job_title' => 'Job title', 'country' => 'Country'] as $key => $label): $cur = isset($fields[$key]) ? (string) $fields[$key] : 'off'; ?>
            <div class="mh-field"><label for="r-f-<?= $key ?>"><?= $label ?></label>
              <select class="mh-select" id="r-f-<?= $key ?>" name="field_<?= $key ?>">
                <?php foreach (['off' => 'Off', 'optional' => 'Optional', 'required' => 'Required'] as $v => $l): ?><option value="<?= $v ?>"<?= $sel($cur, $v) ?>><?= $l ?></option><?php endforeach; ?>
              </select>
            </div>
          <?php endforeach; ?>
        </div>
      </fieldset>

      <fieldset class="mh-fieldset mh-mt">
        <legend>Custom questions</legend>
        <?php for ($i = 0; $i < max(3, count($questions) + 1); $i++): $q = isset($questions[$i]) && is_array($questions[$i]) ? $questions[$i] : []; ?>
          <div class="mh-form-row">
            <div class="mh-field"><label for="q-l-<?= $i ?>">Question</label><input class="mh-input" id="q-l-<?= $i ?>" name="questions[<?= $i ?>][label]" value="<?= $this->e($this->pick($q, ['label'], '')) ?>"></div>
            <div class="mh-field"><label for="q-t-<?= $i ?>">Type</label>
              <select class="mh-select" id="q-t-<?= $i ?>" name="questions[<?= $i ?>][type]">
                <?php foreach (['text' => 'Short text', 'textarea' => 'Long text', 'number' => 'Number', 'select' => 'Choice', 'checkbox' => 'Checkbox'] as $v => $l): ?><option value="<?= $v ?>"<?= $sel($this->pick($q, ['type'], 'text'), $v) ?>><?= $l ?></option><?php endforeach; ?>
              </select>
            </div>
            <div class="mh-field"><label for="q-o-<?= $i ?>">Choices</label><input class="mh-input" id="q-o-<?= $i ?>" name="questions[<?= $i ?>][options]" placeholder="Comma-separated" value="<?= $this->e(isset($q['options']) && is_array($q['options']) ? implode(', ', $q['options']) : '') ?>"></div>
            <label class="mh-check" style="align-self:flex-end"><input type="checkbox" name="questions[<?= $i ?>][required]" value="1"<?= $chk(!empty($q['required'])) ?>> Required</label>
          </div>
        <?php endfor; ?>
      </fieldset>

      <div class="mh-field mh-mt"><label for="r-hl">Highlights</label><textarea class="mh-textarea" id="r-hl" name="highlights" rows="3" placeholder="One per line"><?= $this->e(isset($reg['highlights']) && is_array($reg['highlights']) ? implode("\n", $reg['highlights']) : '') ?></textarea></div>
      <div class="mh-checks">
        <label class="mh-check"><input type="checkbox" name="show_speakers" value="1"<?= $chk(!empty($reg['show_speakers'])) ?>> Show speakers</label>
        <label class="mh-check"><input type="checkbox" name="show_host" value="1"<?= $chk(!empty($reg['show_host'])) ?>> Show host</label>
        <label class="mh-check"><input type="checkbox" name="show_seats_left" value="1"<?= $chk(!empty($reg['show_seats_left'])) ?>> Show seats left</label>
      </div>

      <fieldset class="mh-fieldset mh-mt">
        <legend>Price</legend>
        <div class="mh-form-row">
          <label class="mh-check" style="align-self:flex-end"><input type="checkbox" name="paid" value="1"<?= $chk($price !== null) ?>> Paid webinar (otherwise free)</label>
          <div class="mh-field"><label for="r-amt">Amount</label><input class="mh-input" id="r-amt" name="price_amount" type="number" min="0" step="0.01" value="<?= $price !== null && isset($price['amount']) ? $this->e(in_array(strtoupper((string) (isset($price['currency']) ? $price['currency'] : '')), ['JPY', 'KRW', 'VND'], true) ? $price['amount'] : $price['amount'] / 100) : '' ?>"></div>
          <div class="mh-field"><label for="r-cur">Currency</label><input class="mh-input" id="r-cur" name="price_currency" maxlength="3" placeholder="usd" value="<?= $this->e($price !== null ? $this->pick($price, ['currency'], 'usd') : 'usd') ?>"></div>
        </div>
      </fieldset>

      <fieldset class="mh-fieldset mh-mt">
        <legend>Reminders</legend>
        <div class="mh-checks">
          <?php foreach ([1440 => '1 day before', 60 => '1 hour before', 15 => '15 minutes before'] as $min => $label): ?>
            <label class="mh-check"><input type="checkbox" name="reminders[]" value="<?= $min ?>"<?= $chk(in_array($min, $reminders, true)) ?>> <?= $label ?></label>
          <?php endforeach; ?>
        </div>
      </fieldset>

      <fieldset class="mh-fieldset mh-mt">
        <legend>Banner</legend>
        <?php if ($this->pick($reg, ['banner_url'], '') !== ''): ?>
          <p><img src="<?= $this->e($reg['banner_url']) ?>" alt="Current banner" style="max-width:100%;max-height:160px;border-radius:8px"></p>
          <label class="mh-check"><input type="checkbox" name="remove_banner" value="1"> Remove the banner</label>
        <?php endif; ?>
        <div class="mh-field mh-mt"><label for="r-banner">Upload a banner</label><input class="mh-input" id="r-banner" name="banner" type="file" accept="image/*"><span class="mh-hint">Sent with the form as multipart.</span></div>
      </fieldset>

      <div class="mh-form-actions"><button type="submit" class="mh-btn">Save registration</button></div>
    </form>
  </section>

  <section class="mh-card">
    <div class="mh-card-header"><h2>Landing page media</h2><span class="mh-muted">Images, speaker photos and videos for the registration page.</span></div>
    <form class="mh-row" method="post" action="<?= $this->e($self()) ?>" enctype="multipart/form-data">
      <?= $this->csrf() ?><input type="hidden" name="action" value="media">
      <div class="mh-field"><label for="m-kind">Kind</label><select class="mh-select" id="m-kind" name="kind"><option value="image">Image</option><option value="photo">Speaker photo</option><option value="video">Video</option></select></div>
      <div class="mh-field"><label for="m-file">File</label><input class="mh-input" id="m-file" name="media_file" type="file" required></div>
      <button type="submit" class="mh-btn mh-btn-secondary" style="align-self:flex-end">Upload</button>
    </form>
  </section>
  <?php endif; ?>

<?php elseif ($tab === 'registrants'): ?>
  <?= $this->partial('result', ['result' => $registrants, 'what' => 'The registrants', 'planAware' => true]) ?>
  <?php if (isset($one)): ?>
    <section class="mh-card">
      <?php $p = (array) $one->get('registrant', []); ?>
      <div class="mh-card-header"><h2><?= $this->e($this->personName($p, 'Registrant')) ?></h2><a class="mh-btn mh-btn-sm mh-btn-ghost" href="<?= $this->e($self()) ?>">Close</a></div>
      <?= $this->partial('result', ['result' => $one, 'what' => 'The registrant']) ?>
      <?php if ($p): ?>
        <dl class="mh-kv">
          <?php foreach ($p as $k => $v): if (!is_scalar($v) || $k === 'join_url') { continue; } ?><dt><?= $this->e(str_replace('_', ' ', ucfirst((string) $k))) ?></dt><dd><?= $this->e($v) ?></dd><?php endforeach; ?>
          <?php if ($this->pick($p, ['join_url'], '') !== ''): ?><dt>Join link</dt><dd><a href="<?= $this->e($p['join_url']) ?>" target="_blank" rel="noopener">Open</a> <button type="button" class="mh-btn mh-btn-sm mh-btn-ghost" data-mh-copy="<?= $this->e($p['join_url']) ?>">Copy</button></dd><?php endif; ?>
        </dl>
      <?php endif; ?>
    </section>
  <?php endif; ?>
  <?php if ($registrants->ok()): ?>
  <section class="mh-card">
    <div class="mh-card-header">
      <h2>Registrants <span class="mh-badge mh-badge-muted"><?= count($registrantRows) ?></span></h2>
      <a class="mh-btn mh-btn-sm mh-btn-secondary" href="<?= $this->e($self(['export' => 1])) ?>">Export CSV</a>
    </div>
    <?php if ($registrantRows === []): ?>
      <div class="mh-empty"><h3>No one has registered yet</h3><p>Add registrants below, import them, or share the registration page.</p></div>
    <?php else: ?>
      <form id="bulk-registrants" method="post" action="<?= $this->e($self()) ?>" data-mh-confirm="Delete the selected registrants? Their join links stop working.">
        <?= $this->csrf() ?><input type="hidden" name="action" value="delete_registrants">
      </form>
      <div class="mh-table-wrap"><table class="mh-table">
        <thead><tr><th><span class="mh-sr-only">Select</span></th><th>Name</th><th>Email</th><th>Registered</th><th>Source</th><th><span class="mh-sr-only">Actions</span></th></tr></thead>
        <tbody>
        <?php foreach ($registrantRows as $p): $rid = $this->pick($p, ['id', 'registrant_id'], ''); ?>
          <tr>
            <td><input type="checkbox" form="bulk-registrants" name="registrant_ids[]" value="<?= $this->e($rid) ?>" aria-label="Select <?= $this->e($this->pick($p, ['email'], '')) ?>"></td>
            <td><?= $this->e($this->personName($p)) ?></td>
            <td><?= $this->e($this->pick($p, ['email'])) ?></td>
            <td><?= $this->e($this->pick($p, ['registered_at', 'created_at'])) ?></td>
            <td><span class="mh-badge mh-badge-muted"><?= $this->e($this->pick($p, ['source'], 'api')) ?></span></td>
            <td class="mh-actions">
              <a class="mh-btn mh-btn-sm mh-btn-secondary" href="<?= $this->e($self(['registrant' => $rid])) ?>">View</a>
              <form method="post" action="<?= $this->e($self()) ?>" style="display:inline">
                <?= $this->csrf() ?><input type="hidden" name="action" value="resend"><input type="hidden" name="registrant_id" value="<?= $this->e($rid) ?>">
                <button type="submit" class="mh-btn mh-btn-sm mh-btn-ghost">Resend e-mail</button>
              </form>
              <form method="post" action="<?= $this->e($self()) ?>" data-mh-confirm="Delete this registrant? Their join link stops working." style="display:inline">
                <?= $this->csrf() ?><input type="hidden" name="action" value="delete_registrants"><input type="hidden" name="registrant_id" value="<?= $this->e($rid) ?>">
                <button type="submit" class="mh-btn mh-btn-sm mh-btn-ghost">Delete</button>
              </form>
            </td>
          </tr>
        <?php endforeach; ?>
        </tbody>
      </table></div>
      <div class="mh-form-actions mh-mt"><button type="submit" form="bulk-registrants" class="mh-btn mh-btn-sm mh-btn-secondary">Delete selected</button></div>
    <?php endif; ?>
  </section>
  <?php endif; ?>
  <?php if ($registrants->ok() || $registrants->kind === 'sdk_missing'): ?>
  <section class="mh-card">
    <div class="mh-card-header"><h2>Add registrant</h2></div>
    <form class="mh-form" method="post" action="<?= $this->e($self()) ?>">
      <?= $this->csrf() ?><input type="hidden" name="action" value="registrant">
      <div class="mh-form-row">
        <div class="mh-field"><label for="a-first">First name</label><input class="mh-input" id="a-first" name="first_name" required></div>
        <div class="mh-field"><label for="a-last">Last name</label><input class="mh-input" id="a-last" name="last_name"></div>
        <div class="mh-field"><label for="a-email">Email</label><input class="mh-input" id="a-email" name="email" type="email" required></div>
      </div>
      <div class="mh-form-actions"><button type="submit" class="mh-btn mh-btn-secondary">Add registrant</button></div>
    </form>
  </section>
  <section class="mh-card">
    <div class="mh-card-header"><h2>Import registrants</h2><span class="mh-muted">Up to 500 at a time.</span></div>
    <form class="mh-form" method="post" action="<?= $this->e($self()) ?>" enctype="multipart/form-data">
      <?= $this->csrf() ?><input type="hidden" name="action" value="import">
      <div class="mh-field"><label for="i-paste">Paste CSV</label><textarea class="mh-textarea mh-mono" id="i-paste" name="paste" rows="4" placeholder="email,first_name,last_name&#10;pat@example.com,Pat,Lee"></textarea></div>
      <div class="mh-form-row">
        <div class="mh-field"><label for="i-csv">Or upload a CSV file</label><input class="mh-input" id="i-csv" name="csv" type="file" accept=".csv,text/csv"></div>
        <div class="mh-field"><label for="i-group">Or a contact group</label>
          <select class="mh-select" id="i-group" name="contact_group_id">
            <option value="">No group</option>
            <?php foreach ($groups as $g): ?><option value="<?= $this->e($this->pick($g, ['id', 'group_id'], '')) ?>"><?= $this->e($this->pick($g, ['name'])) ?></option><?php endforeach; ?>
          </select>
        </div>
      </div>
      <div class="mh-form-actions"><button type="submit" class="mh-btn mh-btn-secondary">Import</button></div>
    </form>
  </section>
  <?php endif; ?>

<?php elseif ($tab === 'payments'): ?>
  <?= $this->partial('result', ['result' => $payments, 'what' => 'The payments', 'planAware' => true]) ?>
  <?php if ($payments->ok()): ?>
  <section class="mh-card">
    <div class="mh-card-header"><h2>Payments</h2></div>
    <?php if ($paymentRows === []): ?>
      <div class="mh-empty"><h3>No payments</h3><p>Free webinars have no payments. Set a price on the Registration tab to charge for seats.</p></div>
    <?php else: ?>
      <div class="mh-table-wrap"><table class="mh-table">
        <thead><tr><th>Name</th><th>Email</th><th>Amount</th><th>Gateway</th><th>Status</th><th>Paid at</th></tr></thead>
        <tbody>
        <?php foreach ($paymentRows as $p): $status = $this->pick($p, ['status'], ''); ?>
          <tr>
            <td><?= $this->e($this->pick($p, ['name'])) ?></td>
            <td><?= $this->e($this->pick($p, ['email'])) ?></td>
            <td class="mh-mono"><?= $this->e(\MeetHour\Example\App::money(isset($p['amount']) ? $p['amount'] : 0, $this->pick($p, ['currency'], 'usd'))) ?></td>
            <td><?= $this->e(ucfirst($this->pick($p, ['gateway']))) ?></td>
            <td><span class="mh-badge<?= in_array(strtolower($status), ['paid', 'succeeded', 'completed'], true) ? ' mh-badge-success' : (strtolower($status) === 'refunded' ? ' mh-badge-warning' : ' mh-badge-muted') ?>"><?= $this->e($status !== '' ? $status : '—') ?></span></td>
            <td><?= $this->e($this->pick($p, ['paid_at'])) ?></td>
          </tr>
        <?php endforeach; ?>
        </tbody>
      </table></div>
    <?php endif; ?>
  </section>
  <?php endif; ?>

<?php elseif ($tab === 'people'): ?>
  <?php if ($peopleMissing): ?>
    <div class="mh-alert mh-alert-info" role="status"><strong>Not available on this server yet</strong>Adding, changing and removing webinar people needs a newer Meet Hour API (portal PR #1581). The API answered 404 for the participants endpoints.</div>
  <?php else: ?>
    <?= $this->partial('result', ['result' => $people, 'what' => 'The people', 'planAware' => true]) ?>
  <?php endif; ?>
  <?php if ($people->ok()): ?>
  <section class="mh-card">
    <div class="mh-card-header"><h2>People</h2><span class="mh-muted">Everyone with a role link. The host is first.</span></div>
    <div class="mh-table-wrap"><table class="mh-table">
      <thead><tr><th>Name</th><th>Email</th><th>Role and destination</th><th>Join link</th><th><span class="mh-sr-only">Remove</span></th></tr></thead>
      <tbody>
      <?php foreach ($peopleRows as $i => $p): $pid = $this->pick($p, ['id', 'participant_id'], ''); $link = $this->pick($p, ['joinUrl', 'join_url', 'joinURL'], ''); $dest = $this->pick($p, ['initialDestination', 'initial_destination'], 'main'); ?>
        <tr>
          <td><?= $this->e($this->pick($p, ['name'])) ?></td>
          <td><?= $this->e($this->pick($p, ['email'])) ?></td>
          <td>
            <?php if ($i === 0): ?>
              <span class="mh-badge"><?= $this->e(ucfirst($this->pick($p, ['role'], 'moderator'))) ?></span> <span class="mh-muted">Host</span>
            <?php else: ?>
              <form class="mh-row" method="post" action="<?= $this->e($self()) ?>">
                <?= $this->csrf() ?><input type="hidden" name="action" value="update_person"><input type="hidden" name="participant_id" value="<?= $this->e($pid) ?>">
                <label class="mh-sr-only" for="pr-<?= $i ?>">Role</label>
                <select class="mh-select" id="pr-<?= $i ?>" name="role"><?php foreach ($roles as $role): ?><option value="<?= $role ?>"<?= $sel($this->pick($p, ['role'], ''), $role) ?>><?= ucfirst($role) ?></option><?php endforeach; ?></select>
                <label class="mh-sr-only" for="pd-<?= $i ?>">Destination</label>
                <select class="mh-select" id="pd-<?= $i ?>" name="initial_destination"><option value="main"<?= $sel($dest, 'main') ?>>Main room</option><option value="backstage"<?= $sel($dest, 'backstage') ?>>Backstage</option></select>
                <button type="submit" class="mh-btn mh-btn-sm mh-btn-secondary">Change</button>
              </form>
            <?php endif; ?>
          </td>
          <td><?php if ($link !== ''): ?><button type="button" class="mh-btn mh-btn-sm mh-btn-ghost" data-mh-copy="<?= $this->e($link) ?>">Copy link</button><?php else: ?>—<?php endif; ?></td>
          <td class="mh-actions">
            <?php if ($i > 0): ?>
              <form method="post" action="<?= $this->e($self()) ?>" data-mh-confirm="Remove <?= $this->e($this->pick($p, ['name'], 'this person')) ?>? Their role link stops working and they are told." style="display:inline">
                <?= $this->csrf() ?><input type="hidden" name="action" value="remove_person"><input type="hidden" name="participant_id" value="<?= $this->e($pid) ?>"><input type="hidden" name="notify" value="1">
                <button type="submit" class="mh-btn mh-btn-sm mh-btn-ghost">Remove</button>
              </form>
            <?php endif; ?>
          </td>
        </tr>
      <?php endforeach; ?>
      </tbody>
    </table></div>
  </section>
  <?php endif; ?>
  <?php if ($people->ok() || $people->kind === 'sdk_missing'): ?>
  <section class="mh-card">
    <div class="mh-card-header"><h2>Add a person</h2></div>
    <form class="mh-form" method="post" action="<?= $this->e($self()) ?>">
      <?= $this->csrf() ?><input type="hidden" name="action" value="add_person">
      <div class="mh-form-row">
        <div class="mh-field"><label for="np-name">Name</label><input class="mh-input" id="np-name" name="name" required></div>
        <div class="mh-field"><label for="np-email">Email</label><input class="mh-input" id="np-email" name="email" type="email"></div>
        <div class="mh-field"><label for="np-role">Role</label><select class="mh-select" id="np-role" name="role"><?php foreach ($roles as $role): ?><option value="<?= $role ?>"<?= $role === 'panelist' ? ' selected' : '' ?>><?= ucfirst($role) ?></option><?php endforeach; ?></select></div>
        <div class="mh-field"><label for="np-dest">Joins in</label><select class="mh-select" id="np-dest" name="initial_destination"><option value="main">Main room</option><option value="backstage">Backstage</option></select></div>
      </div>
      <label class="mh-check"><input type="checkbox" name="notify" value="1" checked> Notify them (e-mail their role link)</label>
      <div class="mh-form-actions"><button type="submit" class="mh-btn mh-btn-secondary">Add person</button></div>
    </form>
  </section>
  <?php endif; ?>
<?php endif; ?>
