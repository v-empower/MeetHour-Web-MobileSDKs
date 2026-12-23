<?php
/**
 * App shell from Web/_shared/layout.html.
 *
 * @var array<string, array{0: string, 1: string, 2: string, 3: string}> $pages
 * @var string $nav @var string $title @var string $subtitle @var string $content @var string $actions
 * @var string $stack @var bool $connected @var string $account @var array<string, mixed>|null $flash
 * @var array<int, array<string, mixed>> $calls
 */
$section = null;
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
      <img src="https://meethour.io/images/logo.SVG" alt="Meet Hour">
      <small>Meet Hour · <?= $this->e($stack) ?></small>
    </div>
    <nav class="mh-nav">
      <?php foreach ($pages as $slug => $p): ?>
        <?php if ($p[3] !== $section): $section = $p[3]; ?>
          <div class="mh-nav-section"><?= $this->e($section) ?></div>
        <?php endif; ?>
        <a href="<?= $this->e($this->url($slug)) ?>"<?= $slug === $nav ? ' aria-current="page"' : '' ?>><?= $this->e($p[0]) ?></a>
      <?php endforeach; ?>
    </nav>
  </aside>

  <div class="mh-main">
    <header class="mh-topbar">
      <div class="mh-row">
        <button type="button" class="mh-btn mh-btn-ghost mh-menu-toggle" data-mh-menu-toggle aria-label="Menu">&#9776;</button>
        <span class="mh-title"><?= $this->e($title) ?></span>
      </div>
      <div class="mh-topbar-actions">
        <?php if ($connected): ?>
          <span class="mh-badge mh-badge-success">Connected<?= $account !== '' ? ' as ' . $this->e($account) : '' ?></span>
        <?php else: ?>
          <a class="mh-badge mh-badge-muted" href="<?= $this->e($this->url('settings')) ?>">Not connected</a>
        <?php endif; ?>
        <button type="button" class="mh-btn mh-btn-ghost" data-mh-theme-toggle aria-label="Theme">&#9728;</button>
      </div>
    </header>

    <main class="mh-content">
      <div class="mh-page-header">
        <div>
          <h1><?= $this->e($title) ?></h1>
          <p><?= $this->e($subtitle) ?></p>
        </div>
        <?= $actions ?>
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
