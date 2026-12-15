import { bindSubscribeButtons, createBell, createDialog } from './ui'
import { notificationFrom, reportClick, install } from './service-worker'
import { start, promptRequested } from './app'
import { subscriptionBody } from './core'

beforeEach(() => { document.body.innerHTML = '' })

const BASE = {
  dialogTitle: 'Get updates?', dialogSubmit: 'Yes', dialogCancel: 'No',
  settingsTitle: 'Notifications', settingsOptIn: 'Receive', settingsUpdateError: 'Error',
  settingsDenied: 'Blocked in browser settings'
}

test('vertical prompt layout adds the class', () => {
  const d = createDialog(document, { ...BASE, buttonsLayout: 'vertical' }, { onAccept () {}, onDismiss () {} })
  expect(d.element.classList.contains('bwpn-buttons-vertical')).toBe(true)
})

test('bell explains when notifications are blocked', () => {
  createBell(document, BASE, { isSubscribed: () => false, isDenied: () => true, onOpenWhenNotGranted: () => false, onToggle: async () => {} })
  const denied = document.getElementById('bwpn-settings-denied')
  expect(denied.textContent).toBe('Blocked in browser settings')
  expect(denied.style.display).toBe('block')
  expect(document.getElementById('bwpn-settings-subscribed').disabled).toBe(true)
})

describe('[bwpn_subscribe] buttons', () => {
  const html = '<span class="bwpn-subscribe"><button class="bwpn-subscribe-button" data-label="Get" data-unsubscribe-label="Stop" data-subscribed-text="On"></button><span class="bwpn-subscribe-status"></span></span>'

  test('subscribe then unsubscribe', async () => {
    document.body.innerHTML = html
    let on = false
    const b = bindSubscribeButtons(document, {
      isSubscribed: () => on, isDenied: () => false,
      onSubscribe: async () => { on = true }, onUnsubscribe: async () => { on = false }
    })
    const button = document.querySelector('.bwpn-subscribe-button')
    expect(b.count).toBe(1)
    expect(button.textContent).toBe('Get')
    button.click()
    await new Promise((resolve) => setTimeout(resolve, 0))
    expect(button.textContent).toBe('Stop')
    expect(document.querySelector('.bwpn-subscribe-status').textContent).toBe('On')
    button.click()
    await new Promise((resolve) => setTimeout(resolve, 0))
    expect(button.textContent).toBe('Get')
  })

  test('disabled with a message when blocked', () => {
    document.body.innerHTML = html
    bindSubscribeButtons(document, { isSubscribed: () => false, isDenied: () => true, deniedText: 'Blocked', onSubscribe: async () => {}, onUnsubscribe: async () => {} })
    expect(document.querySelector('.bwpn-subscribe-button').disabled).toBe(true)
    expect(document.querySelector('.bwpn-subscribe-status').textContent).toBe('Blocked')
  })
})

describe('service worker extras', () => {
  test('badge and action buttons', () => {
    const n = notificationFrom({ title: 'T', badge: 'b.png', actions: [{ action: 'a0', title: 'Read', url: 'https://s/r' }, { action: 'a1', title: 'Shop', url: 'https://s/s' }, { action: 'a2', title: 'X', url: 'x' }], extra: { url_to_open: 'https://s/', job: 7 } })
    expect(n.options.badge).toBe('b.png')
    expect(n.options.actions).toEqual([{ action: 'a0', title: 'Read' }, { action: 'a1', title: 'Shop' }])
    expect(n.options.data).toEqual({ url: 'https://s/', job: 7, actions: { a0: 'https://s/r', a1: 'https://s/s' } })
  })

  test('click on an action opens its URL and reports the click', async () => {
    const handlers = {}
    const fetchFn = jest.fn(async () => ({ ok: true }))
    const sw = {
      BWPN_API: 'https://s/wp-json/bwpn/v1',
      addEventListener: (n, fn) => { handlers[n] = fn },
      clients: { claim: jest.fn(), matchAll: async () => [], openWindow: jest.fn() },
      registration: { showNotification: jest.fn() },
      fetch: fetchFn
    }
    install(sw)
    let waited
    handlers.notificationclick({ action: 'a1', notification: { close () {}, data: { url: 'https://s/', job: 9, actions: { a1: 'https://s/shop' } } }, waitUntil: (p) => { waited = p } })
    await waited
    expect(sw.clients.openWindow).toHaveBeenCalledWith('https://s/shop')
    expect(fetchFn).toHaveBeenCalledWith('https://s/wp-json/bwpn/v1/clicks', expect.objectContaining({ body: JSON.stringify({ job: 9 }) }))
  })

  test('reportClick is a no-op without a job and never throws', async () => {
    expect(await reportClick({ BWPN_API: 'x' }, 0, jest.fn())).toBe(false)
    expect(await reportClick({ BWPN_API: 'x' }, 3, async () => { throw new Error('offline') })).toBe(false)
  })
})

test('subscription body carries the page language', () => {
  const sub = { toJSON: () => ({ endpoint: 'e', keys: { p256dh: 'P', auth: 'A' } }) }
  expect(subscriptionBody(sub, 'aes128gcm', '', 'fr-CA').lang).toBe('fr-CA')
  expect(subscriptionBody(sub, 'aes128gcm', '', '').lang).toBeUndefined()
})

describe('app options', () => {
  function fakeWin (href, perm = 'default') {
    const listeners = {}
    return {
      document,
      console,
      location: { href },
      navigator: { serviceWorker: { register: jest.fn(), getRegistration: async () => null, getRegistrations: async () => [] } },
      PushManager: {},
      Notification: { permission: perm, requestPermission: jest.fn(async () => 'denied') },
      localStorage: window.localStorage,
      fetch: jest.fn(),
      setTimeout: (fn) => fn(),
      innerHeight: 800,
      scrollY: 0,
      addEventListener: (n, fn) => { listeners[n] = fn },
      removeEventListener () {},
      dispatchEvent: jest.fn(),
      CustomEvent: window.CustomEvent
    }
  }
  const OPTS = { ...BASE, vapidPublicKey: 'BPYUx5z_EWQjmBEwldvsRovqkJ7puEJz9AAXrF3LjYRV3URxW3xLr3FX7fdlx-JwPESDkFHY0tI6VUwR2z_1_lE', serverUrl: 'https://s/wp-json/bwpn/v1', serviceWorkerUrl: '/?bwpn_sw=1', serviceWorkerScope: '/bwpn/push/', promptVisits: 99 }

  beforeEach(() => window.localStorage.clear())

  test('?bwpn_prompt=1 opens the prompt immediately and exposes the API', async () => {
    const win = fakeWin('https://s/page?bwpn_prompt=1')
    expect(promptRequested(win)).toBe(true)
    expect(await start(win, OPTS)).toBe('prompted')
    expect(document.getElementById('bwpn-dialog-container').style.display).toBe('block')
    expect(typeof win.BWPN.prompt).toBe('function')
    expect(win.dispatchEvent).toHaveBeenCalled()
  })

  test('bell can be turned off', async () => {
    await start(fakeWin('https://s/'), { ...OPTS, bellEnabled: false })
    expect(document.querySelector('.bwpn-settings-container')).toBeNull()
  })

  test('native prompt skips the custom dialog', async () => {
    const win = fakeWin('https://s/?bwpn_prompt=1')
    await start(win, { ...OPTS, promptNative: true })
    expect(document.getElementById('bwpn-dialog-container')).toBeNull()
    expect(win.Notification.requestPermission).toHaveBeenCalled()
  })
})
