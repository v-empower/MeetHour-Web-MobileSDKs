<?php
/**
 * Home of the example: what the Meet Hour plugin does, its shortcodes and its admin screens.
 */
if (!defined('ABSPATH')) {
    exit;
}
get_header();
$connected = meethour_example_connected();
$pluginActive = function_exists('mhvconf_meethour_client');
?>
<div class="mh-page-header">
  <div class="mh-page-title">
    <span class="mh-icon-chip"><i class="mh-ico mh-ico-home" aria-hidden="true"></i></span>
    <div><h1>Welcome</h1><p>Connect your Meet Hour developer account, then schedule your first meeting.</p></div>
  </div>
  <a class="mh-btn" href="<?php echo esc_url(admin_url($connected ? 'post-new.php?post_type=mhvconf_meetings' : 'admin.php?page=meethour-settings')); ?>"><?php echo $connected ? 'Next: schedule a meeting' : 'Connect your account'; ?></a>
</div>

<?php if (!$pluginActive): ?>
  <div class="mh-alert mh-alert-danger" role="alert"><strong>The Meet Hour plugin is not active</strong>Run <code>docker compose run --rm setup</code>, or activate it in wp-admin &gt; Plugins.</div>
<?php endif; ?>

<section class="mh-card">
  <div class="mh-card-header">
    <h2>Connection</h2>
    <?php echo $connected ? '<span class="mh-badge mh-badge-success">Connected</span>' : '<span class="mh-badge mh-badge-muted">Not connected</span>'; ?>
  </div>
  <?php if ($connected): ?>
    <p>The plugin has an access token for <strong><?php echo esc_html((string) get_option('meethour_username')); ?></strong>. It refreshes it by itself.</p>
  <?php else: ?>
    <p>Add your Client ID, Client Secret, username, password and API key in <a href="<?php echo esc_url(admin_url('admin.php?page=meethour-settings')); ?>">wp-admin &gt; Meet Hour</a> and click <strong>Generate Access Token</strong> (or put them in <code>.env</code> and run <code>docker compose run --rm setup</code>).</p>
  <?php endif; ?>
</section>

<section class="mh-card">
  <div class="mh-card-header"><h2>Shortcodes</h2><span class="mh-muted">Put them in any page or post.</span></div>
  <div class="mh-table-wrap">
    <table class="mh-table">
      <thead><tr><th>Shortcode</th><th>What it shows</th><th>Demo</th></tr></thead>
      <tbody>
        <tr><td><code>[meethour meeting_id="MH…"]</code></td><td>The meeting, embedded. <code>style</code> sets the iframe's CSS.</td><td><a class="mh-btn mh-btn-sm mh-btn-secondary" href="<?php echo esc_url(home_url('/meeting/')); ?>">Open</a></td></tr>
        <tr><td><code>[meethour_webinar room="MH…" role="visitor"]</code></td><td>A webinar for site visitors (Webinar plan). Roles: visitor, participant, presenter, panelist. The join link is made on the server per page view.</td><td><a class="mh-btn mh-btn-sm mh-btn-secondary" href="<?php echo esc_url(home_url('/webinar/')); ?>">Open</a></td></tr>
        <tr><td><code>[meethour recording_id="123"]</code></td><td>A recording synced from Meet Hour, in a video player. The ID is the WordPress post ID on the Recordings screen.</td><td><a class="mh-btn mh-btn-sm mh-btn-secondary" href="<?php echo esc_url(home_url('/recording/')); ?>">Open</a></td></tr>
      </tbody>
    </table>
  </div>
</section>

<section class="mh-card">
  <div class="mh-card-header"><h2>Plugin screens</h2><span class="mh-muted">In wp-admin, under Meet Hour.</span></div>
  <dl class="mh-kv">
    <dt>Meet Hour</dt><dd>Credentials, access token, and "Fetch all Meet Hour data" to sync meetings and recordings into WordPress.</dd>
    <dt>Quick Meeting</dt><dd>Starts a meeting now and embeds it.</dd>
    <dt>Schedule Meeting</dt><dd>Schedules a meeting on Meet Hour, with invitees from WordPress users (calendar invite included).</dd>
    <dt>Meetings</dt><dd>Your meetings as WordPress posts: join, edit, delete, copy the shortcode.</dd>
    <dt>Recordings</dt><dd>Recordings synced from Meet Hour, with their shortcodes.</dd>
  </dl>
  <p class="mh-hint mh-muted mh-mt">Pages and screens use the Meet Hour PHP SDK (<code>MeetHourApp\Client\MeetHourClient</code>) through the plugin. The other Meet Hour pages (contacts, hosts, analytics, webhooks, API Explorer) are in the plain PHP, Laravel and CodeIgniter examples.</p>
</section>
<?php
get_footer();
