# Changelog

All notable changes. Format: [Keep a Changelog](https://keepachangelog.com/en/1.1.0/);
versions follow [Semantic Versioning](https://semver.org/).

## [2.1.0] - 2026-12-15

Addresses every open issue in the upstream Perfecty Push tracker
(see docs/upstream-issues.md).

### Added

- Audiences: everyone, logged-in users, a user role or a language; the
  subscriber's page language is stored. With Polylang or WPML, post
  notifications go to subscribers in the post's language
  (`bwpn_post_audience` filter).
- Click statistics per notification (count and click-through rate).
- Up to two action buttons, a badge (Android status bar) and a custom icon
  per notification; media library pickers.
- REST API: `POST /bwpn/v1/notifications` (Application Passwords),
  `GET /bwpn/v1/notifications/<id>`, `POST /bwpn/v1/clicks`,
  `GET /bwpn/v1/config` (headless front ends).
- `[bwpn_subscribe]` shortcode, `?bwpn_prompt=1` link trigger, and a
  `window.BWPN` API with a `bwpn:ready` event.
- Settings: show the bell, browser's own prompt (PWA/TWA), accent colour,
  prompt button layout, load only on chosen pages, blocked-notifications
  message, featured image in post notifications, click tracking,
  WooCommerce order notifications.
- "Send again" on past notifications (reuse as a template).
- Subscriber search and language column.
- WooCommerce order status notifications (optional).
- Multisite network activation, including sites created later.
- OpenSSL health check with the Windows `OPENSSL_CONF` fix.

### Changed

- Database schema version 2 (subscriber language, job audience and clicks);
  upgraded automatically.
- Default accent colour is blue instead of orange.
- No scripts or manifest link on AMP pages.

### Fixed

- `&#039;` and other entities in site titles.
- Posts created by code, importers or the REST API now follow the
  "notify by default" setting (covered by a test).

### Security

- web-token/jwt-library 4.2.7 -> 4.3.1 and spomky-labs/pki-framework
  1.6.3 -> 1.6.4 (advisories in RSA code paths this plugin does not use).

## [2.0.0] - 2026-12-15

First release of the fork of Perfecty Push Notifications 1.6.5.

### Fixed (upstream send failures, see docs/upstream-triage.md)

- Jobs no longer stop when one batch has zero successes.
- Jobs no longer stay locked forever after a crash; stale locks are taken
  over and a watchdog re-queues stuck jobs (#180, #210).
- All times are UTC computed in PHP; no more hours-off schedules (#158, #190).
- Non-English notifications are encoded without `\u` escapes and truncated
  multibyte-safely.
- Subscribing works on page-cached sites (no REST nonce needed).
- Subscribers are paged by id, so none are skipped or notified twice.
- 401/403 responses no longer delete subscribers (#162).
- Firefox Android 413 errors (#132) via web-push 11.
- Publishing sends once; updating a published post does not re-send
  (#101, #167).

### Added

- New browser SDK and service worker: DOM-safe UI, prompt after visits /
  delay / scroll, iPhone and iPad Add to Home Screen hint, bell opt-out,
  adoption of existing Perfecty subscriptions, `pushsubscriptionchange`
  handling; 12 KB total, no runtime dependencies.
- Per-subscriber content encoding (`aes128gcm` default).
- Service worker and web app manifest served from the site root with
  no-store headers.
- REST API `bwpn/v1/subscriptions`, `/unsubscribe`, `/status` with per-IP and
  global rate limits, push-service allowlist and endpoint rotation.
- Block editor panel and classic meta box with optional custom title.
- Perfecty Push import (keys, settings, scope, subscribers), automatic on
  first activation; the worker takes over Perfecty's exact scope so
  existing browsers keep their subscription.
- JSON backup/restore including VAPID keys, CSV export/import.
- Admin: dashboard with health checks, scheduling in the site time zone,
  cancel/resume jobs, Tools page, test send.
- WP-CLI `wp bwpn status|send|process|export|import|migrate-perfecty|keys`.
- Cloudflare-aware client IP; VAPID keys can be pinned in `wp-config.php`.
- Suggested privacy policy text.
- Test suites (PHPUnit, jest, browser end-to-end), PHPCS, PHPStan and
  GitHub Actions for tests and releases.
- Filters and actions, see docs/developer.md.

### Changed

- Requires PHP 8.2 and WordPress 6.6.
- Plugin slug, text domain, prefixes and REST namespace renamed to
  `best-web-push-notifications` / `bwpn`.
- minishlink/web-push 6.0.7 -> 11.0.0; vendor code namespace-prefixed
  (`BWPN\Vendor\`) so it can run next to Perfecty Push.
- Capabilities mapped to core ones; no roles are modified.
- Uninstall keeps data unless "Delete all data" is enabled.
- `BWPN_Integration::notify()` returns delivery counts; `broadcast()`
  accepts an optional timestamp.

### Removed

- jQuery UI and timepicker, Chart.js 2.9.4, About page, Perfecty branding,
  ramsey/uuid, Docker and SVN tooling, "unregister conflicting workers"
  option.
