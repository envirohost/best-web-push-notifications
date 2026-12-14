/**
 * Best Web Push Notifications - browser entry point.
 * Configuration comes from window.BWPNOptions (printed by the plugin).
 */
import {
  createController, isSupported, needsIosHint, permission, shouldPrompt, waitForTriggers
} from './core'
import { createBell, createDialog, createIosHint } from './ui'

export async function start (win, options) {
  const debug = options.loggerLevel === 'debug'
  const log = (...args) => { if (debug) win.console.log('[BWPN]', ...args) }
  const doc = win.document

  if (!options.vapidPublicKey || !options.serverUrl) return 'misconfigured'

  if (!isSupported(win)) {
    if (options.iosHint && needsIosHint(win)) {
      try {
        if (win.localStorage.getItem('bwpn_ioshint') !== '1') {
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

  let dialog = null
  const ensureDialog = () => {
    if (!dialog) {
      dialog = createDialog(doc, options, {
        onAccept: async () => {
          try { await ctl.requestAndSubscribe() } catch (e) { log('Subscribe failed', e) }
          if (bell) bell.refresh()
        },
        onDismiss: () => ctl.store.dismiss()
      })
    }
    return dialog
  }

  let bell = null
  bell = createBell(doc, options, {
    isSubscribed: () => permission(win) === 'granted' && !ctl.store.optedOut() && !!ctl.store.syncedEndpoint(),
    isDenied: () => permission(win) === 'denied',
    onOpenWhenNotGranted: () => {
      if (permission(win) === 'default') { ensureDialog().show(); return true }
      return false
    },
    onToggle: (on) => on ? ctl.subscribe() : ctl.unsubscribe()
  })

  if (shouldPrompt({
    perm: permission(win),
    visits,
    promptVisits: options.promptVisits,
    dismissedAt: ctl.store.dismissedAt(),
    optedOut: ctl.store.optedOut()
  })) {
    await waitForTriggers(win, { delay: options.promptDelay, scroll: options.promptScroll })
    if (permission(win) === 'default') ensureDialog().show()
    return 'prompted'
  }
  syncing.then(() => bell.refresh())
  return 'ready'
}

if (typeof window !== 'undefined' && window.BWPNOptions) {
  const run = () => start(window, window.BWPNOptions).catch((e) => window.console.error('[BWPN]', e))
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', run)
  else run()
}
