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
  <div class="mh-tabs" role="tablist" aria-label="Meeting lists">
    <?php foreach ($tabs as $key => $t): ?>
      <a role="tab" href="<?= $this->e($this->url('meetings', ['tab' => $key])) ?>" aria-selected="<?= $key === $tab ? 'true' : 'false' ?>"><?= $this->e($t[0]) ?></a>
    <?php endforeach; ?>
  </div>

  <?= $this->partial('result', ['result' => $result, 'what' => 'The meetings']) ?>

  <?php if ($result->ok() && $rows === []): ?>
    <div class="mh-empty"><h3><?= $this->e($empty[$tab][0]) ?></h3><p><?= $this->e($empty[$tab][1]) ?></p></div>
  <?php elseif ($rows !== []): ?>
    <div class="mh-list-toolbar">
      <span class="mh-muted" style="font-size:.8125rem">Times in each meeting's time zone.</span>
    </div>
    <div class="mh-meetings">
      <div class="mh-meeting-head"><span>When</span><span>Meeting</span><span>Your role</span><span>Actions</span></div>
      <?php foreach ($rows as $m):
          $id = $this->pick($m, ['meeting_id'], '');
          $topic = $this->pick($m, ['topic', 'meeting_name'], 'Untitled meeting');
          $recurring = (string) $this->pick($m, ['is_recurring'], '0') === '1';
          $organizer = \MeetHour\Example\App::isOrganizer($m, $userId);
          list($day, $time) = $this->when($m);
          $zone = $this->pick($m, ['timezone'], '');
          ?>
        <div class="mh-meeting-row">
          <div class="mh-when"<?= $zone !== '' ? ' title="' . $this->e($zone) . '"' : '' ?>><span class="mh-when-day"><?= $this->e($day) ?></span><span class="mh-when-time"><?= $this->e($time) ?></span></div>
          <div class="mh-meeting-main">
            <span class="mh-meeting-initials" aria-hidden="true"><?= $this->e($this->initials($topic)) ?></span>
            <div class="mh-meeting-text">
              <a class="mh-meeting-title" href="<?= $this->e($this->url('meeting', ['meeting_id' => $id])) ?>"><?= $this->e($topic) ?></a>
              <span class="mh-meeting-meta"><span class="mh-mono"><?= $this->e($id) ?></span><?php if ($id !== ''): ?><button type="button" class="mh-link-btn" data-mh-copy="<?= $this->e($id) ?>" aria-label="Copy meeting ID">Copy</button><?php endif; ?><?php if ($recurring): ?><span class="mh-badge" title="<?= $this->e(ucfirst($this->pick($m, ['recurring_type', 'recurrence_type'], 'Recurring'))) ?>">Recurring</span><?php endif; ?></span>
            </div>
          </div>
          <div class="mh-meeting-role"><?= $organizer ? '<span class="mh-badge mh-badge-success">Organizer</span>' : '<span class="mh-badge mh-badge-violet">Invited</span>' ?></div>
          <div class="mh-meeting-actions">
            <a class="mh-btn mh-btn-sm" href="<?= $this->e($this->url('join', ['meeting_id' => $id, 'pcode' => $this->pick($m, ['pcode'], '')])) ?>">Join</a>
            <a class="mh-btn mh-btn-sm mh-btn-secondary" href="<?= $this->e($this->url('meeting', ['meeting_id' => $id])) ?>">View</a>
            <?php if ($organizer): ?>
              <?php if ($tab === 'upcoming'): ?>
                <a class="mh-btn mh-btn-sm mh-btn-secondary" href="<?= $this->e($this->url('schedule', ['meeting_id' => $id])) ?>">Edit</a>
              <?php endif; ?>
              <?php if ($tab !== 'archived'): ?>
                <form method="post" action="<?= $this->e($this->url('meetings', ['tab' => $tab])) ?>" data-mh-confirm="Archive <?= $this->e($id) ?>? It moves to the Archived tab.">
                  <?= $this->csrf() ?><input type="hidden" name="action" value="archive"><input type="hidden" name="meeting_id" value="<?= $this->e($id) ?>"><input type="hidden" name="id" value="<?= $this->e($this->pick($m, ['id'], '0')) ?>">
                  <button type="submit" class="mh-btn mh-btn-sm mh-btn-secondary">Archive</button>
                </form>
              <?php endif; ?>
              <form method="post" action="<?= $this->e($this->url('meetings', ['tab' => $tab])) ?>" data-mh-confirm="Delete <?= $this->e($id) ?> and all its occurrences? This cannot be undone.">
                <?= $this->csrf() ?><input type="hidden" name="action" value="delete"><input type="hidden" name="meeting_id" value="<?= $this->e($id) ?>">
                <button type="submit" class="mh-btn mh-btn-sm mh-btn-danger-outline">Delete</button>
              </form>
            <?php elseif ($tab === 'upcoming'): ?>
              <form method="post" action="<?= $this->e($this->url('meetings', ['tab' => $tab])) ?>" data-mh-confirm="Decline this meeting? The organizer is told you won't attend.">
                <?= $this->csrf() ?><input type="hidden" name="action" value="decline"><input type="hidden" name="meeting_id" value="<?= $this->e($id) ?>">
                <button type="submit" class="mh-btn mh-btn-sm mh-btn-danger-outline">Decline</button>
              </form>
            <?php endif; ?>
          </div>
        </div>
      <?php endforeach; ?>
    </div>
    <?= $this->partial('pagination', ['page_slug' => 'meetings', 'query' => ['tab' => $tab], 'page' => $page, 'totalPages' => $totalPages]) ?>
  <?php endif; ?>
</section>
