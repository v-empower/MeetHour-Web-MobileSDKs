<?php
if (!defined('ABSPATH')) {
    exit;
}
get_header();
while (have_posts()) {
    the_post(); ?>
  <div class="mh-page-header"><div><h1><?php the_title(); ?></h1></div></div>
  <section class="mh-card">
    <?php if (!meethour_example_connected() && has_shortcode(get_the_content(), 'meethour_webinar')): ?>
      <div class="mh-alert mh-alert-warning" role="status"><strong>Not connected</strong>The webinar shortcode needs the plugin's access token. Add your credentials in wp-admin &gt; Meet Hour.</div>
    <?php endif; ?>
    <?php the_content(); ?>
  </section>
<?php }
get_footer();
