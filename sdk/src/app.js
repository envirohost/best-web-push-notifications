/**
 * Best Web Push Notifications - browser entry point.
 * Configuration comes from window.BWPNOptions (printed by the plugin).
 *
 * Public API (after the "bwpn:ready" event on window):
 *   window.BWPN.prompt()        show the opt-in prompt now (or the browser's own prompt)
 *   window.BWPN.subscribe()     ask for permission and subscribe
 *   window.BWPN.unsubscribe()   unsubscribe this browser
 *   window.BWPN.isSubscribed()  boolean
 * A link with ?bwpn_prompt=1 opens the prompt straight away.
 */
import {
  createController, isSupported, needsIosHint, permission, shouldPrompt, waitForTriggers
} from './core'
import { bindSubscribeButtons, createBell, createDialog, createIosHint } from './ui'

export function promptRequested (win) {
  try {
    return new URL(win.location.href).searchParams.get('bwpn_prompt') === '1'
  } catch {
    return false
  }
}

export async function start (win, options) {
  const debug = options.loggerLevel === 'debug'
  const log = (...args) => { if (debug) win.console.log('[BWPN]', ...args) }
  const doc = win.document

  if (!options.vapidPublicKey || !options.serverUrl) return 'misconfigured'

  if (!isSupported(win)) {
    if (options.iosHint && needsIosHint(win)) {
      try {
        if (win.localStorage.getItem('bwpn_ioshint') !== '1' || promptRequested(win)) {
          createIosHint(doc, options.iosHint, () => { try { win.localStorage.setItem('bwpn_ioshint', '1') } catch { /* storage blocked */ } })
          return 'ios-hint'
        }
      } catch { /* storage blocked */ }
    }
    log('Push is not supported in this browser')
    return 'unsupported'
  }

  const ctl = createController(win, options, { log })
  const visits = ctl.store.addVisit()

  // Background: a slow or unreachable push service must never block the UI.
  const syncing = ctl.sync().catch((e) => log('Sync failed', e))

  let bell = null
  let buttons = null
  const refresh = () => {
    if (bell) bell.refresh()
    if (buttons) buttons.refresh()
  }

  const subscribe = async () => {
    try {
      return await ctl.requestAndSubscribe()
    } finally {
      refresh()
    }
  }

  let dialog = null
  const prompt = () => {
    if (permission(win) !== 'default') return false
    if (options.promptNative) {
      subscribe().catch((e) => log('Subscribe failed', e))
      return true
    }
    if (!dialog) {
      dialog = createDialog(doc, options, {
        onAccept: () => subscribe().catch((e) => log('Subscribe failed', e)),
        onDismiss: () => ctl.store.dismiss()
      })
    }
    dialog.show()
    return true
  }

  if (options.bellEnabled !== false) {
    bell = createBell(doc, options, {
      isSubscribed: ctl.isSubscribed,
      isDenied: () => permission(win) === 'denied',
      onOpenWhenNotGranted: () => (permission(win) === 'default' ? prompt() : false),
      onToggle: async (on) => {
        try {
          if (on) await ctl.subscribe()
          else await ctl.unsubscribe()
        } finally {
          refresh()
        }
      }
    })
  }

  buttons = bindSubscribeButtons(doc, {
    isSubscribed: ctl.isSubscribed,
    isDenied: () => permission(win) === 'denied',
    deniedText: options.settingsDenied,
    onSubscribe: () => (permission(win) === 'granted' ? ctl.subscribe() : subscribe()),
    onUnsubscribe: async () => { await ctl.unsubscribe(); refresh() }
  })

  win.BWPN = {
    prompt,
    subscribe,
    unsubscribe: async () => { await ctl.unsubscribe(); refresh() },
    isSubscribed: ctl.isSubscribed
  }
  win.dispatchEvent(new win.CustomEvent('bwpn:ready', { detail: win.BWPN }))
  syncing.then(refresh)

  if (promptRequested(win) && permission(win) === 'default') {
    prompt()
    return 'prompted'
  }

  if (shouldPrompt({
    perm: permission(win),
    visits,
    promptVisits: options.promptVisits,
    dismissedAt: ctl.store.dismissedAt(),
    optedOut: ctl.store.optedOut()
  })) {
    await waitForTriggers(win, { delay: options.promptDelay, scroll: options.promptScroll })
    prompt()
    return 'prompted'
  }
  return 'ready'
}

if (typeof window !== 'undefined' && window.BWPNOptions) {
  const run = () => start(window, window.BWPNOptions).catch((e) => window.console.error('[BWPN]', e))
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', run)
  else run()
}
