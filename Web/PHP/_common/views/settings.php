<?php
/**
 * @var bool $connected @var array<string, string> $credentials @var callable $source @var string $baseUrl
 * @var int $expiresAt @var bool $hasRefresh @var \MeetHour\Example\Api $api
 */
$secretSet = $credentials['client_secret'] !== '';
$passwordSet = $credentials['password'] !== '';
?>
<section class="mh-card">
  <div class="mh-card-header">
    <h2>Developer credentials</h2>
    <span class="mh-muted">From the portal: <a href="https://portal.meethour.io/customer/developers" target="_blank" rel="noopener">Developers</a></span>
  </div>
  <form class="mh-form" method="post" action="<?= $this->e($this->url('settings')) ?>" autocomplete="off">
    <?= $this->csrf() ?>
    <input type="hidden" name="action" value="connect">
    <div class="mh-form-row">
      <div class="mh-field">
        <label for="s-client-id">Client ID</label>
        <input class="mh-input" id="s-client-id" name="client_id" value="<?= $this->e($credentials['client_id']) ?>" placeholder="From Developers in the portal">
        <span class="mh-hint"><?= $this->e($source('client_id', 'MEETHOUR_CLIENT_ID')) ?></span>
      </div>
      <div class="mh-field">
        <label for="s-client-secret">Client secret</label>
        <input class="mh-input" id="s-client-secret" name="client_secret" type="password" value="" placeholder="<?= $secretSet ? 'Saved. Leave blank to keep it.' : 'Client secret' ?>">
        <span class="mh-hint"><?= $this->e($source('client_secret', 'MEETHOUR_CLIENT_SECRET')) ?> · never sent to the browser</span>
      </div>
    </div>
    <div class="mh-form-row">
      <div class="mh-field">
        <label for="s-username">Username (email)</label>
        <input class="mh-input" id="s-username" name="username" type="email" value="<?= $this->e($credentials['username']) ?>" placeholder="you@example.com">
        <span class="mh-hint"><?= $this->e($source('username', 'MEETHOUR_USERNAME')) ?></span>
      </div>
      <div class="mh-field">
        <label for="s-password">Password</label>
        <input class="mh-input" id="s-password" name="password" type="password" value="" placeholder="<?= $passwordSet ? 'Saved. Leave blank to keep it.' : 'Password' ?>">
        <span class="mh-hint"><?= $this->e($source('password', 'MEETHOUR_PASSWORD')) ?> · never sent to the browser</span>
      </div>
    </div>
    <div class="mh-form-row">
      <div class="mh-field">
        <label for="s-api-key">API key (for the conference script)</label>
        <input class="mh-input" id="s-api-key" name="api_key" value="<?= $this->e($credentials['api_key']) ?>" placeholder="API key">
        <span class="mh-hint"><?= $this->e($source('api_key', 'MEETHOUR_API_KEY')) ?> · the Join page loads the JavaScript SDK with it</span>
      </div>
      <div class="mh-field">
        <label for="s-base-url">API base URL</label>
        <input class="mh-input" id="s-base-url" value="<?= $this->e($baseUrl) ?>" readonly>
        <span class="mh-hint">MEETHOUR_BASE_URL in .env</span>
      </div>
    </div>
    <div class="mh-form-actions">
      <button type="submit" class="mh-btn">Save &amp; connect</button>
    </div>
  </form>
  <p class="mh-hint mh-muted mh-mt">Values saved here last for this browser session and override <code>.env</code>. They stay on the server.</p>
</section>

<section class="mh-card">
  <div class="mh-card-header">
    <h2>Connection</h2>
    <?= $connected ? '<span class="mh-badge mh-badge-success">Connected</span>' : '<span class="mh-badge mh-badge-muted">Not connected</span>' ?>
  </div>
  <dl class="mh-kv">
    <dt>Account</dt><dd><?= $this->e($api->accountEmail() !== '' ? $api->accountEmail() : '—') ?></dd>
    <dt>Access token</dt><dd><?= $connected ? 'Kept in the server session' : '—' ?></dd>
    <dt>Expires</dt><dd><?= $connected && $expiresAt > 0 ? $this->e(gmdate('j M Y, H:i', $expiresAt) . ' UTC') : '—' ?></dd>
  </dl>
  <div class="mh-form-actions mh-mt">
    <?php if ($connected && $hasRefresh): ?>
      <form method="post" action="<?= $this->e($this->url('settings')) ?>">
        <?= $this->csrf() ?><input type="hidden" name="action" value="refresh">
        <button type="submit" class="mh-btn mh-btn-secondary">Refresh token</button>
      </form>
    <?php endif; ?>
    <form method="post" action="<?= $this->e($this->url('settings')) ?>" data-mh-confirm="Disconnect? The tokens and the credentials saved on this page are removed from the session.">
      <?= $this->csrf() ?><input type="hidden" name="action" value="disconnect">
      <button type="submit" class="mh-btn mh-btn-ghost">Disconnect</button>
    </form>
  </div>
</section>
