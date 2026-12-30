# Meet Hour WordPress example

A ready-to-run WordPress site with the [Meet Hour plugin](https://github.com/v-empower/MeetHour-WordPress-Plugin), a
small theme built on the shared Meet Hour UI kit, and demo pages for the plugin's shortcodes. The plugin uses the
[Meet Hour PHP SDK](https://github.com/v-empower/MeetHour-PHP-SDK) (`MeetHourApp\Client\MeetHourClient`) for every API call.

The plugin's own admin screens (settings and access token, Quick Meeting, Schedule Meeting, Meetings, Recordings) are
the WordPress part of the Meet Hour examples. The other pages of [`PAGES.md`](../../_shared/PAGES.md) (contacts, hosts,
analytics, subscription, webhooks, API Explorer) are in the [plain PHP](../CorePHP), [Laravel](../Laravel) and
[CodeIgniter](../CodeIgniter) examples.

## Requirements

A Meet Hour account on the Developer plan or higher ([sign up](https://meethour.io)). The free trial is 2 days without a card, or 5 days if you add a card.

| | Oldest | Newest |
|---|---|---|
| WordPress | 5.9 (the plugin's minimum) | 7.2 |
| PHP | 8.1 (the plugin's minimum) | 8.5 (newest official WordPress image) |

Docker with Compose 2.24 or later. Nothing else: PHP, MariaDB and Composer run in containers.

## Setup

```bash
cd Web/PHP/WordPress
cp .env.example .env            # optional: add your MEETHOUR_* credentials
docker compose up -d            # MariaDB, WordPress, and the plugin with its Composer packages
docker compose run --rm setup   # installs WordPress, activates the plugin and theme, creates the demo pages
```

Open <http://localhost:8080> for the site and <http://localhost:8080/wp-admin> (user `admin`, password `admin`, or the
values in `.env`) for the Meet Hour menu. Without credentials the site works and shows "Not connected"; add them in
wp-admin > Meet Hour and click **Generate Access Token**, or put them in `.env` and run `setup` again.

Oldest supported WordPress and PHP: set `WORDPRESS_IMAGE=5.9-php8.1-apache` and `WORDPRESS_CLI_IMAGE=cli-2-php8.1` in `.env`, then
`docker compose down -v && docker compose up -d && docker compose run --rm setup`.

Stop: `docker compose down` (add `-v` to delete the site and database).

### Plugin and SDK version

The `plugin` service clones the plugin from its pull request branch (`PLUGIN_REF`, default `feat/php-sdk-1.2`, plugin
1.1.0) and installs its Composer packages. Until `meethour/php-sdk` 1.2.0 is on Packagist, it installs the SDK from the
SDK's `master` branch (`SDK_REF`, where 1.2 is merged), resolving from the plugin's `composer.json` (its `composer.lock`
predates SDK 1.2). After both releases, `PLUGIN_REF` becomes the release tag and the
SDK comes from Packagist (`^1.2`). To fetch the plugin again: `docker compose run --rm -e REFRESH=1 plugin`.

## `.env`

| Variable | Default | What it is |
|---|---|---|
| `WP_PORT` | `8080` | Port of the site. |
| `WP_ADMIN_USER`, `WP_ADMIN_PASSWORD`, `WP_ADMIN_EMAIL` | `admin` / `admin` / `admin@example.com` | WordPress administrator created by `setup`. |
| `MEETHOUR_CLIENT_ID`, `MEETHOUR_CLIENT_SECRET` | – | From **Developers** in the [portal](https://portal.meethour.io/customer/developers). Saved as the plugin's settings. |
| `MEETHOUR_USERNAME`, `MEETHOUR_PASSWORD` | – | Your Meet Hour account (Developer plan or higher). `setup` signs in once and saves the access token. |
| `MEETHOUR_API_KEY` | – | API key for the embedded conference. |
| `MEETHOUR_BASE_URL` | production | Another Meet Hour API, for example a local copy at `http://host.docker.internal:8800`. `docker-compose.yml` defines the plugin's `MEETHOUR_BASE_URL` constant from it (through `WORDPRESS_CONFIG_EXTRA`) in both the site and WP-CLI. |
| `MEETHOUR_DEMO_MEETING_ID` | – | Meeting shown on the Meeting page. |
| `MEETHOUR_DEMO_WEBINAR_ROOM` | – | Webinar shown on the Webinar page (Webinar plan). |
| `MEETHOUR_DEMO_RECORDING_POST_ID` | – | Post ID of a recording on wp-admin > Meet Hour > Recordings. |
| `WORDPRESS_IMAGE`, `WORDPRESS_CLI_IMAGE` | `php8.5-apache`, `cli-php8.5` | WordPress and WP-CLI images. |
| `PLUGIN_REF` | `feat/php-sdk-1.2` | Plugin branch or tag. |
| `PLATFORM_PHP` | the plugin's pin (8.1) | Resolve the plugin's Composer packages for another PHP version. |

`.env` is never committed; only `.env.example` is.

## Pages

| Page | What it shows |
|---|---|
| Home (`/`) | Connection status, the shortcodes, and the plugin's admin screens. |
| Meeting (`/meeting/`) | `[meethour meeting_id="…"]`: a meeting embedded in the page. |
| Webinar (`/webinar/`) | `[meethour_webinar room="…" role="visitor"]`: a webinar for site visitors; the join link is made on the server with `webinars.webinarToken`. |
| Recording (`/recording/`) | `[meethour recording_id="…"]`: a synced recording in a video player. |
| wp-admin > Meet Hour | Credentials and access token (`auth.login`, `auth.refreshToken`), "Fetch all Meet Hour data" (`meetings.upcomingMeetings`, `recordings.listRecordings`, ...). |
| wp-admin > Quick Meeting | `meetings.scheduleMeeting` for a meeting that starts now. |
| wp-admin > Schedule Meeting / Meetings | Meetings as WordPress posts: `scheduleMeeting`, `editMeeting`, `viewMeeting`, `deleteMeeting`, `generateJwt`. |
| wp-admin > Recordings | Recordings synced from Meet Hour, with their shortcodes. |

## How it's built

- `docker-compose.yml`: `db` (MariaDB 11), `plugin` (Composer: clones the plugin and installs the SDK into a volume),
  `wordpress` (Apache + PHP), and `setup` (WP-CLI, run once).
- `setup/plugin.sh`, `setup/wp-setup.sh`: the two scripts those services run.
- `theme/`: the "Meet Hour Example" theme: the app shell of [`layout.html`](../../_shared/layout.html) (sidebar, top bar
  with connection badge and theme toggle) around WordPress content. `theme/assets` holds the shared UI kit, copied by
  `Web/_shared/sync.sh`. No CSS framework.

## Screenshots

Taken with sample data, signed in as a sample account. The Meeting and Webinar pages embed the live Meet Hour
conference in an iframe, so they are not shown here.

| Home | Settings & token (wp-admin) |
|---|---|
| ![Home](screenshots/home.png) | ![Settings and access token](screenshots/settings.png) |
| **Meetings (wp-admin)** | **Schedule Meeting (wp-admin)** |
| ![Meetings](screenshots/meetings.png) | ![Schedule Meeting](screenshots/schedule.png) |

## Links

- Plugin: <https://github.com/v-empower/MeetHour-WordPress-Plugin>
- API reference: <https://docs.v-empower.com/docs/MeetHour-API/>
