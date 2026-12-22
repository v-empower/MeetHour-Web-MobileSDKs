<?php
/**
 * @var string $page_slug @var array<string, mixed> $query @var int $page @var int $totalPages
 */
if ($totalPages <= 1 && $page <= 1) {
    return;
}
?>
<div class="mh-pagination">
  <span>Page <?= (int) $page ?> of <?= (int) max($page, $totalPages) ?></span>
  <span class="mh-btn-group">
    <?php if ($page > 1): ?>
      <a class="mh-btn mh-btn-sm mh-btn-secondary" href="<?= $this->e($this->url($page_slug, $query + ['p' => $page - 1])) ?>">Previous</a>
    <?php else: ?>
      <button type="button" class="mh-btn mh-btn-sm mh-btn-secondary" disabled>Previous</button>
    <?php endif; ?>
    <?php if ($page < $totalPages): ?>
      <a class="mh-btn mh-btn-sm mh-btn-secondary" href="<?= $this->e($this->url($page_slug, $query + ['p' => $page + 1])) ?>">Next</a>
    <?php else: ?>
      <button type="button" class="mh-btn mh-btn-sm mh-btn-secondary" disabled>Next</button>
    <?php endif; ?>
  </span>
</div>
