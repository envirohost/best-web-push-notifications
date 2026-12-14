// End-to-end check of the browser SDK against a running WordPress site.
// Usage: node tests/e2e/subscribe.mjs http://localhost:8098
// Needs Playwright with Chromium. Prints one JSON line per step; exits 1 on failure.
import { createRequire } from 'node:module'
const { chromium } = createRequire(import.meta.url)('playwright')

const base = process.argv[2] || 'http://localhost:8098'
const results = []
const step = (name, ok, detail = '') => { results.push({ name, ok, detail }); console.log(JSON.stringify({ name, ok, detail })) }

// Full Chromium (not the headless shell) in a persistent profile: the shell
// always denies notifications, and Chrome disables push in incognito.
const { mkdtempSync } = await import('node:fs')
const { tmpdir } = await import('node:os')
const { join } = await import('node:path')
const context = await chromium.launchPersistentContext(mkdtempSync(join(tmpdir(), 'bwpn-e2e-')), { channel: 'chromium' })
await context.grantPermissions(['notifications'], { origin: base })
const page = context.pages()[0] || await context.newPage()
const errors = []
page.on('requestfailed', (r) => { if (process.env.DEBUG) console.error('failed:', r.url()) })
page.on('pageerror', (e) => errors.push(e.message))
page.on('console', (m) => { if (m.type() === 'error' && !/favicon|404/.test(m.text())) errors.push(m.text()); if (process.env.DEBUG) console.error('console:', m.text()) })

await page.goto(base + '/', { waitUntil: 'load' })
const opts = await page.evaluate(() => window.BWPNOptions || null)
step('config printed', !!opts && !!opts.vapidPublicKey && !('token' in opts), opts ? opts.serverUrl : 'missing')

// The first subscription registers with the browser's push service; allow time.
await page.waitForFunction(() => localStorage.getItem('bwpn_endpoint'), null, { timeout: 60000 }).catch(() => {})
const sw = await page.evaluate(async (o) => {
  const reg = await navigator.serviceWorker.getRegistration(o.serviceWorkerScope)
  return reg ? { scope: reg.scope, script: (reg.active || reg.installing || reg.waiting || {}).scriptURL } : null
}, opts)
step('worker registered after permission granted', !!sw, JSON.stringify(sw))

const sub = await page.evaluate(async (o) => {
  const reg = await navigator.serviceWorker.getRegistration(o.serviceWorkerScope)
  const s = reg && await reg.pushManager.getSubscription()
  return s ? s.endpoint : null
}, opts)
if (sub) {
  step('browser push subscription created', true, sub)
  const synced = await page.evaluate(() => localStorage.getItem('bwpn_endpoint'))
  step('subscription stored on server', !!synced && synced === sub, synced || '')
} else {
  // Chromium without Google's push service (sandboxes, some CI) cannot subscribe.
  const reason = await page.evaluate(async (o) => {
    const reg = await navigator.serviceWorker.getRegistration(o.serviceWorkerScope)
    try { await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: o.vapidPublicKey }); return 'ok' } catch (e) { return e.name + ': ' + e.message }
  }, opts)
  const unavailable = /AbortError|push service|gcm|not available/i.test(reason)
  console.log(JSON.stringify({ name: 'browser push subscription created', skipped: unavailable, detail: reason }))
  if (!unavailable) step('browser push subscription created', false, reason)
}

// Optional: real delivery. Set WP_PATH to the WordPress folder to send with WP-CLI.
if (sub && process.env.WP_PATH) {
  const { execFileSync } = await import('node:child_process')
  const title = 'E2E ' + Date.now()
  const out = execFileSync('wp', ['--allow-root', '--path=' + process.env.WP_PATH, 'bwpn', 'send', 'Delivered through the real push service', '--title=' + title, '--now'], { encoding: 'utf8' })
  step('server sent the job', /completed/.test(out), out.trim().split('\n').pop())
  const shown = await page.waitForFunction(async ({ scope, t }) => {
    const reg = await navigator.serviceWorker.getRegistration(scope)
    const list = await reg.getNotifications()
    return list.some((n) => n.title === t)
  }, { scope: opts.serviceWorkerScope, t: title }, { timeout: 60000, polling: 1000 }).then(() => true).catch(() => false)
  step('browser received and showed the notification', shown, title)
}

step('bell rendered', await page.locator('#bwpn-settings-open').count() === 1)
if (sub) {
  // Opt out through the bell: the server must forget the subscription.
  await page.click('#bwpn-settings-open')
  const box = page.locator('#bwpn-settings-subscribed')
  const checked = await box.isChecked()
  step('bell shows subscribed', checked)
  if (checked) {
    await box.uncheck()
    await page.waitForFunction(() => localStorage.getItem('bwpn_optout') === '1', null, { timeout: 15000 }).catch(() => {})
    const status = await page.evaluate(async ({ url, endpoint }) => {
      const res = await fetch(url + '/subscriptions/status', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ endpoint }) })
      return res.json()
    }, { url: opts.serverUrl, endpoint: sub })
    step('opt-out removed the subscription on the server', status.subscribed === false, JSON.stringify(status))
  }
}

step('no page errors', errors.length === 0, errors.join(' | '))

// A new visitor (permission not decided yet) sees the opt-in prompt.
const visitor = await chromium.launchPersistentContext(mkdtempSync(join(tmpdir(), 'bwpn-e2e-')), { channel: 'chromium' })
const vpage = visitor.pages()[0] || await visitor.newPage()
await vpage.goto(base + '/', { waitUntil: 'load' })
const prompted = await vpage.waitForSelector('#bwpn-dialog-container', { state: 'visible', timeout: 15000 }).then(() => true).catch(() => false)
step('new visitor sees the opt-in prompt', prompted)
await visitor.close()

await context.close()
process.exit(results.every((r) => r.ok) ? 0 : 1)
