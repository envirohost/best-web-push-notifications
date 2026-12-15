=== Best Web Push Notifications ===
Contributors: envirohost
Tags: push notifications, web push, notifications, self-hosted, pwa
Requires at least: 6.6
Tested up to: 7.2
Stable tag: 2.1.0
Requires PHP: 8.2
License: GPLv2 or later
License URI: https://www.gnu.org/licenses/gpl-2.0.html

Self-hosted web push notifications. Your keys and subscribers stay on your server: no SaaS, no fees, no third-party account.

== Description ==

Send browser push notifications straight from WordPress. Visitors opt in once, then get a notification on their phone or computer whenever you publish a post or send a message, even when your site is not open.

Everything runs on your own server. There is no external service to sign up for, no per-subscriber pricing and no lock-in: your VAPID keys and subscriber list live in your database, and you can export them at any time.

= Features =

* **Send now or schedule** from the admin, WP-CLI or your own code.
* **Notify on publish** with one tick in the block editor or classic editor. A post is sent once; editing it later never re-sends.
* **Reliable delivery**: batched, resumable sending with automatic recovery if a request is interrupted, and correct time zones.
* **Safe by default**: a configuration mistake never deletes your subscribers; only subscriptions the browser has really ended are removed.
* **Works with caching and Cloudflare**: no nonce in cached pages, cache-proof service worker.
* **Chrome, Edge, Firefox, Opera, Brave, Samsung Internet, Safari on macOS**, and iPhone/iPad when the site is added to the Home Screen (a hint explains how).
* **Configurable prompt**: after a number of visits, a delay or a scroll depth; your colour and button layout; optional bell; or the browser's own prompt for PWAs.
* **Inline subscribe button** with the `[bwpn_subscribe]` shortcode, or a link with `?bwpn_prompt=1`.
* **Audiences**: send to everyone, logged-in users, a user role or a language. With Polylang or WPML, posts go to subscribers in the post's language.
* **Rich notifications**: custom icon, large image, badge and up to two action buttons.
* **Click statistics** per notification (no personal data).
* **REST API** for sending from Zapier, Make or your own scripts (Application Passwords).
* **WooCommerce**: optional order status notifications to customers.
* **Multisite** network activation.
* **Import from Perfecty Push** automatically, keeping existing subscribers.
* **Backup and restore** subscribers, settings and keys (JSON or CSV).
* **Health checks** on the dashboard.
* **Developer friendly**: PHP API, filters and actions, REST API and WP-CLI commands.

= Based on Perfecty Push =

Best Web Push Notifications is a maintained fork of [Perfecty Push Notifications](https://wordpress.org/plugins/perfecty-push-notifications/) by Rowinson Gallego, rebuilt to fix the reasons notifications were scheduled but never delivered. Thank you to the original author.

= Privacy =

The plugin stores, for each subscribed browser: the push endpoint URL and encryption keys issued by the browser's push service, the date of subscription and, if the visitor is logged in, their user ID. It does not store IP addresses (they are only used briefly to rate-limit sign-ups). Notifications are delivered through the push service of the visitor's browser (for example Google, Mozilla, Apple or Microsoft), which receives the encrypted message.

= Documentation =

Guides for migration, Cloudflare and caching, the developer API and the architecture are in the [GitHub repository](https://github.com/envirohost/best-web-push-notifications/tree/main/docs).

== Installation ==

1. Install and activate the plugin from **Plugins > Add New**, or upload the zip under **Plugins > Add New > Upload Plugin**.
2. Your site must use **HTTPS**; browsers only allow push notifications on secure sites.
3. Open **Push Notifications > Dashboard** and check that every health check is green.
4. Visit your site, accept the prompt, then use **Push Notifications > Tools > Send me a test**.

If you use full-page caching or Cloudflare, set up a real cron job so scheduled notifications go out on time. See the Cloudflare guide in the documentation.

Moving from Perfecty Push? Activate this plugin while Perfecty Push is still active. Keys, settings and subscribers are imported automatically; then deactivate Perfecty Push.

== Frequently Asked Questions ==

= Do I need an account with a push service? =

No. Browsers provide free push services. The plugin creates its own VAPID key pair on activation and talks to them directly.

= Does it work on iPhone and iPad? =

Yes, on iOS and iPadOS 16.4 or later, once the visitor has added your site to the Home Screen. Apple does not allow web push in the Safari browser tab itself. The plugin shows a short hint explaining this.

= What happens if I change or lose my VAPID keys? =

Existing subscriptions only work with the keys they were made with. Keep a backup (Tools > Backup). If you restore a site, restore the keys too.

= Will my subscribers be deleted if something is misconfigured? =

No. If the push services reject your credentials, sending stops with an explanation and no subscriber is removed. Subscribers are only removed when the browser has ended the subscription, or after repeated delivery failures.

= Can I send from my own code? =

Yes:

`( new BWPN_Integration() )->broadcast( 'Sale starts now', 'My Shop', '', 'https://example.com/sale' );`

See the developer guide for filters, actions, the REST API and WP-CLI.

= Is the plugin compatible with Perfecty Push? =

It can run alongside it (its libraries are isolated), imports its data, and keeps the same PHP API method names. Deactivate Perfecty Push after importing so subscribers are not notified twice.

== Screenshots ==

1. Dashboard with delivery totals and health checks.
2. Sending a notification.
3. The opt-in prompt and bell on the site.
4. Block editor option to notify on publish.

== Changelog ==

= 2.1.0 =
* Fixes and features for every open Perfecty Push issue: audiences (role, logged-in, language with Polylang/WPML), click statistics, action buttons, badge, custom icon, REST send endpoint, subscribe shortcode and link, bell on/off, native prompt, accent colour, button layout, per-page loading, blocked-notifications message, subscriber search, "Send again", WooCommerce order notifications, multisite, AMP-safe output, headless config endpoint, featured-image option, decoded apostrophes in titles.
* Security: updated the JWT library used for signing.

= 2.0.0 =
* First release of the fork. Rebuilt sending engine (batched, resumable, crash-safe), new browser SDK and service worker, REST API without nonces, Perfecty Push import, backup and restore, WP-CLI, PHP 8.2+.
* Fixes the main upstream delivery problems: stuck jobs, time-zone shifts, broken non-English messages, subscribers deleted after a configuration error, skipped subscribers, Firefox Android errors and duplicate sends when updating posts.

== Upgrade Notice ==

= 2.1.0 =
Adds audiences, click statistics, action buttons, a subscribe shortcode, a REST API and more. The database is upgraded automatically.

= 2.0.0 =
New plugin based on Perfecty Push. Requires PHP 8.2. Activate it while Perfecty Push is active to import keys, settings and subscribers.
