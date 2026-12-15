# Upstream issues: status in this fork

Every open issue in [perfectyorg/perfecty-push-wp](https://github.com/perfectyorg/perfecty-push-wp/issues)
as of 2026-12-15 (64 issues), and how Best Web Push Notifications handles it.
Root causes of delivery failures are explained in [upstream-triage.md](upstream-triage.md).

Legend: **Fixed** (bug fixed or feature built, with tests where testable),
**Answered** (works already; how-to given), **Limit** (cannot be fixed in a
plugin: browser or vendor limitation, explained).

## Delivery and reliability

| Issue | Title | Status | Where / how |
|-------|-------|--------|-------------|
| [#210](https://github.com/perfectyorg/perfecty-push-wp/issues/210) | Scheduled but not delivered | Fixed | Crash-safe job locks, watchdog, keyset batches; cron health check and system-cron guide (docs/cloudflare.md) |
| [#180](https://github.com/perfectyorg/perfecty-push-wp/issues/180) | Job scheduled but not completed | Fixed | Same as #210 |
| [#190](https://github.com/perfectyorg/perfecty-push-wp/issues/190) | 9 hour difference | Fixed | All times UTC in PHP; scheduling in the site time zone |
| [#158](https://github.com/perfectyorg/perfecty-push-wp/issues/158) | Timezone issues | Fixed | Same as #190 |
| [#162](https://github.com/perfectyorg/perfecty-push-wp/issues/162) | Don't remove users on VAPID errors | Fixed | 401/403 never delete subscribers; job stops with an explanation |
| [#132](https://github.com/perfectyorg/perfecty-push-wp/issues/132) | 413 Entity Too Large (Firefox) | Fixed | web-push 11 padding; payload size cap |
| [#177](https://github.com/perfectyorg/perfecty-push-wp/issues/177) | Not showing in Firefox | Fixed | Same as #132 |
| [#201](https://github.com/perfectyorg/perfecty-push-wp/issues/201) | "Denied" after working at first | Fixed | Cached pages no longer carry an expiring nonce; stale nonces ignored |
| [#172](https://github.com/perfectyorg/perfecty-push-wp/issues/172) | Error on user registration/unregistration | Fixed | New nonce-free REST API (`bwpn/v1/subscriptions`) |
| [#181](https://github.com/perfectyorg/perfecty-push-wp/issues/181) | Service worker error on install | Fixed | Worker served from the site root with no-store headers, before redirects |
| [#159](https://github.com/perfectyorg/perfecty-push-wp/issues/159) | "Browser is not supported or SDK not enabled" | Fixed | New SDK; health checks show HTTPS/keys/cron problems; scope is virtual (no folder needed) |
| [#131](https://github.com/perfectyorg/perfecty-push-wp/issues/131) | Install error creating keys (Windows/IIS) | Fixed | OpenSSL health check with the `OPENSSL_CONF` fix; no GMP needed |
| [#211](https://github.com/perfectyorg/perfecty-push-wp/issues/211) | `&#039;` in site titles | Fixed | Entities decoded in titles and messages (test) |
| [#126](https://github.com/perfectyorg/perfecty-push-wp/issues/126) | Chrome mutes notifications | Limit | Chrome's "quiet permission UI" is browser-controlled. Mitigated: the custom prompt asks first, so the native request follows a user click |

## Posts and sending

| Issue | Title | Status | Where / how |
|-------|-------|--------|-------------|
| [#101](https://github.com/perfectyorg/perfecty-push-wp/issues/101) | Multiple notifications on post update | Fixed | Sends on the first publish only, once per post (test) |
| [#167](https://github.com/perfectyorg/perfecty-push-wp/issues/167) | Duplicate notifications in the editor | Fixed | Same as #101 |
| [#179](https://github.com/perfectyorg/perfecty-push-wp/issues/179) | Plugin-generated posts don't notify | Fixed | "Tick by default" applies to posts created by code, importers and the REST API (test) |
| [#186](https://github.com/perfectyorg/perfecty-push-wp/issues/186) | Always-send only for manual posts | Fixed | Same as #179 |
| [#187](https://github.com/perfectyorg/perfecty-push-wp/issues/187) | Disable featured image | Fixed | Setting "Use the featured image in post notifications" (test) |
| [#166](https://github.com/perfectyorg/perfecty-push-wp/issues/166) | Schedule notification in the editor | Fixed | Schedule the post itself: the notification goes out when it publishes. Standalone notifications can be scheduled on the Send screen |
| [#154](https://github.com/perfectyorg/perfecty-push-wp/issues/154) | Duplicate a notification job | Fixed | "Send again" action on Notifications pre-fills the Send form |
| [#161](https://github.com/perfectyorg/perfecty-push-wp/issues/161) | Message templates | Fixed | Any past notification can be reused as a template with "Send again" |
| [#185](https://github.com/perfectyorg/perfecty-push-wp/issues/185) | Send via API / Zapier / Make | Fixed | `POST /wp-json/bwpn/v1/notifications` with an Application Password (test) |
| [#171](https://github.com/perfectyorg/perfecty-push-wp/issues/171) | REST API support | Fixed | Same as #185, plus job status endpoint |
| [#141](https://github.com/perfectyorg/perfecty-push-wp/issues/141) | Custom icon in Send Notification | Fixed | Icon field with media library picker |
| [#114](https://github.com/perfectyorg/perfecty-push-wp/issues/114) | Select image from library | Fixed | Media library picker for image and icon |
| [#168](https://github.com/perfectyorg/perfecty-push-wp/issues/168) | Icon selector using the gallery | Fixed | Media picker in Settings (icon, badge) |
| [#206](https://github.com/perfectyorg/perfecty-push-wp/issues/206) | WebP images on iPhone | Limit | WebP works where large images are supported (Chrome, Edge, Android). Apple's push shows no large images at all on iPhone/Safari |
| [#115](https://github.com/perfectyorg/perfecty-push-wp/issues/115) | Custom image for welcome notification | Fixed | The welcome notification uses the icon and badge from Settings |
| [#118](https://github.com/perfectyorg/perfecty-push-wp/issues/118) | Action buttons | Fixed | Up to two buttons with links on the Send screen (Chrome, Edge, Android) |
| [#109](https://github.com/perfectyorg/perfecty-push-wp/issues/109) | Badge option | Fixed | Badge setting (Android status bar) |
| [#182](https://github.com/perfectyorg/perfecty-push-wp/issues/182) | Badge support | Fixed | Same as #109 |
| [#176](https://github.com/perfectyorg/perfecty-push-wp/issues/176) | Change default Chrome badge | Fixed | Same as #109 |
| [#95](https://github.com/perfectyorg/perfecty-push-wp/issues/95) | Conversion (click) stats | Fixed | Click counts and click-through rate per notification, no personal data (test) |

## Prompt, bell and subscribing

| Issue | Title | Status | Where / how |
|-------|-------|--------|-------------|
| [#96](https://github.com/perfectyorg/perfecty-push-wp/issues/96) | Delayed pop-up | Fixed | Delay, visit count and scroll depth triggers; `window.BWPN.prompt()` for custom timing |
| [#134](https://github.com/perfectyorg/perfecty-push-wp/issues/134) | Prompt without the bell | Fixed | Setting "Show the bell" |
| [#202](https://github.com/perfectyorg/perfecty-push-wp/issues/202) | Inline subscribe checkbox on a page | Fixed | `[bwpn_subscribe]` shortcode (subscribe/unsubscribe button with status) |
| [#57](https://github.com/perfectyorg/perfecty-push-wp/issues/57) | Passive opt-in section | Fixed | Same shortcode; turn the automatic prompt off with a high visit count |
| [#89](https://github.com/perfectyorg/perfecty-push-wp/issues/89) | Opt-in as a link / GDPR | Fixed | `?bwpn_prompt=1` link opens the prompt; nothing is stored before consent except a visit counter in the browser |
| [#174](https://github.com/perfectyorg/perfecty-push-wp/issues/174) | Ask permissions directly (TWA) | Fixed | Setting "Ask with the browser's own permission prompt" |
| [#124](https://github.com/perfectyorg/perfecty-push-wp/issues/124) | Message if notifications are disabled | Fixed | Bell and shortcode explain how to unblock (customisable text) |
| [#99](https://github.com/perfectyorg/perfecty-push-wp/issues/99) | Horizontal/vertical prompt buttons | Fixed | Setting "Prompt button layout" |
| [#153](https://github.com/perfectyorg/perfecty-push-wp/issues/153) | Customise colours | Fixed | Accent colour setting (default changed from orange to blue) |
| [#144](https://github.com/perfectyorg/perfecty-push-wp/issues/144) | JS event when widgets are drawn | Fixed | `bwpn:ready` event on `window` with the `window.BWPN` API |
| [#165](https://github.com/perfectyorg/perfecty-push-wp/issues/165) | Don't load CSS when controls are unused | Fixed | CSS and JS load only where the prompt is enabled (and per-page rules) |
| [#173](https://github.com/perfectyorg/perfecty-push-wp/issues/173) | Show only on specific pages | Fixed | Setting "Only load on these pages" with wildcards (test) |
| [#183](https://github.com/perfectyorg/perfecty-push-wp/issues/183) | iOS 16.4 web push | Fixed | Web app manifest, Home Screen hint, `aes128gcm`, Apple push host allowed |
| [#90](https://github.com/perfectyorg/perfecty-push-wp/issues/90) | OS / browser support | Fixed | Safari macOS and iOS 16.4+ (Home Screen) supported; see FAQ |

## Admin

| Issue | Title | Status | Where / how |
|-------|-------|--------|-------------|
| [#164](https://github.com/perfectyorg/perfecty-push-wp/issues/164) | Validate VAPID keys when updated | Fixed | Keys are validated (format and matching pair) on import/restore |
| [#163](https://github.com/perfectyorg/perfecty-push-wp/issues/163) | Protect critical fields | Fixed | Keys are never edited in a text box; only generated (with confirmation) or restored from a backup |
| [#139](https://github.com/perfectyorg/perfecty-push-wp/issues/139) | More columns on Users screen | Fixed | Subscribers: push service, user, language, source, failures, last delivery (no IP stored by design) |
| [#75](https://github.com/perfectyorg/perfecty-push-wp/issues/75) | Search subscribers | Fixed | Search by ID, endpoint, language, user login or email (test) |
| [#74](https://github.com/perfectyorg/perfecty-push-wp/issues/74) | HTTPS notice | Fixed | HTTPS health check (local development addresses allowed) |

## Integrations and site setups

| Issue | Title | Status | Where / how |
|-------|-------|--------|-------------|
| [#50](https://github.com/perfectyorg/perfecty-push-wp/issues/50) | Segmentation / user role targeting | Fixed | Send to everyone, logged-in users, a role or a language; REST `audience` (test) |
| [#178](https://github.com/perfectyorg/perfecty-push-wp/issues/178) | Multilingual (Polylang, WPML) | Fixed | Subscriber language stored; posts go to subscribers in the post's language with Polylang/WPML; `bwpn_post_audience` filter (test) |
| [#54](https://github.com/perfectyorg/perfecty-push-wp/issues/54) | Notification categories | Fixed | Audiences (role, language, logged-in) and the `bwpn_post_audience` filter route posts by any rule, e.g. category to role. Visitor-chosen topics are not built in |
| [#116](https://github.com/perfectyorg/perfecty-push-wp/issues/116) | WooCommerce integration | Fixed | Optional order status notifications to customers (test) |
| [#113](https://github.com/perfectyorg/perfecty-push-wp/issues/113) | Multisite support | Fixed | Network activation sets up every site, and new sites automatically; each site keeps its own keys and subscribers |
| [#160](https://github.com/perfectyorg/perfecty-push-wp/issues/160) | Headless (Nuxt) | Fixed | `GET /wp-json/bwpn/v1/config` gives the SDK settings; the service worker must be served from the front-end origin (browser rule) - see developer.md |
| [#189](https://github.com/perfectyorg/perfecty-push-wp/issues/189) | AMP (Transitional) errors | Fixed | No scripts or manifest link on AMP pages, so AMP validation passes; subscribing happens on the regular pages |
| [#58](https://github.com/perfectyorg/perfecty-push-wp/issues/58) | Compatible with AMP plugin | Fixed | Same as #189 |
| [#155](https://github.com/perfectyorg/perfecty-push-wp/issues/155) | Conflict with WPML + Super PWA + AMP | Fixed | The old front-end output is gone (no AMP output, no content filters); manifest link can be turned off for PWA plugins (`bwpn_print_manifest_link`) |
| [#197](https://github.com/perfectyorg/perfecty-push-wp/issues/197) | Merge two sites' subscribers | Limit | A subscription only works with the VAPID keys it was made with. Two sites with different keys cannot share one list; JSON import merges lists when both sites use the same keys |
| [#138](https://github.com/perfectyorg/perfecty-push-wp/issues/138) | Import from OneSignal | Limit | OneSignal does not export the browser encryption keys (p256dh/auth), so no plugin can take over OneSignal subscribers. Subscribers must opt in again; the CSV import accepts any service that does export keys |
