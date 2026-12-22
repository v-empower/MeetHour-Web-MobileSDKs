<?php
/**
 * The state of a failed call: "not connected", "upgrade needed" or the API's error message. Prints nothing on success.
 *
 * @var \MeetHour\Example\Result|null $result
 * @var string|null $what  what was being loaded, for the alert title
 */
if (!isset($result) || $result === null || $result->ok()) {
    return;
}
$what = isset($what) ? $what : 'This page';
?>
<?php if ($result->kind === 'not_connected'): ?>
  <?php if (!$this->once('not_connected')) { return; } ?>
  <div class="mh-card mh-empty">
    <h3>Not connected</h3>
    <p>Add your Meet Hour developer credentials on the Settings page (or in <code>.env</code>) to load this page.</p>
    <a class="mh-btn mh-mt" href="<?= $this->e($this->url('settings')) ?>">Go to Settings</a>
  </div>
<?php elseif ($result->kind === 'sdk_missing'): ?>
  <div class="mh-alert mh-alert-warning" role="status">
    <strong>Needs a newer Meet Hour PHP SDK</strong><?= $this->e($result->message) ?>
  </div>
<?php elseif (!empty($planAware) && $result->isPlanMissing()): ?>
  <div class="mh-alert mh-alert-warning" role="status">
    <strong>Not on your plan</strong><?= $this->e($result->message) ?>
    <a href="https://meethour.io/pricing" target="_blank" rel="noopener">See plans and upgrade</a>
  </div>
<?php else: ?>
  <div class="mh-alert mh-alert-danger" role="alert">
    <strong><?= $this->e($what) ?> could not be loaded</strong><?= $this->e($result->message) ?>
  </div>
<?php endif; ?>
