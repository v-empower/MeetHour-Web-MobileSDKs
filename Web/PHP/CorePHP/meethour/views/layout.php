<?php
/**
 * App shell from Web/_shared/layout.html.
 *
 * @var array<string, array{0: string, 1: string, 2: string, 3: string}> $pages
 * @var string $nav @var string $title @var string $subtitle @var string $content @var string $actions
 * @var array<int, string|array{0: string, 1: string}> $crumbs
 * @var string $stack @var bool $connected @var string $account @var array<string, mixed>|null $flash
 * @var array<int, array<string, mixed>> $calls
 */
$section = null;
// Every page slug has an icon of the same name in meethour-ui.css (mh-ico-home, mh-ico-meetings, ...).
$icon = function (string $slug): string {
    return '<i class="mh-ico mh-ico-' . $this->e($slug) . '" aria-hidden="true"></i>';
};
$crumbs = isset($crumbs) ? $crumbs : [$title];
?><!DOCTYPE html>
<html lang="en" data-theme="light">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title><?= $this->e($title) ?> · Meet Hour example</title>
  <link rel="icon" href="https://portal.meethour.io/dist/images/favicon.png">
  <link rel="stylesheet" href="<?= $this->e($this->asset('meethour-ui.css')) ?>">
  <script src="<?= $this->e($this->asset('meethour-ui.js')) ?>" defer></script>
</head>
<body>
<div class="mh-app">
  <aside class="mh-sidebar" aria-label="Main navigation">
    <div class="mh-brand">
      <span class="mh-logo" role="img" aria-label="Meet Hour"></span>
      <small>SDK example · <?= $this->e($stack) ?></small>
    </div>
    <nav class="mh-nav">
      <?php foreach ($pages as $slug => $p): ?>
        <?php if ($p[3] !== $section): $section = $p[3]; ?>
          <div class="mh-nav-section"><?= $this->e($section) ?></div>
        <?php endif; ?>
        <a href="<?= $this->e($this->url($slug)) ?>"<?= $slug === $nav ? ' aria-current="page"' : '' ?>><?= $icon($slug) ?><?= $this->e($p[0]) ?></a>
      <?php endforeach; ?>
    </nav>
  </aside>

  <div class="mh-main">
    <header class="mh-topbar">
      <div class="mh-row">
        <button type="button" class="mh-btn mh-btn-ghost mh-menu-toggle" data-mh-menu-toggle aria-label="Menu"><i class="mh-ico mh-ico-menu" aria-hidden="true"></i></button>
        <ol class="mh-breadcrumb" aria-label="Breadcrumb">
          <li><a href="<?= $this->e($this->url('home')) ?>">Meet Hour</a></li>
          <?php foreach ($crumbs as $crumb): ?>
            <?php if (is_array($crumb)): ?>
              <li><a href="<?= $this->e($crumb[1]) ?>"><?= $this->e($crumb[0]) ?></a></li>
            <?php else: ?>
              <li aria-current="page"><?= $this->e($crumb) ?></li>
            <?php endif; ?>
          <?php endforeach; ?>
        </ol>
      </div>
      <div class="mh-topbar-actions">
        <?php if ($connected): ?>
          <span class="mh-badge mh-badge-success">Connected<?= $account !== '' ? ' · ' . $this->e($account) : '' ?></span>
        <?php else: ?>
          <a class="mh-badge mh-badge-muted" href="<?= $this->e($this->url('settings')) ?>">Not connected</a>
        <?php endif; ?>
        <button type="button" class="mh-icon-btn" data-mh-theme-toggle aria-label="Theme"></button>
      </div>
    </header>

    <main class="mh-content">
      <div class="mh-page-header">
        <div class="mh-page-title">
          <span class="mh-icon-chip"><?= $icon($nav) ?></span>
          <div><h1><?= $this->e($title) ?></h1><p><?= $this->e($subtitle) ?></p></div>
        </div>
        <?php if ($actions !== ''): ?>
          <div class="mh-btn-group"><?= $actions ?></div>
        <?php endif; ?>
      </div>

      <?php if ($flash): ?>
        <div class="mh-alert mh-alert-<?= $this->e($flash['kind']) ?>" role="<?= $flash['kind'] === 'danger' ? 'alert' : 'status' ?>">
          <strong><?= $this->e($flash['title']) ?></strong><?= $this->e($flash['message']) ?>
        </div>
      <?php endif; ?>

      <?= $content ?>

      <?= $this->partial('api-calls', ['calls' => $calls]) ?>
    </main>
  </div>
</div>
</body>
</html>
