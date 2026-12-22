<?php
/**
 * @var array<string, array{0: string, 1: string}> $tabs @var string $tab @var int $page @var int $totalPages
 * @var \MeetHour\Example\Result $result @var array<int, array<string, mixed>> $rows @var int $userId
 */
$empty = [
    'upcoming' => ['No upcoming meetings', 'Meetings you schedule appear here.'],
    'completed' => ['No completed meetings yet', "Meetings you've held appear here."],
    'missed' => ['Nothing missed', 'Meetings nobody joined appear here.'],
    'archived' => ['No archived meetings', 'Archive a completed meeting to move it here.'],
];
?>
<section class="mh-card">
  <div class="mh-tabs" role="tablist">
    <?php foreach ($tabs as $key => $t): ?>
      <a role="tab" href="<?= $this->e($this->url('meetings', ['tab' => $key])) ?>" aria-selected="<?= $key === $tab ? 'true' : 'false' ?>"><?= $this->e($t[0]) ?></a>
    <?php endforeach; ?>
  </div>

  <?= $this->partial('result', ['result' => $result, 'what' => 'The meetings']) ?>

  <?php if ($result->ok() && $rows === []): ?>
    <div class="mh-empty"><h3><?= $this->e($empty[$tab][0]) ?></h3><p><?= $this->e($empty[$tab][1]) ?></p></div>
  <?php elseif ($rows !== []): ?>
    <div class="mh-table-wrap">
      <table class="mh-table">
        <thead><tr><th>Topic</th><th>Starts</th><th>Duration</th><th>Type</th><th><span class="mh-sr-only">Actions</span></th></tr></thead>
        <tbody>
        <?php foreach ($rows as $m):
            $id = $this->pick($m, ['meeting_id'], '');
            $recurring = (string) $this->pick($m, ['is_recurring'], '0') === '1';
            $duration = $this->pick($m, ['duration'], '');
            ?>
          <tr>
            <td><strong><?= $this->e($this->pick($m, ['topic', 'meeting_name'], 'Untitled meeting')) ?></strong><br><span class="mh-muted mh-mono"><?= $this->e($id) ?></span></td>
            <td><?= $this->e($this->pick($m, ['meeting_at', 'start_time', 'meeting_date'])) ?><br><span class="mh-muted"><?= $this->e($this->pick($m, ['timezone'], '')) ?></span></td>
            <td><?= $this->e($this->duration($duration)) ?></td>
            <td><?= $recurring ? '<span class="mh-badge">' . $this->e(ucfirst($this->pick($m, ['recurring_type', 'recurrence_type'], 'Recurring'))) . '</span>' : '<span class="mh-badge mh-badge-muted">Once</span>' ?></td>
            <td class="mh-actions">
              <a class="mh-btn mh-btn-sm" href="<?= $this->e($this->url('join', ['meeting_id' => $id, 'pcode' => $this->pick($m, ['pcode'], '')])) ?>">Join</a>
              <a class="mh-btn mh-btn-sm mh-btn-secondary" href="<?= $this->e($this->url('meeting', ['meeting_id' => $id])) ?>">View</a>
              <?php if (\MeetHour\Example\App::isOrganizer($m, $userId)): ?>
                <?php if ($tab === 'upcoming'): ?>
                  <a class="mh-btn mh-btn-sm mh-btn-secondary" href="<?= $this->e($this->url('schedule', ['meeting_id' => $id])) ?>">Edit</a>
                <?php endif; ?>
                <?php if ($tab !== 'archived'): ?>
                  <form method="post" action="<?= $this->e($this->url('meetings', ['tab' => $tab])) ?>" data-mh-confirm="Archive <?= $this->e($id) ?>? It moves to the Archived tab." style="display:inline">
                    <?= $this->csrf() ?><input type="hidden" name="action" value="archive"><input type="hidden" name="meeting_id" value="<?= $this->e($id) ?>"><input type="hidden" name="id" value="<?= $this->e($this->pick($m, ['id'], '0')) ?>">
                    <button type="submit" class="mh-btn mh-btn-sm mh-btn-ghost">Archive</button>
                  </form>
                <?php endif; ?>
                <form method="post" action="<?= $this->e($this->url('meetings', ['tab' => $tab])) ?>" data-mh-confirm="Delete <?= $this->e($id) ?> and all its occurrences? This cannot be undone." style="display:inline">
                  <?= $this->csrf() ?><input type="hidden" name="action" value="delete"><input type="hidden" name="meeting_id" value="<?= $this->e($id) ?>">
                  <button type="submit" class="mh-btn mh-btn-sm mh-btn-ghost">Delete</button>
                </form>
              <?php elseif ($tab === 'upcoming'): ?>
                <form method="post" action="<?= $this->e($this->url('meetings', ['tab' => $tab])) ?>" data-mh-confirm="Decline this meeting? The organizer is told you won't attend." style="display:inline">
                  <?= $this->csrf() ?><input type="hidden" name="action" value="decline"><input type="hidden" name="meeting_id" value="<?= $this->e($id) ?>">
                  <button type="submit" class="mh-btn mh-btn-sm mh-btn-ghost">Decline</button>
                </form>
              <?php endif; ?>
            </td>
          </tr>
        <?php endforeach; ?>
        </tbody>
      </table>
    </div>
    <?= $this->partial('pagination', ['page_slug' => 'meetings', 'query' => ['tab' => $tab], 'page' => $page, 'totalPages' => $totalPages]) ?>
  <?php endif; ?>
</section>
