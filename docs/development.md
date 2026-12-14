# Development

## Setup

Requirements: PHP 8.2+ with `openssl`, `mbstring`, `json`; Composer 2;
Node 20+ for the SDK; MySQL/MariaDB for tests.

```
git clone https://github.com/envirohost/best-web-push-notifications.git
cd best-web-push-notifications
composer install          # also runs Strauss -> vendor-prefixed/
```

## Branches and tags

| Ref | Content |
|-----|---------|
| `main` | Development branch |
| `fork-point` | Upstream Perfecty Push v1.6.5 (`c28bf94`) |
| `v1.x` tags | Upstream Perfecty Push releases |
| `upstream` remote | `perfectyorg/perfecty-push-wp` (add it yourself to compare) |

The SDK in `sdk/` is a git subtree of the Perfecty JS SDK with its history.

## Vendor prefixing

Runtime libraries (minishlink/web-push and its dependencies, nyholm/psr7)
are copied by Strauss into `vendor-prefixed/` under the `BWPN\Vendor\`
namespace (`composer prefix-namespaces`, run automatically after install).
The plugin only loads `vendor-prefixed/autoload.php`, lazily, when it sends
or generates keys. `vendor/` holds dev tools only and is not shipped.

## Checks

| Command | Runs |
|---------|------|
| `vendor/bin/phpunit` | 33 PHPUnit tests on the WordPress test suite (needs MySQL and a WordPress copy, see below) |
| `vendor/bin/phpcs` | WordPress Coding Standards + PHP 8.2 compatibility |
| `vendor/bin/phpstan analyse --memory-limit=1G` | PHPStan level 5 with WordPress and WP-CLI stubs |
| `cd sdk && npm test` | 44 jest tests for the SDK and service worker |
| `cd sdk && npm run lint` / `npm run build` | ESLint / build to `public/js/` |
| `node tests/e2e/subscribe.mjs <site-url>` | Real-browser test (see below) |
| `bin/build-zip.sh [--wporg]` | Release zip in `dist/` |

GitHub Actions runs all of these on every push and pull request
(`.github/workflows/tests.yml`): PHP 8.2/8.3/8.4 against WordPress 6.6 and
the latest version.

### PHPUnit

The bootstrap uses `wp-phpunit/wp-phpunit` and reads its settings from
environment variables:

```
WP_CORE_DIR=/path/to/wordpress \
WP_TESTS_DB_NAME=wordpress_test WP_TESTS_DB_USER=root WP_TESTS_DB_PASSWORD=secret \
vendor/bin/phpunit
```

The test database is wiped on every run; never point it at a real site.

### Browser end-to-end test

`tests/e2e/subscribe.mjs` opens the site in full Chromium (Playwright),
grants notification permission, and checks: SDK config printed, service
worker registered at the configured scope, a real push subscription created
with the browser's push service and stored by the plugin, bell rendered, no
page errors. With `WP_PATH=/path/to/wordpress` it also sends a notification
with WP-CLI and waits for the browser to show it, testing real delivery
through the push service.

```
WP_PATH=/srv/wp node tests/e2e/subscribe.mjs http://localhost:8080
```

`tests/e2e/migrate-perfecty.mjs` tests migration from a real Perfecty Push
install (see its header comment for the setup).

Use `http://localhost` (a secure context) or HTTPS. It needs full Chromium
(`channel: 'chromium'`) in a persistent profile: Playwright's headless shell
always denies notifications, and Chrome disables push in incognito.

## Local WordPress for manual testing

What was used to verify v2.0.0 work so far:

```
# MariaDB
mysql -uroot -e "CREATE DATABASE wp; CREATE USER 'wp'@'localhost' IDENTIFIED BY 'wp'; GRANT ALL ON *.* TO 'wp'@'localhost';"

# WordPress 7.1
mkdir /srv/wp && cd /srv/wp
wp core download --version=7.1
wp config create --dbname=wp --dbuser=wp --dbpass=wp
wp core install --url=https://bwpn.test --title="BWPN Test" --admin_user=admin --admin_password=admin --admin_email=admin@example.com --skip-email
ln -s /path/to/best-web-push-notifications wp-content/plugins/
wp plugin activate best-web-push-notifications
wp bwpn status
```

End-to-end sending without a browser: run a fake push service that answers
201/403/410 by path (`php -S 127.0.0.1:8099 router.php`), insert subscribers
whose endpoint points at it with `BWPN_Lib_Db::create_subscriber()` (this
bypasses the HTTPS/allowlist check on purpose), add
`add_filter( 'http_request_host_is_external', '__return_true' )`, then
schedule and `execute_job()`. Requests arrive encrypted with VAPID headers,
so this exercises the real web-push path.

For logic-only tests, replace the transport with
`BWPN_Lib_Push_Server::set_sender()` (see [developer.md](developer.md)).

## Restricted-network environments

In some restricted-network CI or sandbox environments, GitHub zip downloads through
`api.github.com` are blocked; git clones work. Every package except
`phpstan/phpstan` falls back to git automatically. PHPStan publishes no git
source, so:

1. `git clone --depth 1 -b <version> https://github.com/phpstan/phpstan /tmp/pst`
2. `git archive --format=zip --prefix=phpstan/ HEAD -o /tmp/phpstan.zip`
3. Point the `phpstan/phpstan` dist `url` in `composer.lock` at that file,
   `composer install`, then **restore `composer.lock`** before committing.

On a normal machine none of this is needed.
