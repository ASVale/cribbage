/** Small animation helpers. Transforms and opacity only, through the Web Animations API. */

// Asked on every redraw of the game, so the query is made once; it keeps itself up to date.
let query: MediaQueryList | null = null
export function reducedMotion() {
  if (typeof matchMedia === 'undefined') return false
  return (query ??= matchMedia('(prefers-reduced-motion: reduce)')).matches
}

/** Multiplier for animation lengths: 1 normal, 0.5 fast, 0 when the user asks for reduced motion. */
export function motionScale(speed: 'normal' | 'fast') {
  return reducedMotion() ? 0 : speed === 'fast' ? 0.5 : 1
}

const centre = (r: DOMRect) => ({ x: r.left + r.width / 2, y: r.top + r.height / 2 })

const canAnimate = (el: Element | null): el is Element => !!el && typeof el.animate === 'function'

/** Animate an element from where `from` was to where it is now (FLIP). */
export function flipFrom(el: Element, from: DOMRect, k: number, opts: { delay?: number; duration?: number; rotate?: number } = {}) {
  if (!k || !canAnimate(el)) return
  const to = el.getBoundingClientRect()
  if (!to.width) return
  const a = centre(from), b = centre(to)
  const s = from.width / to.width
  const duration = (opts.duration ?? 380) * k
  el.animate([
    { transform: `translate(${a.x - b.x}px, ${a.y - b.y}px) scale(${s}) rotate(${opts.rotate ?? 0}deg)` },
    { transform: 'none' },
  ], { duration, delay: (opts.delay ?? 0) * k, easing: 'cubic-bezier(.2,.9,.3,1)', fill: 'backwards' })
}

/** Fly a copy of `node` from one rectangle to another, then remove it. */
export function flyClone(node: Element, from: DOMRect, to: DOMRect, k: number, opts: { delay?: number; duration?: number; rotate?: number; endScale?: number } = {}) {
  if (!k || !canAnimate(node)) return
  const clone = node.cloneNode(true) as HTMLElement
  clone.removeAttribute('id')
  clone.setAttribute('aria-hidden', 'true')
  clone.classList.remove('pc-selected', 'pc-dim', 'pc-tap')
  Object.assign(clone.style, {
    position: 'fixed', left: `${from.left}px`, top: `${from.top}px`, width: `${from.width}px`, height: `${from.height}px`,
    margin: '0', zIndex: '40', pointerEvents: 'none', transition: 'none',
  })
  clone.dataset.flying = ''
  document.body.appendChild(clone)
  const a = centre(from), b = centre(to)
  const s = (opts.endScale ?? to.width / from.width) || 1
  const anim = clone.animate([
    { transform: 'none', opacity: 1 },
    { transform: `translate(${b.x - a.x}px, ${b.y - a.y}px) scale(${s}) rotate(${opts.rotate ?? 0}deg)`, opacity: 1 },
  ], { duration: (opts.duration ?? 420) * k, delay: (opts.delay ?? 0) * k, easing: 'cubic-bezier(.3,.8,.3,1)', fill: 'both' })
  anim.onfinish = () => clone.remove()
  anim.oncancel = () => clone.remove()
}

/** Takes every flying card off the screen, such as when the phone is about to change hands. */
export const clearFlights = () => document.querySelectorAll('[data-flying]').forEach(el => el.remove())

export function shake(el: Element | null, k: number) {
  if (!canAnimate(el) || !k) return
  el.animate([
    { transform: 'translateX(0)' }, { transform: 'translateX(-7px)' }, { transform: 'translateX(6px)' },
    { transform: 'translateX(-4px)' }, { transform: 'translateX(2px)' }, { transform: 'translateX(0)' },
  ], { duration: 360, easing: 'ease-out' })
}

/** Turn a card face up: a quick squash and stretch around the vertical axis. */
export function flipIn(el: Element | null, k: number, delay = 0) {
  if (!canAnimate(el) || !k) return
  el.animate([
    { transform: 'perspective(500px) rotateY(90deg)' },
    { transform: 'perspective(500px) rotateY(0deg)' },
  ], { duration: 320 * k, delay: delay * k, easing: 'cubic-bezier(.2,.9,.3,1)', fill: 'backwards' })
}

export function popIn(el: Element | null, k: number) {
  if (!canAnimate(el) || !k) return
  el.animate([{ transform: 'scale(.6)', opacity: 0 }, { transform: 'scale(1.08)', opacity: 1, offset: .6 }, { transform: 'scale(1)', opacity: 1 }],
    { duration: 300 * k, easing: 'ease-out' })
}
