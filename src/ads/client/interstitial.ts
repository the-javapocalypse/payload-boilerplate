import type { AdsClientConfig } from '../types'

export type InterstitialHandle = { close: () => void }

/**
 * Turns the wrapper (`.code-block`) around `content` into the full-screen overlay. `content` is the
 * element holding the creative, a GAM `.googleAds` slot or a custom ad's `.customAd`; the caller
 * decides when it is ready (GAM: iframe loaded). The function only adds the chrome:
 * prepends a header (logo, "You can skip this ad in N", then "Continue to Site »"), adds `.active`,
 * auto-closes after the countdown plus `autoCloseSeconds`, and restores scrolling on close.
 * Escape closes it at any time; the Continue button and a click on the backdrop close it once the
 * countdown has finished. `onClose` runs once when it closes (by any route, including `close()` from a
 * route change), so the caller can stop the creative. Returns null for a detached element.
 *
 * Focus: the dialog itself takes focus when shown (it is `tabindex=-1`), moves to the Continue button
 * when that appears, Tab and Shift+Tab stay inside the dialog while it is open, and focus returns to
 * the element that had it before when the overlay closes.
 */
export function buildInterstitial(
  content: HTMLElement,
  options: Pick<AdsClientConfig['interstitial'], 'autoCloseSeconds' | 'logoAlt' | 'logoUrl' | 'skipSeconds'>,
  win: Window = window,
  onClose?: () => void,
): InterstitialHandle | null {
  const doc = win.document
  if (!content.isConnected) return null
  const wrapper = (content.closest('.code-block') as HTMLElement | null) ?? content
  if (wrapper.dataset.interstitialBuilt === 'true') return null
  wrapper.dataset.interstitialBuilt = 'true'

  let skipLeft = Math.max(0, Math.round(options.skipSeconds))
  let closed = false
  let countdown: ReturnType<typeof setInterval> | undefined
  const previousOverflow = doc.body.style.overflow
  const active = doc.activeElement as HTMLElement | null
  const previousFocus = active && typeof active.focus === 'function' && active !== doc.body ? active : null
  const hadTabIndex = wrapper.getAttribute('tabindex')

  const header = doc.createElement('div')
  header.className = 'ads-interstitial-header'
  if (options.logoUrl) {
    const logo = doc.createElement('img')
    logo.className = 'ads-interstitial-logo'
    logo.src = options.logoUrl
    logo.alt = options.logoAlt
    header.appendChild(logo)
  }
  const action = doc.createElement('div')
  action.className = 'ads-interstitial-action'
  header.appendChild(action)

  const close = () => {
    if (closed) return
    closed = true
    if (countdown) clearInterval(countdown)
    clearTimeout(autoClose)
    wrapper.classList.remove('active')
    wrapper.removeAttribute('role')
    wrapper.removeAttribute('aria-modal')
    wrapper.removeAttribute('aria-label')
    wrapper.removeEventListener('click', onBackdrop)
    doc.removeEventListener('keydown', onKey)
    if (hadTabIndex === null) wrapper.removeAttribute('tabindex')
    else wrapper.setAttribute('tabindex', hadTabIndex)
    if (previousFocus?.isConnected) previousFocus.focus({ preventScroll: true })
    doc.body.style.overflow = previousOverflow
    doc.body.classList.remove('ads-interstitial-open')
    onClose?.()
  }
  const focusables = (): HTMLElement[] =>
    Array.from(
      wrapper.querySelectorAll<HTMLElement>(
        'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), iframe, [tabindex]:not([tabindex="-1"])',
      ),
    )
  const onKey = (event: KeyboardEvent) => {
    if (event.key === 'Escape') {
      close()
      return
    }
    if (event.key !== 'Tab') return
    const items = focusables()
    const active = doc.activeElement
    if (!items.length) {
      event.preventDefault()
      wrapper.focus({ preventScroll: true })
      return
    }
    const first = items[0]
    const last = items[items.length - 1]
    const inside = active ? wrapper.contains(active) : false
    if (event.shiftKey && (!inside || active === first || active === wrapper)) {
      event.preventDefault()
      last.focus({ preventScroll: true })
    } else if (!event.shiftKey && (!inside || active === last)) {
      event.preventDefault()
      first.focus({ preventScroll: true })
    }
  }
  const onBackdrop = (event: Event) => {
    if (event.target === wrapper && skipLeft === 0) close()
  }

  const renderAction = () => {
    action.textContent = ''
    if (skipLeft > 0) {
      const label = doc.createElement('span')
      label.className = 'ads-interstitial-skip'
      label.textContent = `You can skip this ad in ${skipLeft}`
      action.appendChild(label)
      return
    }
    const button = doc.createElement('button')
    button.className = 'ads-interstitial-continue'
    button.type = 'button'
    button.textContent = 'Continue to Site »'
    button.addEventListener('click', close)
    action.appendChild(button)
    // Keyboard users were on the dialog itself during the countdown; hand them the control.
    if (!closed && (doc.activeElement === wrapper || doc.activeElement === doc.body || !wrapper.contains(doc.activeElement))) {
      button.focus({ preventScroll: true })
    }
  }

  renderAction()
  wrapper.insertBefore(header, wrapper.firstChild)
  wrapper.setAttribute('role', 'dialog')
  wrapper.setAttribute('aria-modal', 'true')
  wrapper.setAttribute('aria-label', 'Advertisement')
  wrapper.setAttribute('tabindex', '-1')
  wrapper.classList.add('active')
  doc.body.classList.add('ads-interstitial-open')
  doc.body.style.overflow = 'hidden'
  wrapper.addEventListener('click', onBackdrop)
  doc.addEventListener('keydown', onKey)
  wrapper.focus({ preventScroll: true })
  if (skipLeft === 0) action.querySelector<HTMLElement>('button')?.focus({ preventScroll: true })

  if (skipLeft > 0) {
    countdown = setInterval(() => {
      skipLeft -= 1
      renderAction()
      if (skipLeft <= 0 && countdown) clearInterval(countdown)
    }, 1000)
  }
  const autoClose = setTimeout(close, (Math.max(0, options.skipSeconds) + Math.max(0, options.autoCloseSeconds)) * 1000)

  return { close }
}
