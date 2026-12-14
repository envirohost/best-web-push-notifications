// End-to-end migration test from a real Perfecty Push 1.x site.
//
// Usage: WP_PATH=/path/to/wordpress node tests/e2e/migrate-perfecty.mjs http://localhost:8096
//
// The WordPress site must have Perfecty Push active and Best Web Push
// Notifications installed but inactive. Steps:
//   1. A browser subscribes through Perfecty's own SDK.
//   2. Best Web Push Notifications is activated (automatic import), Perfecty is deactivated.
//   3. The same browser visits again: our worker takes over Perfecty's scope.
//   4. A notification sent by Best Web Push Notifications reaches that browser.
import { createRequire } from 'node:module'
import { spawnSync } from 'node:child_process'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const { chromium } = createRequire(import.meta.url)('playwright')
const base = process.argv[2] || 'http://localhost:8096'
const wpPath = process.env.WP_PATH
if (!wpPath) { console.error('Set WP_PATH'); process.exit(2) }

const results = []
const step = (name, ok, detail = '') => { results.push(ok); console.log(JSON.stringify({ name, ok, detail })) }
const wp = (...args) => {
  const r = spawnSync('wp', ['--allow-root', '--path=' + wpPath, ...args], { encoding: 'utf8' })
  return (r.stdout + r.stderr).trim()
}
const waitFor = async (page, fn, arg, seconds) => {
  for (let i = 0; i < seconds; i++) {
    if (await page.evaluate(fn, arg)) return true
    await page.waitForTimeout(1000)
  }
  return false
}

const context = await chromium.launchPersistentContext(mkdtempSync(join(tmpdir(), 'bwpn-mig-')), { channel: 'chromium' })
await context.grantPermissions(['notifications'], { origin: base })
const page = context.pages()[0] || await context.newPage()
if (process.env.DEBUG) {
  page.on('console', (m) => console.error('console:', m.text()))
  context.on('serviceworker', (w) => { console.error('sw started:', w.url()); w.on('console', (m) => console.error('sw console:', m.text())) })
}

// 1. Subscribe with Perfecty Push.
await page.goto(base + '/', { waitUntil: 'load' })
const perfectySub = await waitFor(page, async () => {
  for (const reg of await navigator.serviceWorker.getRegistrations()) {
    if (await reg.pushManager.getSubscription()) return true
  }
  return false
}, null, 60)
const endpoint = await page.evaluate(async () => {
  for (const reg of await navigator.serviceWorker.getRegistrations()) {
    const s = await reg.pushManager.getSubscription()
    if (s) return { endpoint: s.endpoint, scope: reg.scope, script: (reg.active || {}).scriptURL }
  }
  return null
})
step('browser subscribed through Perfecty Push', perfectySub, JSON.stringify(endpoint))
await page.waitForTimeout(3000)
const perfectyUsers = wp('db', 'query', 'SELECT COUNT(*) FROM wp_perfecty_push_users', '--skip-column-names')
step('Perfecty stored the subscriber', perfectyUsers.trim() === '1', perfectyUsers)

if (process.env.PERFECTY_SEND) {
  const t1 = 'Perfecty own ' + Date.now()
  console.error('perfecty broadcast:', wp('eval', "$r = Perfecty_Push_Lib_Push_Server::broadcast(Perfecty_Push_Lib_Payload::build('x', '" + t1 + "')); var_export($r);"))
  console.error('cron:', wp('cron', 'event', 'run', '--due-now').split('\n').slice(-2).join(' | '))
  const ok1 = await waitFor(page, async (t) => { for (const r of await navigator.serviceWorker.getRegistrations()) { if ((await r.getNotifications()).some((n) => n.title === t)) return true } return false }, t1, 45)
  console.error('Perfecty delivered to its own subscriber:', ok1)
  console.error('perfecty jobs:', wp('db', 'query', 'SELECT status, succeeded, failed FROM wp_perfecty_push_notifications', '--skip-column-names'))
}
// 2. Switch plugins.
step('activated Best Web Push Notifications', /Success/.test(wp('plugin', 'activate', 'best-web-push-notifications')))
const imported = wp('eval', 'echo BWPN_Lib_Db::count_subscribers(), "|", BWPN_Settings::scope();')
step('import copied the subscriber and scope', imported.startsWith('1|/perfecty/push'), imported)
if (process.env.SEND_BEFORE_SWITCH) {
  const t0 = 'Before switch ' + Date.now()
  console.error('send before switch:', wp('bwpn', 'send', 'x', '--title=' + t0, '--now').split('\n').pop())
  const ok0 = await waitFor(page, async (t) => { for (const r of await navigator.serviceWorker.getRegistrations()) { if ((await r.getNotifications()).some((n) => n.title === t)) return true } return false }, t0, 45)
  console.error('shown by Perfecty worker:', ok0)
}
wp('plugin', 'deactivate', 'perfecty-push-notifications')
if (process.env.DEBUG) wp('eval', 'BWPN_Settings::update(array("client_debug"=>1));')

// 3. Same browser visits again.
await page.goto(base + '/?after-migration', { waitUntil: 'load' })
const takenOver = await waitFor(page, async (scopeUrl) => {
  const reg = await navigator.serviceWorker.getRegistration(scopeUrl)
  return !!(reg && reg.active && reg.active.scriptURL.includes('bwpn_sw'))
}, base + '/perfecty/push', 30)
step('our worker replaced Perfecty\'s at the same scope', takenOver)
const sameSub = await page.evaluate(async ({ scopeUrl, ep }) => {
  const reg = await navigator.serviceWorker.getRegistration(scopeUrl)
  const s = reg && await reg.pushManager.getSubscription()
  return !!s && s.endpoint === ep
}, { scopeUrl: base + '/perfecty/push', ep: endpoint && endpoint.endpoint })
step('browser kept the same push subscription', sameSub)
if (process.env.DEBUG) {
  console.error('before:', JSON.stringify(endpoint))
  console.error('after:', JSON.stringify(await page.evaluate(async () => Promise.all((await navigator.serviceWorker.getRegistrations()).map(async (r) => ({ scope: r.scope, script: (r.active || {}).scriptURL, sub: ((await r.pushManager.getSubscription()) || {}).endpoint }))))))
  console.error('storage:', JSON.stringify(await page.evaluate(() => Object.assign({}, localStorage))))
}

// 4. Deliver.
const title = 'Migrated ' + Date.now()
if (process.env.DEBUG) console.error('rows before send:', wp('db', 'query', 'SELECT id, source, content_encoding, LEFT(endpoint,60) FROM wp_bwpn_subscribers', '--skip-column-names'))
const out = wp('bwpn', 'send', 'Sent after migrating from Perfecty Push', '--title=' + title, '--now')
step('server sent the job', /completed \(delivered 1,/.test(out), out.split('\n').pop())
const shown = await waitFor(page, async ({ scopeUrl, t }) => {
  const reg = await navigator.serviceWorker.getRegistration(scopeUrl)
  return (await reg.getNotifications()).some((n) => n.title === t)
}, { scopeUrl: base + '/perfecty/push', t: title }, 60)
step('migrated browser received the notification', shown, title)
if (!shown && process.env.DEBUG) {
  console.error('notifications:', JSON.stringify(await page.evaluate(async () => Promise.all((await navigator.serviceWorker.getRegistrations()).map(async (r) => ({ scope: r.scope, script: (r.active || {}).scriptURL, n: (await r.getNotifications()).map((x) => x.title) }))))))
  for (const w of context.serviceWorkers()) console.error('worker:', w.url())
  console.error('browser keys:', JSON.stringify(await page.evaluate(async () => { const r = (await navigator.serviceWorker.getRegistrations())[0]; return (await r.pushManager.getSubscription()).toJSON().keys })))
  console.error('sub server key:', await page.evaluate(async () => { const r = (await navigator.serviceWorker.getRegistrations())[0]; const k = new Uint8Array((await r.pushManager.getSubscription()).options.applicationServerKey); return btoa(String.fromCharCode(...k)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '') }))
  console.error('keys:', wp('eval', "$o=get_option('perfecty_push'); echo $o['vapid_public_key'], ' ', BWPN_Settings::public_key(), ' ', $o['vapid_private_key'] === BWPN_Settings::private_key() ? 'private-same' : 'private-DIFFERENT';"))
  console.error('perfecty row:', wp('db', 'query', 'SELECT key_p256dh, key_auth FROM wp_perfecty_push_users', '--skip-column-names'))
  console.error('our row:', wp('db', 'query', 'SELECT key_p256dh, key_auth, content_encoding FROM wp_bwpn_subscribers', '--skip-column-names'))
}

await context.close()
process.exit(results.every(Boolean) ? 0 : 1)
