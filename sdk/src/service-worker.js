/**
 * Best Web Push Notifications - service worker.
 *
 * The plugin serves this file from /?bwpn_sw=... and prepends
 * `self.BWPN_API = "<REST base URL>";` so the worker can report rotated
 * subscriptions without a page being open.
 */

export function parsePayload (event) {
  if (!event.data) return null
  try {
    return event.data.json()
  } catch {
    return { title: event.data.text() }
  }
}

export function notificationFrom (data) {
  const extra = data.extra || {}
  const options = {
    body: data.body || '',
    data: { url: extra.url_to_open || '/' },
    requireInteraction: !!data.require_interaction
  }
  if (data.icon) options.icon = data.icon
  if (data.image) options.image = data.image
  return { title: data.title || '', options }
}

export async function openOrFocus (clients, url) {
  const list = await clients.matchAll({ type: 'window', includeUncontrolled: true })
  for (const client of list) {
    if (client.url === url && 'focus' in client) return client.focus()
  }
  return clients.openWindow ? clients.openWindow(url) : null
}

/** Re-subscribes after the browser rotated the subscription, and tells the server. */
export async function handleSubscriptionChange (sw, event, fetchFn) {
  const oldSub = event.oldSubscription
  let newSub = event.newSubscription
  if (!newSub) {
    const key = oldSub && oldSub.options && oldSub.options.applicationServerKey
    if (!key) return null
    newSub = await sw.registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key })
  }
  if (!sw.BWPN_API) return newSub
  const json = newSub.toJSON()
  const encodings = (sw.PushManager && sw.PushManager.supportedContentEncodings) || []
  const body = {
    endpoint: json.endpoint,
    keys: json.keys,
    content_encoding: (encodings.length === 0 || encodings.includes('aes128gcm')) ? 'aes128gcm' : 'aesgcm'
  }
  if (oldSub && oldSub.endpoint) body.old_endpoint = oldSub.endpoint
  await fetchFn(sw.BWPN_API.replace(/\/+$/, '') + '/subscriptions', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body)
  })
  return newSub
}

export function install (sw) {
  sw.addEventListener('install', () => sw.skipWaiting())
  sw.addEventListener('activate', (event) => event.waitUntil(sw.clients.claim()))

  sw.addEventListener('push', (event) => {
    const data = parsePayload(event)
    if (!data) return
    const { title, options } = notificationFrom(data)
    event.waitUntil(sw.registration.showNotification(title, options))
  })

  sw.addEventListener('notificationclick', (event) => {
    event.notification.close()
    const url = (event.notification.data && event.notification.data.url) || '/'
    event.waitUntil(openOrFocus(sw.clients, url))
  })

  sw.addEventListener('pushsubscriptionchange', (event) => {
    event.waitUntil(handleSubscriptionChange(sw, event, sw.fetch.bind(sw)).catch(() => null))
  })
}

if (typeof self !== 'undefined' && typeof self.registration !== 'undefined' && typeof window === 'undefined') {
  install(self)
}

