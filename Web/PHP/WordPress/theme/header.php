<?php if (!defined('ABSPATH')) { exit; } ?><!DOCTYPE html>
<html <?php language_attributes(); ?> data-theme="light">
<head>
  <meta charset="<?php bloginfo('charset'); ?>">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <link rel="icon" href="https://portal.meethour.io/dist/images/favicon.png">
  <?php wp_head(); ?>
</head>
<body <?php body_class(); ?>>
<?php wp_body_open(); ?>
<div class="mh-app">
  <aside class="mh-sidebar" aria-label="Main navigation">
    <div class="mh-brand">
      <span class="mh-logo" role="img" aria-label="Meet Hour"></span>
      <small>SDK example · WordPress</small>
    </div>
    <nav class="mh-nav">
      <?php $section = null; foreach (meethour_example_nav() as $item): list($s, $label, $url, $current, $icon) = $item; ?>
        <?php if ($s !== $section): $section = $s; ?><div class="mh-nav-section"><?php echo esc_html($s); ?></div><?php endif; ?>
        <a href="<?php echo esc_url($url); ?>"<?php echo $current ? ' aria-current="page"' : ''; ?>><i class="mh-ico mh-ico-<?php echo esc_attr($icon); ?>" aria-hidden="true"></i><?php echo esc_html($label); ?></a>
      <?php endforeach; ?>
    </nav>
  </aside>
  <div class="mh-main">
    <header class="mh-topbar">
      <div class="mh-row">
        <button type="button" class="mh-btn mh-btn-ghost mh-menu-toggle" data-mh-menu-toggle aria-label="Menu"><i class="mh-ico mh-ico-menu" aria-hidden="true"></i></button>
        <ol class="mh-breadcrumb" aria-label="Breadcrumb">
          <li><a href="<?php echo esc_url(home_url('/')); ?>">Meet Hour</a></li>
          <li aria-current="page"><?php echo esc_html(is_front_page() ? 'Home' : (is_singular() ? (string) single_post_title('', false) : wp_get_document_title())); ?></li>
        </ol>
      </div>
      <div class="mh-topbar-actions">
        <?php if (meethour_example_connected()): ?>
          <span class="mh-badge mh-badge-success">Connected<?php echo get_option('meethour_username') ? ' · ' . esc_html(get_option('meethour_username')) : ''; ?></span>
        <?php else: ?>
          <a class="mh-badge mh-badge-muted" href="<?php echo esc_url(admin_url('admin.php?page=meethour-settings')); ?>">Not connected</a>
        <?php endif; ?>
        <button type="button" class="mh-icon-btn" data-mh-theme-toggle aria-label="Theme"></button>
      </div>
    </header>
    <main class="mh-content">
