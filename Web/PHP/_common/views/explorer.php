<?php
/**
 * @var bool $connected @var array<string, array<string, array<string, mixed>>> $groups @var string $endpoint
 * @var array<string, mixed> $def @var string $body @var \MeetHour\Example\Result|null $result @var string|null $parseError
 * @var array<string, mixed>|null $last
 */
$count = 0;
foreach ($groups as $g) {
    $count += count($g);
}
?>
<section class="mh-card">
  <div class="mh-card-header"><h2>Request</h2><span class="mh-muted"><?= $count ?> endpoints from <code>MeetHourApp\Client\Endpoints::ALL</code></span></div>
  <form class="mh-form" method="get" action="<?= $this->e($this->url('explorer')) ?>">
    <div class="mh-row">
      <div class="mh-field" style="flex:1"><label for="x-endpoint">Endpoint</label>
        <select class="mh-select" id="x-endpoint" name="endpoint" onchange="this.form.submit()">
          <?php foreach ($groups as $module => $endpoints): ?>
            <optgroup label="<?= $this->e($module) ?>">
              <?php foreach ($endpoints as $name => $d): ?>
                <option value="<?= $this->e($name) ?>"<?= $name === $endpoint ? ' selected' : '' ?>><?= $this->e($name . ' · ' . $d['http'] . ' ' . $d['path']) ?></option>
              <?php endforeach; ?>
            </optgroup>
          <?php endforeach; ?>
        </select>
      </div>
      <noscript><button type="submit" class="mh-btn mh-btn-secondary" style="align-self:flex-end">Load</button></noscript>
    </div>
  </form>

  <dl class="mh-kv mh-mt">
    <dt>SDK method</dt><dd><code>$client-&gt;<?= $this->e($def['module']) ?>-&gt;<?= $this->e($endpoint) ?>()</code></dd>
    <dt>HTTP</dt><dd class="mh-mono"><?= $this->e($def['http'] . ' /' . ($def['versioned'] ? 'api/v1.2/' : '') . $def['path']) ?></dd>
    <dt>Auth</dt><dd><?= $def['auth'] ? 'Bearer access token' : 'None' ?></dd>
    <dt>Required</dt><dd><?= $def['required'] !== [] ? $this->e(implode(', ', $def['required'])) : '—' ?></dd>
    <dt>Optional</dt><dd class="mh-muted"><?= $def['optional'] !== [] ? $this->e(implode(', ', $def['optional'])) : '—' ?></dd>
  </dl>

  <?php if ($def['auth'] && !$connected): ?>
    <div class="mh-alert mh-alert-warning mh-mt" role="status"><strong>Not connected</strong>This endpoint needs an access token. <a href="<?= $this->e($this->url('settings')) ?>">Connect on the Settings page</a>.</div>
  <?php endif; ?>
  <div class="mh-alert mh-alert-warning mh-mt" role="status"><strong>Calls are real</strong>Delete, cancel and billing endpoints change your account.</div>

  <form class="mh-form mh-mt" method="post" action="<?= $this->e($this->url('explorer', ['endpoint' => $endpoint])) ?>">
    <?= $this->csrf() ?>
    <div class="mh-field"><label for="x-body">JSON body</label><textarea class="mh-textarea mh-mono" id="x-body" name="body" rows="10" spellcheck="false"><?= $this->e($body) ?></textarea><span class="mh-hint">Prefilled with the required fields. Add any optional field.</span></div>
    <?php if ($parseError): ?><div class="mh-alert mh-alert-danger" role="alert"><strong>Not sent</strong><?= $this->e($parseError) ?></div><?php endif; ?>
    <div class="mh-form-actions"><button type="submit" class="mh-btn">Send</button></div>
  </form>
</section>

<?php if ($result): ?>
<section class="mh-card">
  <div class="mh-card-header">
    <h2>Response</h2>
    <?php if ($result->ok()): ?>
      <span class="mh-badge mh-badge-success"><?= $this->e($last && $last['status'] ? $last['status'] : 200) ?></span>
    <?php else: ?>
      <span class="mh-badge mh-badge-danger"><?= $this->e($last && $last['status'] ? $last['status'] : $result->kind) ?></span>
    <?php endif; ?>
  </div>
  <?php if (!$result->ok()): ?><div class="mh-alert mh-alert-danger" role="alert"><strong>The API refused the request</strong><?= $this->e($result->message) ?></div><?php endif; ?>
  <?php if ($last && $last['request']): ?>
    <p class="mh-muted mh-mono"><?= $this->e($last['request']['method'] . ' ' . $last['request']['url']) ?></p>
  <?php endif; ?>
  <pre class="mh-code"><?= $this->json($last ? $last['response'] : $result->data) ?></pre>
</section>
<?php endif; ?>
