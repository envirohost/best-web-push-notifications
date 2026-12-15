import { createBell, createDialog, createIosHint } from './ui'
import { handleSubscriptionChange, install, notificationFrom, openOrFocus, parsePayload } from './service-worker'
import { start } from './app'

const OPTIONS = {
  dialogTitle: '<img src=x onerror=alert(1)>Get updates?',
  dialogSubmit: 'Yes',
  dialogCancel: 'No',
  settingsTitle: 'Notifications',
  settingsOptIn: 'Receive notifications',
  settingsUpdateError: 'Could not change it',
  promptIconUrl: 'https://s/icon.png',
  hideBellAfterSubscribe: false
}

beforeEach(() => { document.body.innerHTML = '' })

describe('dialog', () => {
  test('renders settings as text, never markup', () => {
    createDialog(document, OPTIONS, { onAccept () {}, onDismiss () {} })
    expect(document.querySelector('.bwpn-dialog-title').textContent).toBe(OPTIONS.dialogTitle)
    expect(document.querySelectorAll('img[src="x"]').length).toBe(0)
    expect(document.querySelector('.bwpn-dialog-icon').getAttribute('src')).toBe('https://s/icon.png')
  })

  test('accept and dismiss hide it and call back', () => {
    const onAccept = jest.fn()
    const onDismiss = jest.fn()
    const d = createDialog(document, OPTIONS, { onAccept, onDismiss })
    d.show()
    expect(d.element.style.display).toBe('block')
    document.getElementById('bwpn-dialog-subscribe').click()
    expect(onAccept).toHaveBeenCalled()
    expect(d.element.style.display).toBe('none')
    d.show()
    document.getElementById('bwpn-dialog-cancel').click()
    expect(onDismiss).toHaveBeenCalled()
  })
})

describe('bell', () => {
  function bell (overrides = {}) {
    const state = { subscribed: false, denied: false }
    const cb = {
      isSubscribed: () => state.subscribed,
      isDenied: () => state.denied,
      onOpenWhenNotGranted: jest.fn(() => false),
      onToggle: jest.fn(async (on) => { state.subscribed = on }),
      ...overrides
    }
    const b = createBell(document, OPTIONS, cb)
    return { b, cb, state }
  }

  test('opens the panel and toggles the subscription', async () => {
    const { cb } = bell()
    document.getElementById('bwpn-settings-open').click()
    expect(document.getElementById('bwpn-settings-form').style.display).toBe('block')
    const box = document.getElementById('bwpn-settings-subscribed')
    box.checked = true
    box.dispatchEvent(new Event('change'))
    await new Promise((resolve) => setTimeout(resolve, 0))
    expect(cb.onToggle).toHaveBeenCalledWith(true)
    expect(box.checked).toBe(true)
  })

  test('shows the error text when the toggle fails', async () => {
    bell({ onToggle: async () => { throw new Error('x') } })
    const box = document.getElementById('bwpn-settings-subscribed')
    box.checked = true
    box.dispatchEvent(new Event('change'))
    await new Promise((resolve) => setTimeout(resolve, 0))
    expect(document.getElementById('bwpn-settings-notification').textContent).toBe('Could not change it')
  })

  test('opens the dialog instead when permission was never asked', () => {
    const { cb } = bell({ onOpenWhenNotGranted: jest.fn(() => true) })
    document.getElementById('bwpn-settings-open').click()
    expect(cb.onOpenWhenNotGranted).toHaveBeenCalled()
    expect(document.getElementById('bwpn-settings-form').style.display).toBe('none')
  })

  test('hides after subscribing when configured', () => {
    document.body.innerHTML = ''
    const b = createBell(document, { ...OPTIONS, hideBellAfterSubscribe: true }, {
      isSubscribed: () => true, isDenied: () => false, onOpenWhenNotGranted: () => false, onToggle: async () => {}
    })
    expect(b.element.style.display).toBe('none')
  })

  test('closes on outside click', () => {
    bell()
    document.getElementById('bwpn-settings-open').click()
    document.body.click()
    expect(document.getElementById('bwpn-settings-form').style.display).toBe('none')
  })
})

test('iOS hint dismisses', () => {
  const onDismiss = jest.fn()
  createIosHint(document, 'Add to Home Screen', onDismiss)
  expect(document.querySelector('.bwpn-ios-hint').textContent).toContain('Add to Home Screen')
  document.querySelector('.bwpn-ios-hint-close').click()
  expect(onDismiss).toHaveBeenCalled()
  expect(document.querySelector('.bwpn-ios-hint')).toBeNull()
})

describe('service worker', () => {
  test('parses JSON and plain text payloads', () => {
    expect(parsePayload({ data: { json: () => ({ title: 'T' }) } })).toEqual({ title: 'T' })
    expect(parsePayload({ data: { json () { throw new Error('x') }, text: () => 'plain' } })).toEqual({ title: 'plain' })
    expect(parsePayload({})).toBeNull()
  })

  test('maps the plugin (and Perfecty) payload format', () => {
    const n = notificationFrom({ title: 'T', body: 'B', icon: 'i', image: 'img', require_interaction: true, extra: { url_to_open: 'https://s/p' } })
    expect(n).toEqual({ title: 'T', options: { body: 'B', icon: 'i', image: 'img', requireInteraction: true, data: { url: 'https://s/p', job: 0, actions: {} } } })
    expect(notificationFrom({ title: 'T' }).options.data.url).toBe('/')
  })

  test('focuses an open tab or opens a new one', async () => {
    const focus = jest.fn()
    const clients = { matchAll: async () => [{ url: 'https://s/p', focus }], openWindow: jest.fn() }
    await openOrFocus(clients, 'https://s/p')
    expect(focus).toHaveBeenCalled()
    await openOrFocus(clients, 'https://s/other')
    expect(clients.openWindow).toHaveBeenCalledWith('https://s/other')
  })

  test('pushsubscriptionchange re-subscribes and reports old_endpoint', async () => {
    const newSub = { toJSON: () => ({ endpoint: 'new', keys: { p256dh: 'P', auth: 'A' } }) }
    const sw = {
      BWPN_API: 'https://s/wp-json/bwpn/v1/',
      PushManager: { supportedContentEncodings: ['aes128gcm'] },
      registration: { pushManager: { subscribe: jest.fn(async () => newSub) } }
    }
    const fetchFn = jest.fn(async () => ({ ok: true }))
    await handleSubscriptionChange(sw, { oldSubscription: { endpoint: 'old', options: { applicationServerKey: new ArrayBuffer(65) } } }, fetchFn)
    expect(sw.registration.pushManager.subscribe).toHaveBeenCalled()
    const [url, init] = fetchFn.mock.calls[0]
    expect(url).toBe('https://s/wp-json/bwpn/v1/subscriptions')
    expect(JSON.parse(init.body)).toEqual({ endpoint: 'new', keys: { p256dh: 'P', auth: 'A' }, content_encoding: 'aes128gcm', old_endpoint: 'old' })
    expect(await handleSubscriptionChange(sw, {}, fetchFn)).toBeNull()
  })

  test('install wires push and click handlers', async () => {
    const handlers = {}
    const sw = {
      addEventListener: (n, fn) => { handlers[n] = fn },
      skipWaiting: jest.fn(),
      clients: { claim: jest.fn(), matchAll: async () => [], openWindow: jest.fn() },
      registration: { showNotification: jest.fn() },
      fetch: jest.fn()
    }
    install(sw)
    let waited
    handlers.push({ data: { json: () => ({ title: 'T', body: 'B' }) }, waitUntil: (p) => { waited = p } })
    await waited
    expect(sw.registration.showNotification).toHaveBeenCalledWith('T', expect.objectContaining({ body: 'B' }))
    const close = jest.fn()
    handlers.notificationclick({ notification: { close, data: { url: 'https://s/x' } }, waitUntil: (p) => { waited = p } })
    await waited
    expect(close).toHaveBeenCalled()
    expect(sw.clients.openWindow).toHaveBeenCalledWith('https://s/x')
    handlers.install()
    expect(sw.skipWaiting).toHaveBeenCalled()
  })
})

describe('app start', () => {
  test('reports misconfiguration', async () => {
    expect(await start(window, {})).toBe('misconfigured')
  })

  test('shows the iOS hint once on iPhone Safari', async () => {
    const win = {
      document,
      console,
      navigator: { userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)' },
      matchMedia: () => ({ matches: false }),
      localStorage: window.localStorage
    }
    const options = { vapidPublicKey: 'k', serverUrl: 'u', iosHint: 'Add to Home Screen' }
    expect(await start(win, options)).toBe('ios-hint')
    document.querySelector('.bwpn-ios-hint-close').click()
    expect(await start(win, options)).toBe('unsupported')
  })
})
