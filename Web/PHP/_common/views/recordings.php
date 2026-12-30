<?php
/**
 * @var bool $connected @var \MeetHour\Example\Result $result @var array<int, array<string, mixed>> $rows
 * @var int $page @var int $totalPages @var \MeetHour\Example\Result|null $play
 */
$recording = $play && $play->ok() ? (array) $play->get('recording', []) : [];
$link = $this->pick($recording, ['recording_path', 'download_url', 'video_share_url'], '');
?>
<?php if ($play): ?>
  <section class="mh-card">
    <div class="mh-card-header"><h2><?= $this->e($this->pick($recording, ['recording_name'], 'Recording')) ?></h2><a class="mh-btn mh-btn-sm mh-btn-ghost" href="<?= $this->e($this->url('recordings')) ?>">Close</a></div>
    <?= $this->partial('result', ['result' => $play, 'what' => 'The recording']) ?>
    <?php if ($link !== ''): ?>
      <video class="mh-conference" style="height:auto;min-height:0" controls preload="metadata" src="<?= $this->e($link) ?>"></video>
      <div class="mh-form-actions mh-mt">
        <a class="mh-btn mh-btn-secondary" href="<?= $this->e($link) ?>" download>Download</a>
        <?php if ($this->pick($recording, ['video_share_url'], '') !== ''): ?><a class="mh-btn mh-btn-ghost" href="<?= $this->e($recording['video_share_url']) ?>" target="_blank" rel="noopener">Open share link</a><?php endif; ?>
      </div>
      <p class="mh-hint mh-muted mh-mt">Links expire<?= $this->pick($recording, ['recording_expiry'], '') !== '' ? ' on ' . $this->e($recording['recording_expiry']) : '' ?>. Ask getRecording again for a fresh one.</p>
    <?php endif; ?>
  </section>
<?php endif; ?>

<section class="mh-card">
  <div class="mh-card-header"><h2>Recordings</h2></div>
  <?= $this->partial('result', ['result' => $result, 'what' => 'The recordings']) ?>
  <?php if ($result->ok() && $rows === []): ?>
    <div class="mh-empty"><h3>No recordings yet</h3><p>Start a recording in a meeting; it appears here when it's saved.</p></div>
  <?php elseif ($rows !== []): ?>
    <div class="mh-table-wrap"><table class="mh-table">
      <thead><tr><th>Meeting</th><th>Date</th><th>Size</th><th>Duration</th><th>Storage</th><th><span class="mh-sr-only">Actions</span></th></tr></thead>
      <tbody>
      <?php foreach ($rows as $rec): $rid = $this->pick($rec, ['recording_id', 'id'], ''); ?>
        <tr>
          <td><strong><?= $this->e($this->pick($rec, ['topic', 'meeting_name', 'recording_name'])) ?></strong><br><span class="mh-muted mh-mono"><?= $this->e($this->pick($rec, ['meeting_id'], '')) ?></span></td>
          <td><?= $this->e($this->pick($rec, ['recording_date', 'created_at'])) ?></td>
          <td><?= $this->e($this->size(isset($rec['recording_size']) ? $rec['recording_size'] : null)) ?></td>
          <td><?= $this->e(explode('.', $this->pick($rec, ['duration']))[0]) ?></td>
          <td><span class="mh-badge mh-badge-muted"><?= $this->e($this->pick($rec, ['recording_type'], 'Local')) ?></span></td>
          <td class="mh-actions">
            <a class="mh-btn mh-btn-sm" href="<?= $this->e($this->url('recordings', ['play' => $rid, 'p' => $page > 1 ? $page : null])) ?>">Play</a>
            <form method="post" action="<?= $this->e($this->url('recordings', ['p' => $page > 1 ? $page : null])) ?>" data-mh-confirm="Delete this recording? This cannot be undone." style="display:inline">
              <?= $this->csrf() ?><input type="hidden" name="action" value="delete"><input type="hidden" name="recording_id" value="<?= $this->e($rid) ?>">
              <button type="submit" class="mh-btn mh-btn-sm mh-btn-ghost">Delete</button>
            </form>
          </td>
        </tr>
      <?php endforeach; ?>
      </tbody>
    </table></div>
    <?= $this->partial('pagination', ['page_slug' => 'recordings', 'query' => [], 'page' => $page, 'totalPages' => $totalPages]) ?>
  <?php endif; ?>
</section>

<?php if ($connected): ?>
<section class="mh-card">
  <div class="mh-card-header"><h2>Default storage</h2><span class="mh-muted">Where new recordings are saved.</span></div>
  <form class="mh-row" method="post" action="<?= $this->e($this->url('recordings')) ?>">
    <?= $this->csrf() ?><input type="hidden" name="action" value="storage">
    <label class="mh-sr-only" for="r-storage">Default storage</label>
    <select class="mh-select" id="r-storage" name="default_recording_storage" style="max-width:18rem">
      <option value="Local">Meet Hour cloud</option><option value="Custom">Your AWS S3 bucket</option><option value="Dropbox">Dropbox</option><option value="OneDrive">OneDrive</option>
    </select>
    <button type="submit" class="mh-btn mh-btn-secondary">Save</button>
  </form>
  <p class="mh-hint mh-muted mh-mt">Dropbox, OneDrive and S3 must be connected in the portal first.</p>
</section>
<?php endif; ?>
