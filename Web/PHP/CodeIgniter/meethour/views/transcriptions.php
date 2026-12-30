<?php
/**
 * @var \MeetHour\Example\Result $quota @var \MeetHour\Example\Result $result @var array<int, array<string, mixed>> $rows
 * @var int $page @var int $totalPages @var \MeetHour\Example\Result|null $view
 */
$q = (array) $quota->get('data', $quota->get('quota', $quota->data));
$stat = function (array $keys) use ($q, $quota) {
    if (!$quota->ok()) {
        return '—';
    }
    foreach ($keys as $k) {
        if (isset($q[$k]) && is_scalar($q[$k])) {
            return (string) $q[$k];
        }
    }

    return '0';
};
$t = $view && $view->ok() ? (array) $view->get('transcription', []) : [];
?>
<div class="mh-grid mh-grid-3">
  <div class="mh-card mh-stat"><span class="mh-stat-label">Minutes included</span><span class="mh-stat-value"><?= $this->e($stat(['total_minutes', 'quota_minutes', 'total', 'allowed_minutes'])) ?></span></div>
  <div class="mh-card mh-stat"><span class="mh-stat-label">Minutes used</span><span class="mh-stat-value"><?= $this->e($stat(['used_minutes', 'used', 'consumed_minutes'])) ?></span></div>
  <div class="mh-card mh-stat"><span class="mh-stat-label">Minutes left</span><span class="mh-stat-value"><?= $this->e($stat(['remaining_minutes', 'remaining', 'balance_minutes'])) ?></span></div>
</div>

<?php if ($view): ?>
  <section class="mh-card mh-mt">
    <div class="mh-card-header"><h2><?= $this->e($this->pick($t, ['topic', 'transcription_name'], 'Transcript')) ?></h2><a class="mh-btn mh-btn-sm mh-btn-ghost" href="<?= $this->e($this->url('transcriptions')) ?>">Close</a></div>
    <?= $this->partial('result', ['result' => $view, 'what' => 'The transcript']) ?>
    <?php if ($t): ?>
      <dl class="mh-kv">
        <dt>Meeting ID</dt><dd class="mh-mono"><?= $this->e($this->pick($t, ['meeting_id', 'mid'])) ?></dd>
        <dt>Saved</dt><dd><?= $this->e($this->pick($t, ['transcription_date', 'created_at'])) ?></dd>
        <dt>Length</dt><dd><?= $this->e($this->pick($t, ['transcription_time_min'], '0')) ?> min</dd>
        <dt>Participants</dt><dd><?= $this->e(implode(', ', array_map(function ($p) { return is_array($p) ? $this->personName($p) : (string) $p; }, isset($t['participants']) && is_array($t['participants']) ? $t['participants'] : []))) ?: '—' ?></dd>
      </dl>
      <?php $url = $this->pick($t, ['download_url'], ''); ?>
      <?php if ($url !== ''): ?>
        <iframe class="mh-conference mh-mt" style="background:var(--mh-card);height:24rem;min-height:0" title="Transcript" src="<?= $this->e($url) ?>"></iframe>
        <div class="mh-form-actions mh-mt">
          <a class="mh-btn mh-btn-secondary" href="<?= $this->e($this->pick($t, ['transcription_download_url', 'download_url'])) ?>">Download transcript</a>
        </div>
      <?php else: ?>
        <p class="mh-muted">The transcript file is not available.</p>
      <?php endif; ?>
    <?php endif; ?>
  </section>
<?php endif; ?>

<section class="mh-card mh-mt">
  <div class="mh-card-header"><h2>Transcriptions</h2></div>
  <?= $this->partial('result', ['result' => $result, 'what' => 'The transcriptions']) ?>
  <?php if ($result->ok() && $rows === []): ?>
    <div class="mh-empty"><h3>No transcriptions yet</h3><p>Turn on transcription in a meeting; the transcript appears here.</p></div>
  <?php elseif ($rows !== []): ?>
    <div class="mh-table-wrap"><table class="mh-table">
      <thead><tr><th>Meeting</th><th>Saved</th><th>Length</th><th><span class="mh-sr-only">Actions</span></th></tr></thead>
      <tbody>
      <?php foreach ($rows as $row): ?>
        <tr>
          <td><strong><?= $this->e($this->pick($row, ['topic', 'transcription_name'])) ?></strong><br><span class="mh-muted mh-mono"><?= $this->e($this->pick($row, ['id_meeting', 'meeting_id'], '')) ?></span></td>
          <td><?= $this->e($this->pick($row, ['transcription_date', 'created_at'])) ?></td>
          <td><?= $this->e($this->pick($row, ['transcription_time_min'], '0')) ?> min</td>
          <td class="mh-actions"><a class="mh-btn mh-btn-sm" href="<?= $this->e($this->url('transcriptions', ['view' => $this->pick($row, ['id', 'transcription_id'], ''), 'p' => $page > 1 ? $page : null])) ?>">View</a></td>
        </tr>
      <?php endforeach; ?>
      </tbody>
    </table></div>
    <?= $this->partial('pagination', ['page_slug' => 'transcriptions', 'query' => [], 'page' => $page, 'totalPages' => $totalPages]) ?>
  <?php endif; ?>
</section>
