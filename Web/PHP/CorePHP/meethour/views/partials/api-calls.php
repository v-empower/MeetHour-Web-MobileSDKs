<?php
/** @var array<int, array<string, mixed>> $calls */
?>
<details class="mh-card">
  <summary><strong>API calls on this page</strong> <span class="mh-muted">(<?= count($calls) ?>)</span></summary>
  <?php if ($calls === []): ?>
    <p class="mh-muted mh-mt">This page made no API call.</p>
  <?php endif; ?>
  <?php foreach ($calls as $i => $call): ?>
    <div class="mh-mt">
      <p>
        <code>$client-&gt;<?= $this->e(str_replace('.', '->', (string) $call['method'])) ?>(<?= $call['params'] === [] ? '' : '[…]' ?>)</code>
        <?php if ($call['kind'] === 'ok'): ?>
          <span class="mh-badge mh-badge-success"><?= $this->e($call['status'] ?: 'OK') ?></span>
        <?php elseif ($call['kind'] === 'sdk_missing'): ?>
          <span class="mh-badge mh-badge-warning">Not sent: not in this SDK version</span>
        <?php elseif ($call['kind'] === 'not_connected'): ?>
          <span class="mh-badge mh-badge-muted">Not sent: not connected</span>
        <?php else: ?>
          <span class="mh-badge mh-badge-danger"><?= $this->e($call['status'] ?: $call['kind']) ?></span>
        <?php endif; ?>
      </p>
      <?php if ($call['request']): ?>
        <p class="mh-muted mh-mono"><?= $this->e($call['request']['method'] . ' ' . $call['request']['url']) ?></p>
        <pre class="mh-code" aria-label="Request body"><?= $this->json($call['request']['body'] !== null ? $call['request']['body'] : new \stdClass()) ?></pre>
      <?php endif; ?>
      <pre class="mh-code" aria-label="Response"><?= $this->json($call['response']) ?></pre>
    </div>
  <?php endforeach; ?>
  <p class="mh-hint mh-muted mh-mt">Secrets and tokens are masked. Each call is made on the server with the Meet Hour PHP SDK (<code>MeetHourApp\Client\MeetHourClient</code>).</p>
</details>
