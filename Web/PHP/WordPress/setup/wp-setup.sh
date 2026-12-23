#!/bin/sh
# Installs WordPress (if needed), activates the Meet Hour plugin and the example theme, saves the MEETHOUR_* values
# from .env as the plugin's settings, signs in once to get an access token, and creates the demo pages.
set -eu
cd /var/www/html
until wp db check >/dev/null 2>&1; do echo "Waiting for the database..."; sleep 2; done

if ! wp core is-installed 2>/dev/null; then
  wp core install --url="$WP_URL" --title="Meet Hour WordPress example" \
    --admin_user="${WP_ADMIN_USER:-admin}" --admin_password="${WP_ADMIN_PASSWORD:-admin}" \
    --admin_email="${WP_ADMIN_EMAIL:-admin@example.com}" --skip-email
fi
wp rewrite structure '/%postname%/' --hard >/dev/null
wp plugin activate meethour
wp theme activate meethour-example

for pair in client_id:MEETHOUR_CLIENT_ID client_secret:MEETHOUR_CLIENT_SECRET username:MEETHOUR_USERNAME \
            password:MEETHOUR_PASSWORD api_key:MEETHOUR_API_KEY; do
  option="meethour_${pair%%:*}"
  value=$(printenv "${pair#*:}" || true)
  if [ -n "$value" ]; then wp option update "$option" "$value" >/dev/null; fi
done

if [ -n "${MEETHOUR_CLIENT_ID:-}" ] && [ -n "${MEETHOUR_PASSWORD:-}" ]; then
  wp eval '
    try {
        mhvconf_meethour_store_tokens(mhvconf_meethour_client()->login([
            "username" => get_option("meethour_username"),
            "password" => get_option("meethour_password"),
        ]));
        echo "Signed in to Meet Hour: access token saved.\n";
    } catch (\Throwable $e) {
        echo "Meet Hour sign-in failed: " . $e->getMessage() . "\n";
    }'
else
  echo "No MEETHOUR_* credentials in .env: add them in wp-admin > Meet Hour."
fi

page() { # slug title content
  id=$(wp post list --post_type=page --name="$1" --field=ID --format=ids)
  if [ -z "$id" ]; then
    wp post create --post_type=page --post_status=publish --post_name="$1" --post_title="$2" --post_content="$3" --porcelain >/dev/null
  else
    wp post update "$id" --post_title="$2" --post_content="$3" >/dev/null
  fi
}
MEETING="${MEETHOUR_DEMO_MEETING_ID:-}"
WEBINAR="${MEETHOUR_DEMO_WEBINAR_ROOM:-}"
RECORDING="${MEETHOUR_DEMO_RECORDING_POST_ID:-}"
page meeting "Meeting" "<!-- wp:paragraph --><p>The <code>[[meethour meeting_id=\"…\"]]</code> shortcode embeds a meeting. Visitors join from this page.</p><!-- /wp:paragraph -->
<!-- wp:shortcode -->[meethour meeting_id=\"${MEETING:-MH0000000000}\" style=\"width:100%;height:70vh;border:0\"]<!-- /wp:shortcode -->"
page webinar "Webinar" "<!-- wp:paragraph --><p>The <code>[[meethour_webinar room=\"…\"]]</code> shortcode embeds a webinar (Webinar plan). Visitors watch; signed-in users join with their name.</p><!-- /wp:paragraph -->
<!-- wp:shortcode -->[meethour_webinar room=\"${WEBINAR:-MH0000000000}\" role=\"visitor\"]<!-- /wp:shortcode -->"
page recording "Recording" "<!-- wp:paragraph --><p>The <code>[[meethour recording_id=\"…\"]]</code> shortcode plays a recording synced from Meet Hour (wp-admin &gt; Meet Hour &gt; Recordings lists the IDs).</p><!-- /wp:paragraph -->
<!-- wp:shortcode -->[meethour recording_id=\"${RECORDING:-0}\"]<!-- /wp:shortcode -->"
home=$(wp post list --post_type=page --name=home --field=ID --format=ids)
[ -z "$home" ] && home=$(wp post create --post_type=page --post_status=publish --post_name=home --post_title="Meet Hour WordPress example" --post_content="" --porcelain)
wp option update show_on_front page >/dev/null
wp option update page_on_front "$home" >/dev/null
echo "Done. Site: $WP_URL  Admin: $WP_URL/wp-admin (user ${WP_ADMIN_USER:-admin})"
