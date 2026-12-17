# Project status

Last updated 2026-12-16.

## Summary

**Version 2.0.0 is released:**
https://github.com/envirohost/best-web-push-notifications/releases/tag/v2.0.0
(zip attached, built by the Release workflow). All CI checks pass (PHP
8.2/8.3/8.4 x WordPress 6.6/latest, PHPCS, PHPStan, composer audit, SDK).
The published zip was downloaded, installed on a fresh WordPress 7.2 site and
passed the full browser test, including real delivery.

What remains needs the maintainer: real-device checks and the WordPress.org
submission.

## Done

| Area | State |
|------|-------|
| Fork, history, licence, rename, trim | Done |
| Dependencies: web-push 11, Strauss prefixing; `composer audit` clean; npm production dependencies: none | Done |
| Core: settings, activation, cron/watchdog, DB layer (UTC, keyset), payload, HTTP adapter | Done |
| Push server (jobs, batches, results, locks, retries) | Done |
| Service worker and manifest endpoints | Done |
| REST subscribe API (no nonce, rate limits, allowlist, rotation) | Done |
| Post publisher, block editor panel, classic meta box | Done |
| Perfecty Push migrator | Done |
| Export / import (JSON with keys, CSV) | Done |
| Admin pages, privacy policy text | Done |
| WP-CLI | Done |
| Browser SDK and service worker (rewritten) | Done |
| PHPUnit (33 tests), jest (44 tests), browser E2E | Done |
| PHPCS (WordPress standards) and PHPStan level 5 | Clean |
| WordPress.org Plugin Check on 7.2 | No errors |
| Release zip build, GitHub Actions (tests, release, WordPress.org deploy) | Done |
| Docs: README, readme.txt, CHANGELOG, CONTRIBUTING, SECURITY, templates, docs/ | Done |
| WordPress.org listing: icon, banners, 4 screenshots (`.wordpress-org/`) | Done (replace if you want custom artwork) |

## Verification log

Environment: WordPress 7.1 and 7.2, PHP 8.3, MariaDB, Chromium (Playwright).

| Check | Result |
|-------|--------|
| PHPUnit: push server, subscriptions/REST, features (33 tests, 121 assertions) | Pass |
| SDK unit tests (44) and ESLint | Pass |
| PHPCS, PHPStan level 5 | Clean |
| Plugin Check (WordPress.org) on the WordPress.org zip, WordPress 7.2 | No errors |
| Zip installed on a fresh WordPress 7.2 site: activation, keys, health checks | Pass |
| Browser: config printed without nonce, worker registered at scope, real push subscription created and stored (`aes128gcm`) | Pass |
| Real delivery: `wp bwpn send --now` -> Google push service -> notification shown in Chromium | Pass |
| Migration from a real Perfecty Push 1.6.5 install (WordPress.org copy): browser subscribed via Perfecty, plugin activated, subscriber and scope imported, our worker took over Perfecty's scope, browser kept its original subscription with no duplicate | Pass |
| Block editor panel and classic meta box clicked through on WordPress 7.2: tick and custom title saved, publish queues one job with title and URL, flag cleared, published state shown | Pass |
| Earlier manual checks (session 2): rate limit, 410 removal, 403 keeps subscribers, stale locks, Perfecty import of 1,203 rows, admin pages | Pass |

Bugs found and fixed by these tests: the service worker scope was
normalised to a trailing slash, so on migrated sites (Perfecty used
`/perfecty/push`) browsers would have got a second registration and
duplicate notifications; SDK waited on the push service before
drawing the bell; Chromium's `jmt17.google.com` push host was rejected; the
send flag stayed ticked on republished posts; the Perfecty table check
failed where `SHOW TABLES` is restricted; settings saves from the importers
could reset other settings.

## Not yet verified (needs real devices)

- Safari on macOS, iPhone/iPad home-screen app (Apple push service)
- Firefox (Mozilla push service) and Edge on Windows (WNS)
- Delivery to a migrated Perfecty subscriber. In the test sandbox even Perfecty
  itself cannot deliver to subscriptions its SDK created (it reports success,
  the browser shows nothing), so this needs a real site. Run
  `tests/e2e/migrate-perfecty.mjs` against a staging copy, or send yourself a
  test after migrating.

Checklist: subscribe from each browser, run Tools > Send me a test, click
the notification (opens the post), unsubscribe with the bell, and confirm
the subscriber disappears from Subscribers.

## Remaining work

1. Manual checks on real devices (list above).
2. WordPress.org: account with 2FA, submit the `--wporg` zip, then add the
   SVN secrets for automatic deploys (see docs/release.md).

## Known limitations and decisions

- SDK dev dependencies: `npm audit` is clean; patched `brace-expansion`,
  `glob` and `minimatch` are pinned with `overrides` in `sdk/package.json`
  until jest/eslint pick them up. None of these ship.
- Notification history and logs are not imported from Perfecty (by design).
- Audience targeting (role, logged-in, language) arrived in 2.1.0; visitor-chosen topics are not built in.
- `Contributors: envirohost` in readme.txt assumes that WordPress.org
  username; change it if different.
