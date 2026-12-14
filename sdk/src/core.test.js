import {
  bufferToBase64Url, contentEncoding, createApi, createController, createStore, findLegacySubscription,
  isIos, isSupported, needsIosHint, sameKey, shouldPrompt, subscriptionBody, urlBase64ToUint8Array,
  waitActive, waitForTriggers, DISMISS_DAYS
} from './core'

const VAPID = 'BPYUx5z_EWQjmBEwldvsRovqkJ7puEJz9AAXrF3LjYRV3URxW3xLr3FX7fdlx-JwPESDkFHY0tI6VUwR2z_1_lE'

function memoryStorage () {
  const data = {}
  return {
    getItem: (k) => (k in data ? data[k] : null),
    setItem: (k, v) => { data[k] = String(v) },
    removeItem: (k) => { delete data[k] },
    data
  }
}

function fakeSub (endpoint, key = VAPID) {
  return {
    endpoint,
    options: { applicationServerKey: urlBase64ToUint8Array(key).buffer },
    toJSON: () => ({ endpoint, keys: { p256dh: 'P', auth: 'A' } }),
    unsubscribe: jest.fn(async () => true)
  }
}

describe('store', () => {
  test('counts visits and remembers state', () => {
    const s = createStore(memoryStorage())
    expect(s.visits()).toBe(0)
    expect(s.addVisit()).toBe(1)
    expect(s.addVisit()).toBe(2)
    s.setOptedOut(true)
    expect(s.optedOut()).toBe(true)
    s.setOptedOut(false)
    expect(s.optedOut()).toBe(false)
    s.setSynced('https://e', 5)
    expect(s.syncedEndpoint()).toBe('https://e')
    expect(s.syncedAt()).toBe(5)
    s.clearSynced()
    expect(s.syncedEndpoint()).toBe('')
  })

  test('survives a storage that throws', () => {
    const bad = { getItem () { throw new Error('x') }, setItem () { throw new Error('x') }, removeItem () { throw new Error('x') } }
    const s = createStore(bad)
    expect(s.addVisit()).toBe(1)
    expect(s.optedOut()).toBe(false)
    expect(() => s.dismiss()).not.toThrow()
  })
})

describe('environment', () => {
  test('isSupported', () => {
    expect(isSupported({ navigator: { serviceWorker: {} }, PushManager: {}, Notification: {} })).toBe(true)
    expect(isSupported({ navigator: {}, Notification: {} })).toBe(false)
  })

  test('detects iPhone and iPadOS', () => {
    expect(isIos({ userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)' })).toBe(true)
    expect(isIos({ userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', maxTouchPoints: 5 })).toBe(true)
    expect(isIos({ userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', maxTouchPoints: 0 })).toBe(false)
  })

  test('iOS hint only outside the home screen app', () => {
    const ua = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)'
    const mm = (matches) => () => ({ matches })
    expect(needsIosHint({ navigator: { userAgent: ua }, matchMedia: mm(false) })).toBe(true)
    expect(needsIosHint({ navigator: { userAgent: ua, standalone: true }, matchMedia: mm(false) })).toBe(false)
    expect(needsIosHint({ navigator: { userAgent: ua }, matchMedia: mm(true) })).toBe(false)
  })
})

describe('shouldPrompt', () => {
  const base = { perm: 'default', visits: 1, promptVisits: 1, dismissedAt: 0, optedOut: false, now: 1e12 }
  test('defaults to prompting on the first visit', () => expect(shouldPrompt(base)).toBe(true))
  test('waits for the visit count', () => expect(shouldPrompt({ ...base, promptVisits: 3, visits: 2 })).toBe(false))
  test('never after a decision', () => {
    expect(shouldPrompt({ ...base, perm: 'granted' })).toBe(false)
    expect(shouldPrompt({ ...base, perm: 'denied' })).toBe(false)
    expect(shouldPrompt({ ...base, optedOut: true })).toBe(false)
  })
  test('respects a recent dismissal, then asks again', () => {
    expect(shouldPrompt({ ...base, dismissedAt: base.now - 86400000 })).toBe(false)
    expect(shouldPrompt({ ...base, dismissedAt: base.now - (DISMISS_DAYS + 1) * 86400000 })).toBe(true)
  })
})

describe('waitForTriggers', () => {
  test('waits for the delay', async () => {
    jest.useFakeTimers()
    let done = false
    const p = waitForTriggers(window, { delay: 5, scroll: 0 }).then(() => { done = true })
    jest.advanceTimersByTime(4000)
    await Promise.resolve()
    expect(done).toBe(false)
    jest.advanceTimersByTime(1000)
    await p
    expect(done).toBe(true)
    jest.useRealTimers()
  })

  test('waits for the scroll depth', async () => {
    const listeners = {}
    const win = {
      setTimeout: (fn) => fn(),
      innerHeight: 500,
      scrollY: 0,
      document: { documentElement: { scrollHeight: 1500 } },
      addEventListener: (n, fn) => { listeners[n] = fn },
      removeEventListener: jest.fn()
    }
    let done = false
    const p = waitForTriggers(win, { delay: 0, scroll: 50 }).then(() => { done = true })
    await Promise.resolve()
    expect(done).toBe(false)
    win.scrollY = 600
    listeners.scroll()
    await p
    expect(done).toBe(true)
  })
})

describe('encoding helpers', () => {
  test('base64url round trip', () => {
    expect(bufferToBase64Url(urlBase64ToUint8Array(VAPID).buffer)).toBe(VAPID)
    expect(bufferToBase64Url(null)).toBe('')
  })
  test('prefers aes128gcm', () => {
    expect(contentEncoding({ supportedContentEncodings: ['aesgcm', 'aes128gcm'] })).toBe('aes128gcm')
    expect(contentEncoding({ supportedContentEncodings: ['aesgcm'] })).toBe('aesgcm')
    expect(contentEncoding(undefined)).toBe('aes128gcm')
  })
  test('sameKey', () => {
    expect(sameKey(fakeSub('e'), VAPID)).toBe(true)
    expect(sameKey(fakeSub('e', 'AAAA'), VAPID)).toBe(false)
    expect(sameKey({ options: {} }, VAPID)).toBe(true)
  })
  test('subscriptionBody adds old_endpoint only when it changed', () => {
    expect(subscriptionBody(fakeSub('new'), 'aes128gcm', 'old')).toEqual({ endpoint: 'new', keys: { p256dh: 'P', auth: 'A' }, content_encoding: 'aes128gcm', old_endpoint: 'old' })
    expect(subscriptionBody(fakeSub('new'), 'aes128gcm', 'new').old_endpoint).toBeUndefined()
  })
})

describe('api', () => {
  test('posts JSON to the REST routes without a nonce', async () => {
    const fetchFn = jest.fn(async () => ({ ok: true, json: async () => ({ uuid: 'u' }) }))
    const api = createApi(fetchFn, 'https://site/wp-json/bwpn/v1/')
    await expect(api.subscribe({ a: 1 })).resolves.toEqual({ uuid: 'u' })
    const [url, init] = fetchFn.mock.calls[0]
    expect(url).toBe('https://site/wp-json/bwpn/v1/subscriptions')
    expect(init.method).toBe('POST')
    expect(init.headers).toEqual({ 'Content-Type': 'application/json' })
    await api.unsubscribe('e')
    expect(fetchFn.mock.calls[1][0]).toMatch(/\/subscriptions\/unsubscribe$/)
  })

  test('works with plain permalinks (?rest_route=)', async () => {
    const fetchFn = jest.fn(async () => ({ ok: true, json: async () => ({}) }))
    await createApi(fetchFn, 'https://site/index.php?rest_route=/bwpn/v1').status('e')
    expect(fetchFn.mock.calls[0][0]).toBe('https://site/index.php?rest_route=/bwpn/v1/subscriptions/status')
  })

  test('throws with the server message', async () => {
    const fetchFn = async () => ({ ok: false, status: 429, json: async () => ({ message: 'Too many' }) })
    await expect(createApi(fetchFn, 'x').subscribe({})).rejects.toMatchObject({ message: 'Too many', status: 429 })
  })
})

describe('service worker helpers', () => {
  test('waitActive resolves when activated', async () => {
    const handlers = []
    const worker = { state: 'installing', addEventListener: (n, fn) => handlers.push(fn) }
    const p = waitActive({ installing: worker })
    worker.state = 'activated'
    handlers.forEach((fn) => fn())
    await expect(p).resolves.toBeTruthy()
    await expect(waitActive({ active: {} })).resolves.toBeTruthy()
    await expect(waitActive({})).rejects.toThrow()
  })

  test('waitActive rejects on redundant', async () => {
    const handlers = []
    const worker = { state: 'installing', addEventListener: (n, fn) => handlers.push(fn) }
    const p = waitActive({ installing: worker })
    worker.state = 'redundant'
    handlers.forEach((fn) => fn())
    await expect(p).rejects.toThrow(/redundant/)
  })

  test('finds a legacy Perfecty subscription in another scope', async () => {
    const sub = fakeSub('legacy')
    const container = {
      getRegistrations: async () => [
        { scope: 'https://s/bwpn/push/', active: { scriptURL: 'https://s/?bwpn_sw=1' }, pushManager: { getSubscription: async () => fakeSub('ours') } },
        { scope: 'https://s/perfecty/push/', active: { scriptURL: 'https://s/wp-content/plugins/perfecty-push-notifications/public/js/perfecty-push-sw.min.js' }, pushManager: { getSubscription: async () => sub } }
      ]
    }
    const found = await findLegacySubscription(container, 'https://s/bwpn/push/')
    expect(found.subscription).toBe(sub)
    expect(await findLegacySubscription(container, 'https://s/perfecty/push/')).toBeNull()
    expect(await findLegacySubscription({}, 'x')).toBeNull()
  })
})

describe('controller', () => {
  function setup ({ perm = 'default', existing = null, legacy = null } = {}) {
    const subscribeFn = jest.fn(async () => fakeSub('fresh'))
    const reg = { active: {}, scope: 'https://s/bwpn/push/', pushManager: { getSubscription: jest.fn(async () => existing), subscribe: subscribeFn } }
    const registrations = [reg]
    if (legacy) registrations.push({ scope: 'https://s/perfecty/push/', active: { scriptURL: 'https://s/perfecty-push-sw.min.js' }, pushManager: { getSubscription: async () => legacy } })
    const win = {
      location: { href: 'https://s/page' },
      navigator: {
        serviceWorker: {
          register: jest.fn(async () => reg),
          getRegistration: jest.fn(async () => reg),
          getRegistrations: async () => registrations
        }
      },
      Notification: { permission: perm, requestPermission: jest.fn(async () => 'granted') },
      PushManager: { supportedContentEncodings: ['aes128gcm'] },
      localStorage: memoryStorage(),
      fetch: jest.fn()
    }
    const api = { subscribe: jest.fn(async () => ({ uuid: 'u' })), unsubscribe: jest.fn(async () => ({})) }
    const ctl = createController(win, {
      serverUrl: 'https://s/wp-json/bwpn/v1',
      vapidPublicKey: VAPID,
      serviceWorkerUrl: 'https://s/?bwpn_sw=1',
      serviceWorkerScope: '/bwpn/push/',
      adoptLegacy: true
    }, { api })
    return { win, ctl, api, reg, subscribeFn }
  }

  test('subscribes with the VAPID key and posts aes128gcm', async () => {
    const { ctl, api, subscribeFn, win } = setup()
    await ctl.subscribe()
    expect(win.navigator.serviceWorker.register).toHaveBeenCalledWith('https://s/?bwpn_sw=1', { scope: '/bwpn/push/' })
    expect(subscribeFn.mock.calls[0][0].userVisibleOnly).toBe(true)
    expect(api.subscribe.mock.calls[0][0]).toMatchObject({ endpoint: 'fresh', content_encoding: 'aes128gcm' })
    expect(ctl.store.syncedEndpoint()).toBe('fresh')
  })

  test('replaces a subscription made with old keys', async () => {
    const old = fakeSub('old', 'AAAA')
    const { ctl, subscribeFn } = setup({ existing: old })
    await ctl.subscribe()
    expect(old.unsubscribe).toHaveBeenCalled()
    expect(subscribeFn).toHaveBeenCalled()
  })

  test('adopts a legacy Perfecty subscription instead of creating a second one', async () => {
    const legacy = fakeSub('legacy')
    const { ctl, api, subscribeFn, win } = setup({ legacy })
    await ctl.subscribe()
    expect(subscribeFn).not.toHaveBeenCalled()
    expect(win.navigator.serviceWorker.register).not.toHaveBeenCalled()
    expect(api.subscribe.mock.calls[0][0].endpoint).toBe('legacy')
  })

  test('sync does nothing without permission or when fresh', async () => {
    const a = setup({ perm: 'default' })
    expect(await a.ctl.sync()).toBe(false)
    const b = setup({ perm: 'granted', existing: fakeSub('e') })
    b.ctl.store.setSynced('e', 1000)
    expect(await b.ctl.sync(1000 + 3600000)).toBe(false)
    expect(b.api.subscribe).not.toHaveBeenCalled()
  })

  test('sync re-registers when stale or the endpoint changed', async () => {
    const { ctl, api } = setup({ perm: 'granted', existing: fakeSub('e2') })
    ctl.store.setSynced('e1', 1000)
    await ctl.sync(2000)
    expect(api.subscribe.mock.calls[0][0]).toMatchObject({ endpoint: 'e2', old_endpoint: 'e1' })
  })

  test('sync respects opt-out', async () => {
    const { ctl, api } = setup({ perm: 'granted', existing: fakeSub('e') })
    ctl.store.setOptedOut(true)
    expect(await ctl.sync()).toBe(false)
    expect(api.subscribe).not.toHaveBeenCalled()
  })

  test('unsubscribe tells the server and the browser', async () => {
    const sub = fakeSub('e')
    const { ctl, api } = setup({ perm: 'granted', existing: sub })
    await ctl.unsubscribe()
    expect(api.unsubscribe).toHaveBeenCalledWith('e')
    expect(sub.unsubscribe).toHaveBeenCalled()
    expect(ctl.store.optedOut()).toBe(true)
  })

  test('requestAndSubscribe stops when permission is refused', async () => {
    const { ctl, win, api } = setup()
    win.Notification.requestPermission = async () => 'denied'
    expect(await ctl.requestAndSubscribe()).toBe(false)
    expect(api.subscribe).not.toHaveBeenCalled()
    win.Notification.requestPermission = async () => 'granted'
    expect(await ctl.requestAndSubscribe()).toBe(true)
  })
})
