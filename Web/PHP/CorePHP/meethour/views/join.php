<?php
/**
 * @var bool $connected @var string $meetingId @var string $pcode @var \MeetHour\Example\Result|null $details
 * @var array<int, array<string, mixed>> $people @var string|null $jwt @var string|null $as
 * @var \MeetHour\Example\Result|null $joinError @var string $apiKey @var string $domain @var string $release
 */
$self = $this->url('join', ['meeting_id' => $meetingId, 'pcode' => $pcode]);
?>
<?php if ($as !== null): ?>
  <section class="mh-card">
    <div class="mh-card-header">
      <h2><?= $this->e($meetingId) ?> <span class="mh-badge"><?= $this->e($as) ?></span></h2>
      <a class="mh-btn mh-btn-secondary" href="<?= $this->e($this->url('join')) ?>">Join another meeting</a>
    </div>
    <?php if ($apiKey === ''): ?>
      <div class="mh-alert mh-alert-warning" role="status"><strong>No API key</strong>Set MEETHOUR_API_KEY in .env (or on the Settings page): the conference script needs it.</div>
    <?php endif; ?>
    <div class="mh-conference-frame"><div id="conference" class="mh-conference"></div></div>
  </section>
  <script src="https://api.meethour.io/libs/<?= $this->e(rawurlencode($release)) ?>/external_api.min.js?apiKey=<?= $this->e(rawurlencode($apiKey)) ?>"></script>
  <script>
    (function () {
      if (typeof MeetHourExternalAPI === 'undefined') {
        document.getElementById('conference').innerHTML = '<div class="mh-empty"><h3>The conference script did not load</h3><p>Check MEETHOUR_API_KEY and MEETHOUR_API_RELEASE.</p></div>';
        return;
      }
      var api = new MeetHourExternalAPI(<?= json_encode($domain) ?>, {
        roomName: <?= json_encode($meetingId) ?>,
        parentNode: document.getElementById('conference'),
        jwt: <?= json_encode((string) $jwt) ?> || undefined,
        apiKey: <?= json_encode($apiKey) ?>,
        pcode: <?= json_encode($pcode) ?>,
        interfaceConfigOverwrite: {
          applyMeetingSettings: true,
          disablePrejoinHeader: true,
          disablePrejoinFooter: true,
          SHOW_MEET_HOUR_WATERMARK: false,
          ENABLE_DESKTOP_DEEPLINK: false,
          HIDE_DEEP_LINKING_LOGO: true,
          MOBILE_APP_PROMO: false,
          ENABLE_MOBILE_BROWSER: true
        }
      });
      api.addListener('readyToClose', function () { window.location.href = <?= json_encode($this->url('meetings')) ?>; });
    })();
  </script>
<?php else: ?>
  <section class="mh-card">
    <div class="mh-card-header"><h2>Meeting</h2></div>
    <form class="mh-form" method="get" action="<?= $this->e($this->url('join')) ?>">
      <div class="mh-form-row">
        <div class="mh-field"><label for="j-id">Meeting ID or join link</label><input class="mh-input" id="j-id" name="meeting_id" required placeholder="MH1234567890 or https://meethour.io/…" value="<?= $this->e($meetingId) ?>"></div>
        <div class="mh-field"><label for="j-pcode">Passcode</label><input class="mh-input" id="j-pcode" name="pcode" placeholder="Filled in from the meeting" value="<?= $this->e($pcode) ?>"></div>
      </div>
      <div class="mh-form-actions"><button type="submit" class="mh-btn mh-btn-secondary">Find meeting</button></div>
    </form>
  </section>

  <?php if ($joinError): ?>
    <div class="mh-alert mh-alert-danger" role="alert"><strong>Could not create a join token</strong><?= $this->e($joinError->message) ?></div>
  <?php endif; ?>

  <?php if ($meetingId !== ''): ?>
    <section class="mh-card">
      <div class="mh-card-header"><h2>How do you want to join?</h2></div>
      <?= $this->partial('result', ['result' => $details, 'what' => 'The meeting']) ?>
      <?php if ($details && $details->ok()): ?>
        <p class="mh-muted"><?= $this->e($this->pick((array) $details->get('meeting', []), ['topic'], $meetingId)) ?></p>
      <?php endif; ?>
      <div class="mh-table-wrap"><table class="mh-table">
        <thead><tr><th>Join as</th><th>Role</th><th>Token</th><th><span class="mh-sr-only">Join</span></th></tr></thead>
        <tbody>
        <?php foreach ($people as $p): ?>
          <tr>
            <td><?= $this->e($p['name']) ?></td>
            <td><span class="mh-badge<?= $p['mode'] === 'moderator' ? '' : ' mh-badge-muted' ?>"><?= $this->e($p['role']) ?></span></td>
            <td class="mh-muted">JWT for <?= $p['contact_id'] ? 'contact ' . (int) $p['contact_id'] : 'the account owner' ?></td>
            <td class="mh-actions">
              <form method="post" action="<?= $this->e($self) ?>">
                <?= $this->csrf() ?><input type="hidden" name="mode" value="<?= $this->e($p['mode']) ?>"><input type="hidden" name="contact_id" value="<?= (int) $p['contact_id'] ?>">
                <button type="submit" class="mh-btn mh-btn-sm">Join</button>
              </form>
            </td>
          </tr>
        <?php endforeach; ?>
          <tr>
            <td>Guest</td><td><span class="mh-badge mh-badge-muted">Guest</span></td><td class="mh-muted">No JWT: enters the name in the meeting</td>
            <td class="mh-actions">
              <form method="post" action="<?= $this->e($self) ?>">
                <?= $this->csrf() ?><input type="hidden" name="mode" value="guest">
                <button type="submit" class="mh-btn mh-btn-sm mh-btn-secondary">Join as guest</button>
              </form>
            </td>
          </tr>
        </tbody>
      </table></div>
      <p class="mh-hint mh-muted mh-mt">Moderator and participant tokens come from <code>$client-&gt;meetings-&gt;generateJwt()</code> on the server.</p>
    </section>
  <?php endif; ?>
<?php endif; ?>
