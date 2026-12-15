/**
 * Best Web Push Notifications - prompt, bell and iOS hint.
 *
 * Every element is created with the DOM API and every setting is applied
 * with textContent, so settings can never inject markup.
 */

const BELL_PATH = 'M224 512c35.32 0 63.97-28.65 63.97-64H160.03c0 35.35 28.65 64 63.97 64zm215.39-149.71c-19.32-20.76-55.47-51.99-55.47-154.29 0-77.7-54.48-139.9-127.94-155.16V32c0-17.67-14.32-32-31.98-32s-31.98 14.33-31.98 32v20.84C118.56 68.1 64.08 130.3 64.08 208c0 102.3-36.15 133.53-55.47 154.29-6 6.45-8.66 14.16-8.61 21.71.11 16.4 12.98 32 32.1 32h383.8c19.12 0 32-15.6 32.1-32 .05-7.55-2.61-15.27-8.61-21.71z'

function el (doc, tag, attrs = {}, text) {
  const node = doc.createElement(tag)
  for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v)
  if (text !== undefined) node.textContent = text
  return node
}

export function createDialog (doc, options, { onAccept, onDismiss }) {
  const layout = options.buttonsLayout === 'vertical' ? ' bwpn-buttons-vertical' : ''
  const container = el(doc, 'div', { class: 'bwpn-dialog-container' + layout, id: 'bwpn-dialog-container', role: 'dialog', 'aria-live': 'polite', 'aria-labelledby': 'bwpn-dialog-title' })
  const box = el(doc, 'div', { class: 'bwpn-dialog-box' })
  if (options.promptIconUrl) {
    const icon = el(doc, 'img', { class: 'bwpn-dialog-icon', alt: '' })
    icon.src = options.promptIconUrl
    box.appendChild(icon)
  }
  const form = el(doc, 'div', { class: 'bwpn-dialog-form' })
  form.appendChild(el(doc, 'div', { class: 'bwpn-dialog-title', id: 'bwpn-dialog-title' }, options.dialogTitle))
  const buttons = el(doc, 'div', { class: 'bwpn-dialog-buttons' })
  const cancel = el(doc, 'button', { type: 'button', id: 'bwpn-dialog-cancel', class: 'button secondary' }, options.dialogCancel)
  const accept = el(doc, 'button', { type: 'button', id: 'bwpn-dialog-subscribe', class: 'button primary' }, options.dialogSubmit)
  buttons.append(cancel, accept)
  form.appendChild(buttons)
  box.appendChild(form)
  container.appendChild(box)
  container.style.display = 'none'
  doc.body.appendChild(container)

  const hide = () => { container.style.display = 'none' }
  accept.addEventListener('click', () => { hide(); onAccept() })
  cancel.addEventListener('click', () => { hide(); onDismiss() })
  return {
    element: container,
    show: () => { container.style.display = 'block'; accept.focus() },
    hide
  }
}

export function createBell (doc, options, { onToggle, onOpenWhenNotGranted, isSubscribed, isDenied }) {
  const container = el(doc, 'div', { class: 'bwpn-settings-container' })
  const form = el(doc, 'div', { id: 'bwpn-settings-form' })
  form.style.display = 'none'
  form.appendChild(el(doc, 'div', {}, options.settingsTitle))
  const checkbox = el(doc, 'input', { type: 'checkbox', id: 'bwpn-settings-subscribed' })
  const label = el(doc, 'label', { for: 'bwpn-settings-subscribed' }, options.settingsOptIn)
  const message = el(doc, 'div', { id: 'bwpn-settings-notification', role: 'status' })
  const denied = el(doc, 'div', { id: 'bwpn-settings-denied' }, options.settingsDenied || '')
  form.append(checkbox, label, message, denied)

  const button = el(doc, 'button', { type: 'button', id: 'bwpn-settings-open', title: options.settingsTitle, 'aria-label': options.settingsTitle, 'aria-expanded': 'false' })
  const svg = doc.createElementNS('http://www.w3.org/2000/svg', 'svg')
  svg.setAttribute('viewBox', '0 0 448 512')
  svg.setAttribute('aria-hidden', 'true')
  svg.setAttribute('focusable', 'false')
  const path = doc.createElementNS('http://www.w3.org/2000/svg', 'path')
  path.setAttribute('fill', 'currentColor')
  path.setAttribute('d', BELL_PATH)
  svg.appendChild(path)
  button.appendChild(svg)
  container.append(form, button)
  doc.body.appendChild(container)

  const refresh = () => {
    checkbox.checked = isSubscribed()
    checkbox.disabled = isDenied()
    denied.style.display = isDenied() && options.settingsDenied ? 'block' : 'none'
    container.style.display = (options.hideBellAfterSubscribe && isSubscribed()) ? 'none' : 'block'
  }
  const setOpen = (open) => {
    form.style.display = open ? 'block' : 'none'
    button.setAttribute('aria-expanded', open ? 'true' : 'false')
  }
  const outside = (e) => { if (!container.contains(e.target)) setOpen(false) }

  button.addEventListener('click', (e) => {
    e.stopPropagation()
    if (onOpenWhenNotGranted()) return
    refresh()
    setOpen(form.style.display === 'none')
  })
  doc.addEventListener('click', outside)
  checkbox.addEventListener('change', async () => {
    message.textContent = ''
    checkbox.disabled = true
    try {
      await onToggle(checkbox.checked)
    } catch {
      message.textContent = options.settingsUpdateError
    }
    refresh()
  })
  refresh()
  return { element: container, refresh, setOpen }
}

export function createIosHint (doc, text, onDismiss) {
  const bar = el(doc, 'div', { class: 'bwpn-ios-hint', role: 'note' })
  bar.appendChild(el(doc, 'span', {}, text))
  const close = el(doc, 'button', { type: 'button', class: 'bwpn-ios-hint-close', 'aria-label': 'Close' }, '×')
  close.addEventListener('click', () => { bar.remove(); onDismiss() })
  bar.appendChild(close)
  doc.body.appendChild(bar)
  return bar
}

/**
 * Binds every [bwpn_subscribe] button on the page.
 * Each button toggles the subscription and shows the state next to it.
 */
export function bindSubscribeButtons (doc, { isSubscribed, isDenied, deniedText, onSubscribe, onUnsubscribe }) {
  const buttons = Array.from(doc.querySelectorAll('.bwpn-subscribe-button'))
  const refresh = () => {
    for (const button of buttons) {
      const status = button.parentNode.querySelector('.bwpn-subscribe-status')
      const on = isSubscribed()
      button.textContent = on ? button.dataset.unsubscribeLabel : button.dataset.label
      button.disabled = isDenied()
      if (status) status.textContent = isDenied() ? (deniedText || '') : (on ? button.dataset.subscribedText : '')
    }
  }
  for (const button of buttons) {
    button.addEventListener('click', async () => {
      button.disabled = true
      try {
        if (isSubscribed()) await onUnsubscribe()
        else await onSubscribe()
      } catch {
        /* state is shown by refresh() */
      }
      refresh()
    })
  }
  refresh()
  return { refresh, count: buttons.length }
}
