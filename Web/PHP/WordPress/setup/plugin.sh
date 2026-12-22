#!/bin/sh
# Fetches the Meet Hour plugin into /plugin and installs its Composer packages. Until meethour/php-sdk 1.2.0 is on
# Packagist, the SDK comes from its pull request branch (SDK_REF); after the release this script is no longer needed
# for the SDK and the plugin's own "^1.2" constraint is enough.
set -eu
if [ -f /plugin/.installed ] && [ "${REFRESH:-0}" != "1" ]; then
  echo "Plugin already installed (set REFRESH=1 to fetch it again)."
  exit 0
fi
rm -rf /plugin/* /plugin/.[!.]* 2>/dev/null || true
git clone --depth 1 --branch "$PLUGIN_REF" "$PLUGIN_REPO" /plugin
cd /plugin
composer config repositories.meethour-sdk '{"type": "vcs", "url": "https://github.com/v-empower/MeetHour-PHP-SDK.git", "no-api": true}'
# The plugin pins config.platform.php 7.4, but its composer.lock already needs PHP 8.1 (symfony/translation 6.4,
# carbonphp/carbon-doctrine-types 3), and a fresh resolve isn't possible: its iCal generator needs nesbot/carbon 2,
# and Composer blocks every Carbon 2 release because of security advisories. So keep the lock, resolve for
# PLATFORM_PHP (default 8.1), and update only the SDK (the lock pins SDK 1.0.2) with what it needs.
composer config platform.php "${PLATFORM_PHP:-8.1.0}"
composer require --no-interaction --update-no-dev --update-with-all-dependencies "meethour/php-sdk:$SDK_REF"
composer install --no-dev --no-interaction --optimize-autoloader
rm -rf .git
touch /plugin/.installed
chown -R 33:33 /plugin
echo "Meet Hour plugin installed from $PLUGIN_REF."
