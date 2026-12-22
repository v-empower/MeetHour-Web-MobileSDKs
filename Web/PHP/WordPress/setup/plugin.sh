#!/bin/sh
# Fetches the Meet Hour plugin into /plugin and installs its Composer packages. Until meethour/php-sdk 1.2.0 is on
# Packagist, the SDK comes from its pull request branch (SDK_REF); after the release this script is no longer needed
# for the SDK and the plugin's own "^1.2" constraint is enough.
set -eu
if [ -f /plugin/meethour.php ] && [ "${REFRESH:-0}" != "1" ]; then
  echo "Plugin already installed (set REFRESH=1 to fetch it again)."
  exit 0
fi
rm -rf /plugin/* /plugin/.[!.]* 2>/dev/null || true
git clone --depth 1 --branch "$PLUGIN_REF" "$PLUGIN_REPO" /plugin
cd /plugin
composer config repositories.meethour-sdk '{"type": "vcs", "url": "https://github.com/v-empower/MeetHour-PHP-SDK.git", "no-api": true}'
# The plugin pins config.platform.php 7.4, but its iCal generator needs spatie/enum ^3 (PHP 8.0+), so resolve for
# PLATFORM_PHP instead (default 8.1, the oldest PHP the plugin's packages install on).
composer config platform.php "${PLATFORM_PHP:-8.1.0}"
# The plugin's composer.lock pins the released SDK; update only the SDK (and what it needs) to SDK_REF.
composer require --no-interaction --update-no-dev --update-with-all-dependencies "meethour/php-sdk:$SDK_REF"
composer install --no-dev --no-interaction --optimize-autoloader
rm -rf .git
chown -R 33:33 /plugin
echo "Meet Hour plugin installed from $PLUGIN_REF."
