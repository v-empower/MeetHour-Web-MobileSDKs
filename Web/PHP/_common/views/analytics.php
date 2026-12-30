<?php
/**
 * @var string $from @var string $to @var int $page @var \MeetHour\Example\Result $usage @var array<string, string> $tiles
 * @var \MeetHour\Example\Result $result @var array<int, array<string, mixed>> $rows @var int $totalPages
 * @var \MeetHour\Example\Result $feedback @var array<int, array<string, mixed>> $feedbackRows
 * @var string $meetingId @var \MeetHour\Example\Result|null $meeting @var \MeetHour\Example\Result|null $meetingV13
 */
$range = ['from' => $from, 'to' => $to];
?>
<section class="mh-card">
  <form class="mh-row" method="get" action="<?= $this->e($this->url('analytics')) ?>">
    <div class="mh-field"><label for="a-from">From</label><input class="mh-input" id="a-from" type="date" name="from" value="<?= $this->e($from) ?>"></div>
    <div class="mh-field"><label for="a-to">To</label><input class="mh-input" id="a-to" type="date" name="to" value="<?= $this->e($to) ?>"></div>
    <button type="submit" class="mh-btn mh-btn-secondary" style="align-self:flex-end">Apply</button>
  </form>
</section>

<?= $this->partial('result', ['result' => $usage, 'what' => 'Usage analytics', 'planAware' => true]) ?>

<div class="mh-grid mh-grid-3 mh-mt">
  <?php foreach ($tiles as $label => $value): ?>
    <div class="mh-card mh-stat"><span class="mh-stat-label"><?= $this->e($label) ?></span><span class="mh-stat-value"><?= $this->e($value) ?></span></div>
  <?php endforeach; ?>
</div>

<?php if ($meeting): ?>
  <section class="mh-card mh-mt">
    <div class="mh-card-header"><h2>Meeting <?= $this->e($meetingId) ?></h2><a class="mh-btn mh-btn-sm mh-btn-ghost" href="<?= $this->e($this->url('analytics', $range)) ?>">Close</a></div>
    <?= $this->partial('result', ['result' => $meeting, 'what' => 'Meeting analytics']) ?>
    <?php if ($meeting->ok()): ?>
      <h3>meetingAnalytics (v1.2)</h3>
      <pre class="mh-code"><?= $this->json($meeting->get('data', $meeting->data)) ?></pre>
    <?php endif; ?>
    <?php if ($meetingV13 && $meetingV13->ok()): ?>
      <h3 class="mh-mt">meetingAnalyticsV13 (v1.3: sessions and attendance)</h3>
      <pre class="mh-code"><?= $this->json($meetingV13->get('data', $meetingV13->data)) ?></pre>
    <?php endif; ?>
  </section>
<?php endif; ?>

<section class="mh-card mh-mt">
  <div class="mh-card-header"><h2>Per meeting</h2></div>
  <?= $this->partial('result', ['result' => $result, 'what' => 'The meeting analytics', 'planAware' => true]) ?>
  <?php if ($result->ok() && $rows === []): ?>
    <div class="mh-empty"><h3>No meetings in this period</h3></div>
  <?php elseif ($rows !== []): ?>
    <div class="mh-table-wrap"><table class="mh-table">
      <thead><tr><th>Meeting</th><th>Date</th><th>Participants</th><th>Minutes</th><th><span class="mh-sr-only">Details</span></th></tr></thead>
      <tbody>
      <?php foreach ($rows as $row): $mid = $this->pick($row, ['meeting_id', 'room'], ''); ?>
        <tr>
          <td><strong><?= $this->e($this->pick($row, ['topic', 'meeting_name'])) ?></strong><br><span class="mh-muted mh-mono"><?= $this->e($mid) ?></span></td>
          <td><?= $this->e($this->pick($row, ['meeting_date', 'start_time', 'created_at'])) ?></td>
          <td><?= $this->e($this->pick($row, ['participants', 'total_participants', 'participant_count'], '0')) ?></td>
          <td><?= $this->e($this->pick($row, ['minutes', 'total_minutes', 'duration'], '0')) ?></td>
          <td class="mh-actions"><a class="mh-btn mh-btn-sm mh-btn-secondary" href="<?= $this->e($this->url('analytics', $range + ['meeting' => $mid])) ?>">Details</a></td>
        </tr>
      <?php endforeach; ?>
      </tbody>
    </table></div>
    <?= $this->partial('pagination', ['page_slug' => 'analytics', 'query' => $range, 'page' => $page, 'totalPages' => $totalPages]) ?>
  <?php endif; ?>
</section>

<section class="mh-card">
  <div class="mh-card-header"><h2>Feedback</h2><span class="mh-muted">Ratings participants left after meetings.</span></div>
  <?= $this->partial('result', ['result' => $feedback, 'what' => 'The feedback', 'planAware' => true]) ?>
  <?php if ($feedback->ok() && $feedbackRows === []): ?>
    <div class="mh-empty"><h3>No feedback yet</h3></div>
  <?php elseif ($feedbackRows !== []): ?>
    <div class="mh-table-wrap"><table class="mh-table">
      <thead><tr><th>Meeting</th><th>From</th><th>Rating</th><th>Comment</th></tr></thead>
      <tbody>
      <?php foreach ($feedbackRows as $f): ?>
        <tr>
          <td class="mh-mono"><?= $this->e($this->pick($f, ['meeting_id', 'room'])) ?></td>
          <td><?= $this->e($this->pick($f, ['name', 'email', 'participant'])) ?></td>
          <td><span class="mh-badge"><?= $this->e($this->pick($f, ['rating', 'score', 'stars'])) ?></span></td>
          <td><?= $this->e($this->pick($f, ['comment', 'feedback', 'message'], '')) ?></td>
        </tr>
      <?php endforeach; ?>
      </tbody>
    </table></div>
  <?php endif; ?>
</section>
