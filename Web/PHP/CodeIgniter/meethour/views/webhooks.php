<?php
/**
 * @var string $receiver @var bool $isLocal @var bool $hasSecret @var array<int, array<string, mixed>> $events @var bool $writable
 */
?>
<?php
$parts = parse_url($receiver);
$site = (isset($parts['scheme']) ? $parts['scheme'] : 'http') . '://' . (isset($parts['host']) ? $parts['host'] : 'localhost') . (isset($parts['port']) ? ':' . $parts['port'] : '');
$port = isset($parts['port']) ? (string) $parts['port'] : '80';
?>
<section class="mh-card">
  <div class="mh-card-header"><h2>Receiver</h2><?= $hasSecret ? '<span class="mh-badge mh-badge-success">Signing secret set</span>' : '<span class="mh-badge mh-badge-warning">No signing secret</span>' ?></div>
  <p>Paste this URL in the portal under <strong>Developers &gt; Webhook Setup</strong>, then copy the signing secret into <code>MEETHOUR_WEBHOOK_SECRET</code> in <code>.env</code>.</p>
  <dl class="mh-kv">
    <dt>Webhook URL</dt><dd class="mh-mono"><?= $this->e($receiver) ?> <button type="button" class="mh-btn mh-btn-sm mh-btn-ghost" data-mh-copy="<?= $this->e($receiver) ?>">Copy</button></dd>
    <dt>Events</dt><dd>join_meeting, exit_meeting, save_meeting_recording</dd>
    <dt>Signature</dt><dd><code>X-Signature</code>: HMAC-SHA256 of the raw body, checked with <code>Webhook::verifySignature()</code></dd>
  </dl>
  <?php if ($isLocal): ?>
    <div class="mh-alert mh-alert-warning mh-mt" role="status"><strong>This address is only reachable from your computer</strong>Meet Hour can't call localhost. Expose it with a tunnel (for example <code>cloudflared tunnel --url <?= $this->e($site) ?></code> or <code>ngrok http <?= $this->e($port) ?></code>) and paste the tunnel's URL followed by the path above.</div>
  <?php endif; ?>
  <?php if (!$writable): ?>
    <div class="mh-alert mh-alert-danger mh-mt" role="alert"><strong>The event log can't be written</strong>Make the example's data folder writable.</div>
  <?php endif; ?>
  <div class="mh-form-actions mh-mt">
    <form method="post" action="<?= $this->e($this->url('webhooks')) ?>">
      <?= $this->csrf() ?><input type="hidden" name="action" value="test"><button type="submit" class="mh-btn mh-btn-secondary">Send a signed test event</button>
    </form>
    <?php if ($events !== []): ?>
      <form method="post" action="<?= $this->e($this->url('webhooks')) ?>" data-mh-confirm="Clear the event log?">
        <?= $this->csrf() ?><input type="hidden" name="action" value="clear"><button type="submit" class="mh-btn mh-btn-ghost">Clear</button>
      </form>
    <?php endif; ?>
  </div>
</section>

<section class="mh-card">
  <div class="mh-card-header"><h2>Last <?= count($events) ?> events</h2><a class="mh-btn mh-btn-sm mh-btn-ghost" href="<?= $this->e($this->url('webhooks')) ?>">Reload</a></div>
  <?php if ($events === []): ?>
    <div class="mh-empty"><h3>No events yet</h3><p>Join a meeting or save a recording, or send a test event.</p></div>
  <?php else: ?>
    <div class="mh-table-wrap"><table class="mh-table">
      <thead><tr><th>Type</th><th>Received</th><th>Signature</th><th>Payload</th></tr></thead>
      <tbody>
      <?php foreach ($events as $ev): ?>
        <tr>
          <td><strong><?= $this->e($ev['event_type']) ?></strong><br><span class="mh-muted mh-mono"><?= $this->e(isset($ev['event_id']) ? $ev['event_id'] : '') ?></span></td>
          <td><?= $this->e($ev['received_at']) ?></td>
          <td><?= !empty($ev['verified']) ? '<span class="mh-badge mh-badge-success">Valid</span>' : '<span class="mh-badge mh-badge-danger">Rejected</span>' ?><br><span class="mh-muted"><?= $this->e(isset($ev['note']) ? $ev['note'] : '') ?></span></td>
          <td><details><summary>Show</summary><pre class="mh-code"><?= $this->json($ev['payload']) ?></pre></details></td>
        </tr>
      <?php endforeach; ?>
      </tbody>
    </table></div>
  <?php endif; ?>
</section>
