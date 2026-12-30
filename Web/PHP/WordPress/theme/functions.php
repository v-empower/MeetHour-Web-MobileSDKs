<?php
/**
 * Meet Hour Example theme: loads the shared UI kit and adds nothing else.
 */
if (!defined('ABSPATH')) {
    exit;
}

add_action('after_setup_theme', function () {
    add_theme_support('title-tag');
});

add_action('wp_enqueue_scripts', function () {
    $dir = get_stylesheet_directory_uri();
    wp_enqueue_style('meethour-ui', $dir . '/assets/meethour-ui.css', [], '1.0.0');
    wp_enqueue_style('meethour-example', get_stylesheet_uri(), ['meethour-ui'], '1.0.0');
    wp_enqueue_script('meethour-ui', $dir . '/assets/meethour-ui.js', [], '1.0.0', ['strategy' => 'defer']);
});

/** Whether the Meet Hour plugin is active and has an access token. */
function meethour_example_connected(): bool
{
    return function_exists('mhvconf_meethour_client') && get_option('meethour_access_token', '') !== '';
}

/** Sidebar entries: [section, label, URL, current?, icon] (icon names from assets/meethour-ui.css, mh-ico-*). */
function meethour_example_nav(): array
{
    $page = function (string $slug, string $label, string $icon) {
        $p = get_page_by_path($slug);
        $url = $slug === 'home' ? home_url('/') : ($p ? get_permalink($p) : home_url('/' . $slug . '/'));
        $current = $slug === 'home' ? is_front_page() : is_page($slug);

        return ['Site', $label, $url, $current, $icon];
    };
    $admin = function (string $label, string $path, string $icon) {
        return ['Plugin screens (wp-admin)', $label, admin_url($path), false, $icon];
    };

    return [
        $page('home', 'Home', 'home'),
        $page('meeting', 'Meeting shortcode', 'join'),
        $page('webinar', 'Webinar shortcode', 'webinars'),
        $page('recording', 'Recording shortcode', 'recordings'),
        $admin('Settings & token', 'admin.php?page=meethour-settings', 'settings'),
        $admin('Quick Meeting', 'admin.php?page=meethour-instant', 'plus'),
        $admin('Schedule Meeting', 'post-new.php?post_type=mhvconf_meetings', 'schedule'),
        $admin('Meetings', 'edit.php?post_type=mhvconf_meetings', 'meetings'),
        $admin('Recordings', 'edit.php?post_type=mhvconf_recordings', 'recordings'),
    ];
}

/** Icon of the page being shown, for the header card (same names as the sidebar). */
function meethour_example_icon(): string
{
    foreach (meethour_example_nav() as $item) {
        if ($item[3]) {
            return $item[4];
        }
    }

    return 'home';
}
