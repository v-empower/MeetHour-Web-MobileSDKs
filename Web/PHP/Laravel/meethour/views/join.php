<?php
/**
 * @var bool $connected @var string $meetingId @var string $pcode @var \MeetHour\Example\Result|null $details
 * @var array<string, mixed> $meeting @var array<int, array<string, mixed>> $people @var string|null $jwt @var string|null $as
 * @var \MeetHour\Example\Result|null $joinError @var string $apiKey @var string $domain @var string $release
 */
$self = $this->url('join', ['meeting_id' => $meetingId, 'pcode' => $pcode]);
$meeting = isset($meeting) ? $meeting : [];
$topic = $this->pick($meeting, ['topic', 'meeting_name'], '');
$summary = '';
if ($meeting !== []) {
    list($day, $time) = $this->when($meeting);
    $summary = implode(' · ', array_filter([$day, $time, $meetingId]));
}
$avatars = ['moderator' => '', 'participant' => ' mh-avatar-success', 'guest' => ' mh-avatar-warning'];
?>
<div class="mh-join-layout">
<?php if ($as !== null): ?>
  <div class="mh-card mh-join-side">
    <div class="mh-meeting-summary">
      <span class="mh-eyebrow">Meeting</span>
      <strong class="mh-mono"><?= $this->e($meetingId) ?></strong>
      <span class="mh-muted">Joined as <span class="mh-badge"><?= $this->e($as) ?></span></span>
      <a href="<?= $this->e($this->url('join')) ?>">Join another meeting</a>
    </div>
    <?php if ($apiKey === ''): ?>
      <div class="mh-alert mh-alert-warning" role="status"><strong>No API key</strong>Set MEETHOUR_API_KEY in .env (or on the Settings page): the conference script needs it.</div>
    <?php endif; ?>
    <a class="mh-btn mh-btn-secondary mh-btn-block" href="<?= $this->e($this->url('meetings')) ?>">Back to meetings</a>
  </div>
  <section class="mh-stage" aria-label="Conference">
    <div id="conference" class="mh-conference"></div>
  </section>
<?php else: ?>
  <div class="mh-card mh-join-side">
    <?php if ($meetingId !== '' && $details && $details->ok()): ?>
      <div class="mh-meeting-summary">
        <span class="mh-eyebrow">Meeting</span>
        <strong><?= $this->e($topic !== '' ? $topic : $meetingId) ?></strong>
        <span class="mh-muted"><?= $this->e($summary !== '' ? $summary : $meetingId) ?></span>
        <a href="<?= $this->e($this->url('join')) ?>">Join another meeting</a>
      </div>
    <?php endif; ?>

    <form class="mh-form" method="get" action="<?= $this->e($this->url('join')) ?>">
      <div class="mh-field"><label for="j-id">Meeting ID or join link</label><input class="mh-input" id="j-id" name="meeting_id" required placeholder="MH1234567890 or https://meethour.io/…" value="<?= $this->e($meetingId) ?>"></div>
      <div class="mh-field"><label for="j-pcode">Passcode</label><input class="mh-input" id="j-pcode" name="pcode" placeholder="Filled in from the meeting" value="<?= $this->e($pcode) ?>"></div>
      <div class="mh-form-actions"><button type="submit" class="mh-btn mh-btn-secondary">Find meeting</button></div>
    </form>

    <?php if ($joinError): ?>
      <div class="mh-alert mh-alert-danger" role="alert"><strong>Could not create a join token</strong><?= $this->e($joinError->message) ?></div>
    <?php endif; ?>

    <?php if ($meetingId !== ''): ?>
      <?= $this->partial('result', ['result' => $details, 'what' => 'The meeting']) ?>
      <form method="post" action="<?= $this->e($self) ?>" class="mh-form">
        <?= $this->csrf() ?>
        <h2>Join as</h2>
        <div class="mh-people" role="radiogroup" aria-label="Join as">
          <?php foreach ($people as $i => $p): ?>
            <label class="mh-person"><input type="radio" name="join_as" value="<?= $this->e($p['mode'] . ':' . (int) $p['contact_id']) ?>"<?= $i === 0 ? ' checked' : '' ?>><span class="mh-avatar<?= $avatars[$p['mode']] ?>" aria-hidden="true"><?= $this->e($this->initials((string) $p['name'])) ?></span><span class="mh-person-text"><span class="mh-person-name"><?= $this->e($p['name']) ?></span><span class="mh-person-role"><?= $this->e($p['role']) ?> · JWT for <?= $p['contact_id'] ? 'contact ' . (int) $p['contact_id'] : 'the account owner' ?></span></span></label>
          <?php endforeach; ?>
          <label class="mh-person"><input type="radio" name="join_as" value="guest:0"<?= $people === [] ? ' checked' : '' ?>><span class="mh-avatar<?= $avatars['guest'] ?>" aria-hidden="true">G</span><span class="mh-person-text"><span class="mh-person-name">Guest</span><span class="mh-person-role">No JWT · enters the name in the meeting</span></span></label>
        </div>
        <button type="submit" class="mh-btn mh-btn-lg mh-btn-block">Join</button>
        <p class="mh-hint mh-muted">Moderator and participant tokens come from <code>$client-&gt;meetings-&gt;generateJwt()</code> on the server.</p>
      </form>
    <?php endif; ?>
  </div>
  <section class="mh-stage" aria-label="Conference">
    <div class="mh-stage-empty">
      <span class="mh-stage-icon"><i class="mh-ico mh-ico-join" aria-hidden="true"></i></span>
      <strong>Your meeting opens here</strong>
      <p><?= $meetingId !== '' ? 'Pick who you join as, then Join. The conference loads in this panel.' : 'Enter a meeting ID or join link, then choose how to join.' ?></p>
      <span class="mh-stage-note">Embedded with the Meet Hour web SDK</span>
    </div>
  </section>
<?php endif; ?>
</div>

<?php if ($as !== null): ?>
  <script src="https://api.meethour.io/libs/<?= $this->e(rawurlencode($release)) ?>/external_api.min.js?apiKey=<?= $this->e(rawurlencode($apiKey)) ?>"></script>
  <script>
    (function () {
      if (typeof MeetHourExternalAPI === 'undefined') {
        document.getElementById('conference').innerHTML = '<div class="mh-stage-empty"><strong>The conference script did not load</strong><p>Check MEETHOUR_API_KEY and MEETHOUR_API_RELEASE.</p></div>';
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
<?php endif; ?>
