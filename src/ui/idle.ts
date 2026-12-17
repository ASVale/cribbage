/** Runs `fn` once the phone has nothing better to do, so it never delays drawing or a tap. Returns a cancel function. */
export function whenIdle(fn: () => void, latestMs = 3000): () => void {
  if (typeof window === 'undefined') return () => {}
  // Safari has no requestIdleCallback.
  if (typeof window.requestIdleCallback !== 'function') {
    const t = window.setTimeout(fn, 800)
    return () => clearTimeout(t)
  }
  const id = window.requestIdleCallback(fn, { timeout: latestMs })
  return () => window.cancelIdleCallback(id)
}
