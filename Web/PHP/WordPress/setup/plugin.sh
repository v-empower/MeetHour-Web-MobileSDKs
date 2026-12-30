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
# Resolve from the plugin's composer.json with its own config.platform.php (8.1). Its composer.lock predates
# SDK 1.2 and the Carbon 3 iCal generator, so it is not used. PLATFORM_PHP overrides the PHP version if set.
if [ -n "${PLATFORM_PHP:-}" ]; then composer config platform.php "$PLATFORM_PHP"; fi
rm -f composer.lock
composer require --no-interaction --no-update "meethour/php-sdk:$SDK_REF"
composer update --no-interaction --no-dev --optimize-autoloader
rm -rf .git
touch /plugin/.installed
chown -R 33:33 /plugin
echo "Meet Hour plugin installed from $PLUGIN_REF."
