/**
 * Best Web Push Notifications - browser SDK core.
 *
 * Pure logic with injected browser objects, so every path can be unit tested.
 */

export const STORAGE_PREFIX = 'bwpn_'
export const DISMISS_DAYS = 30
export const RESYNC_HOURS = 24
// Perfecty Push 1.x served its worker from its plugin folder (service-worker-loader.js.php).
export const LEGACY_SCRIPT = /perfecty-push/i

/* ----------------------------------------------------------------------
 * Storage (localStorage, failure-safe)
 * -------------------------------------------------------------------- */

export function createStore (storage) {
  const get = (key) => {
    try { return storage ? storage.getItem(STORAGE_PREFIX + key) : null } catch { return null }
  }
  const set = (key, value) => {
    try { if (storage) storage.setItem(STORAGE_PREFIX + key, String(value)) } catch { /* private mode */ }
  }
  const del = (key) => {
    try { if (storage) storage.removeItem(STORAGE_PREFIX + key) } catch { /* private mode */ }
  }
  return {
    visits: () => parseInt(get('visits') || '0', 10) || 0,
    addVisit () { const n = this.visits() + 1; set('visits', n); return n },
    dismissedAt: () => parseInt(get('dismissed') || '0', 10) || 0,
    dismiss: (now = Date.now()) => set('dismissed', now),
    optedOut: () => get('optout') === '1',
    setOptedOut: (value) => value ? set('optout', '1') : del('optout'),
    syncedAt: () => parseInt(get('synced') || '0', 10) || 0,
    syncedEndpoint: () => get('endpoint') || '',
    setSynced: (endpoint, now = Date.now()) => { set('synced', now); set('endpoint', endpoint) },
    clearSynced: () => { del('synced'); del('endpoint') },
    iosHintDismissed: () => get('ioshint') === '1',
    dismissIosHint: () => set('ioshint', '1')
  }
}

/* ----------------------------------------------------------------------
 * Environment checks
 * -------------------------------------------------------------------- */

export function isSupported (win) {
  return !!(win && win.navigator && 'serviceWorker' in win.navigator && 'PushManager' in win && 'Notification' in win)
}

export function isIos (nav) {
  const ua = (nav && nav.userAgent) || ''
  const iPadOs = /Macintosh/.test(ua) && nav.maxTouchPoints > 1
  return /iPhone|iPad|iPod/.test(ua) || iPadOs
}

export function isStandalone (win) {
  return !!((win.navigator && win.navigator.standalone) ||
    (win.matchMedia && win.matchMedia('(display-mode: standalone)').matches))
}

/** iOS/iPadOS only offer web push to sites added to the Home Screen. */
export function needsIosHint (win) {
  return isIos(win.navigator) && !isStandalone(win)
}

export function permission (win) {
  return (win.Notification && win.Notification.permission) || 'default'
}

/* ----------------------------------------------------------------------
 * Prompt rules
 * -------------------------------------------------------------------- */

/**
 * Whether the opt-in prompt may be shown on this page view.
 * Visit counting happens before this check.
 */
export function shouldPrompt ({ perm, visits, promptVisits, dismissedAt, optedOut, now = Date.now() }) {
  if (perm !== 'default' || optedOut) return false
  if (visits < Math.max(1, promptVisits || 1)) return false
  if (dismissedAt && now - dismissedAt < DISMISS_DAYS * 86400000) return false
  return true
}

/**
 * Resolves when the configured delay and scroll depth are both reached.
 * delay in seconds, scroll in percent (0 = no scroll requirement).
 */
export function waitForTriggers (win, { delay = 0, scroll = 0 }) {
  const waitDelay = new Promise((resolve) => win.setTimeout(resolve, Math.max(0, delay) * 1000))
  const waitScroll = new Promise((resolve) => {
    if (!scroll) return resolve()
    const check = () => {
      const doc = win.document.documentElement
      const max = Math.max(1, doc.scrollHeight - win.innerHeight)
      const depth = (win.scrollY / max) * 100
      if (depth >= scroll || doc.scrollHeight <= win.innerHeight) {
        win.removeEventListener('scroll', check)
        resolve()
      }
    }
    win.addEventListener('scroll', check, { passive: true })
    check()
  })
  return Promise.all([waitDelay, waitScroll])
}

/* ----------------------------------------------------------------------
 * Push subscription helpers
 * -------------------------------------------------------------------- */

export function urlBase64ToUint8Array (base64) {
  const padding = '='.repeat((4 - (base64.length % 4)) % 4)
  const raw = atob((base64 + padding).replace(/-/g, '+').replace(/_/g, '/'))
  const out = new Uint8Array(raw.length)
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i)
  return out
}

export function bufferToBase64Url (buffer) {
  if (!buffer) return ''
  const bytes = new Uint8Array(buffer)
  let s = ''
  for (let i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i])
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

/** Prefer RFC 8291 aes128gcm (required by Safari); fall back to legacy aesgcm. */
export function contentEncoding (PushManagerCtor) {
  const list = (PushManagerCtor && PushManagerCtor.supportedContentEncodings) || []
  if (list.length === 0 || list.includes('aes128gcm')) return 'aes128gcm'
  return 'aesgcm'
}

export function sameKey (subscription, vapidKey) {
  const key = subscription && subscription.options && subscription.options.applicationServerKey
  if (!key) return true // Unknown (older browsers): assume it matches.
  return bufferToBase64Url(key) === vapidKey.replace(/=+$/, '')
}

export function subscriptionBody (subscription, encoding, oldEndpoint, lang) {
  const json = subscription.toJSON()
  const body = {
    endpoint: json.endpoint,
    keys: { p256dh: json.keys.p256dh, auth: json.keys.auth },
    content_encoding: encoding
  }
  if (lang) body.lang = String(lang).slice(0, 20)
  if (oldEndpoint && oldEndpoint !== json.endpoint) body.old_endpoint = oldEndpoint
  return body
}

/* ----------------------------------------------------------------------
 * REST client
 * -------------------------------------------------------------------- */

export function createApi (fetchFn, serverUrl) {
  const base = String(serverUrl || '').replace(/\/+$/, '')
  const post = async (path, body) => {
    const res = await fetchFn(base + path, {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body)
    })
    let data = null
    try { data = await res.json() } catch { /* empty body */ }
    if (!res.ok) {
      const error = new Error((data && data.message) || 'HTTP ' + res.status)
      error.status = res.status
      throw error
    }
    return data
  }
  return {
    subscribe: (body) => post('/subscriptions', body),
    unsubscribe: (endpoint) => post('/subscriptions/unsubscribe', { endpoint }),
    status: (endpoint) => post('/subscriptions/status', { endpoint })
  }
}

/* ----------------------------------------------------------------------
 * Service worker registration
 * -------------------------------------------------------------------- */

/** Resolves with the registration once it has an active worker. */
export function waitActive (registration, timeoutMs = 10000) {
  if (registration.active) return Promise.resolve(registration)
  return new Promise((resolve, reject) => {
    const worker = registration.installing || registration.waiting
    if (!worker) return reject(new Error('No service worker to wait for'))
    const timer = setTimeout(() => reject(new Error('Service worker activation timed out')), timeoutMs)
    worker.addEventListener('statechange', () => {
      if (worker.state === 'activated') { clearTimeout(timer); resolve(registration) }
      if (worker.state === 'redundant') { clearTimeout(timer); reject(new Error('Service worker became redundant')) }
    })
  })
}

/**
 * Finds a Perfecty Push registration left from before the migration,
 * in a different scope than ours, that still holds a subscription.
 */
export async function findLegacySubscription (container, ourScopeUrl) {
  if (!container.getRegistrations) return null
  const registrations = await container.getRegistrations()
  for (const reg of registrations) {
    const worker = reg.active || reg.waiting || reg.installing
    const script = (worker && worker.scriptURL) || ''
    if (!LEGACY_SCRIPT.test(script) || reg.scope === ourScopeUrl) continue
    const sub = await reg.pushManager.getSubscription()
    if (sub) return { registration: reg, subscription: sub }
  }
  return null
}

/* ----------------------------------------------------------------------
 * Controller: ties it together
 * -------------------------------------------------------------------- */

export function createController (win, options, deps = {}) {
  const nav = win.navigator
  const store = deps.store || createStore(win.localStorage)
  const api = deps.api || createApi(win.fetch.bind(win), options.serverUrl)
  const log = deps.log || (() => {})
  const scopeUrl = new URL(options.serviceWorkerScope || '/', win.location.href).href
  const encoding = contentEncoding(win.PushManager)

  const register = async () => {
    const reg = await nav.serviceWorker.register(options.serviceWorkerUrl, { scope: options.serviceWorkerScope })
    return waitActive(reg)
  }

  const getSubscription = async () => {
    const legacy = options.adoptLegacy ? await findLegacySubscription(nav.serviceWorker, scopeUrl) : null
    if (legacy) {
      log('Using the subscription of the previous Perfecty Push worker')
      return legacy.subscription
    }
    const reg = await nav.serviceWorker.getRegistration(options.serviceWorkerScope)
    return reg ? reg.pushManager.getSubscription() : null
  }

  /** Subscribes (or refreshes) and stores the subscription on the server. */
  const subscribe = async () => {
    const legacy = options.adoptLegacy ? await findLegacySubscription(nav.serviceWorker, scopeUrl) : null
    let sub = legacy ? legacy.subscription : null
    if (!sub) {
      const reg = await register()
      sub = await reg.pushManager.getSubscription()
      if (sub && !sameKey(sub, options.vapidPublicKey)) {
        log('Subscription uses old keys; replacing it')
        await sub.unsubscribe()
        sub = null
      }
      if (!sub) {
        sub = await reg.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: urlBase64ToUint8Array(options.vapidPublicKey)
        })
      }
    }
    const previous = store.syncedEndpoint()
    const lang = win.document && win.document.documentElement ? win.document.documentElement.lang : ''
    const result = await api.subscribe(subscriptionBody(sub, encoding, previous, lang))
    store.setSynced(sub.endpoint)
    store.setOptedOut(false)
    return result
  }

  const unsubscribe = async () => {
    const sub = await getSubscription()
    if (sub) {
      await api.unsubscribe(sub.endpoint)
      await sub.unsubscribe()
    }
    store.setOptedOut(true)
    store.clearSynced()
  }

  /** Keeps a granted subscription registered on the server (daily). */
  const sync = async (now = Date.now()) => {
    if (permission(win) !== 'granted' || store.optedOut()) return false
    const sub = await getSubscription()
    if (!sub) return subscribe()
    const fresh = store.syncedEndpoint() === sub.endpoint && now - store.syncedAt() < RESYNC_HOURS * 3600000
    if (fresh && sameKey(sub, options.vapidPublicKey)) return false
    return subscribe()
  }

  const requestAndSubscribe = async () => {
    const result = await win.Notification.requestPermission()
    if (result !== 'granted') return false
    await subscribe()
    return true
  }

  const isSubscribed = () => permission(win) === 'granted' && !store.optedOut() && !!store.syncedEndpoint()

  return { store, api, register, subscribe, unsubscribe, sync, requestAndSubscribe, getSubscription, isSubscribed, encoding }
}
