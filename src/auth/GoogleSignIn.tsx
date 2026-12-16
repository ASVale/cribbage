import { useEffect, useRef, useState } from 'react'
import { googleClientId, loadGsi } from './gsi'
import { checkIdToken, googlePlayerId, makeNonce } from './token'

/** What the first run form gets: a derived player id (never the raw sub), a cleaned name and a photo address. */
export interface GoogleResult { id: string; name: string | null; picture: string | null }

/**
 * Optional Google button. Renders nothing without a client id, and then nothing is requested from Google.
 * Popup mode with a JavaScript callback; no One Tap prompt and no automatic sign in.
 */
export function GoogleSignIn({ onSignIn }: { onSignIn: (g: GoogleResult) => void }) {
  const clientId = googleClientId()
  const box = useRef<HTMLDivElement>(null)
  const handler = useRef(onSignIn)
  const [state, setState] = useState<'loading' | 'ready' | 'failed' | 'bad'>('loading')

  useEffect(() => { handler.current = onSignIn }, [onSignIn])

  useEffect(() => {
    if (!clientId) return
    let live = true
    const nonce = makeNonce()
    loadGsi().then(gsi => {
      const el = box.current
      if (!live || !el) return
      gsi.initialize({
        client_id: clientId, nonce, ux_mode: 'popup', auto_select: false, cancel_on_tap_outside: true,
        callback: r => {
          if (!live) return
          const res = checkIdToken(r.credential ?? '', { clientId, nonce })
          setState(res.ok ? 'ready' : 'bad')
          if (!res.ok) return
          const { sub, name, picture } = res.identity
          googlePlayerId(sub).then(
            id => { if (live) handler.current({ id, name, picture }) },
            () => { if (live) setState('bad') },
          )
        },
      })
      el.replaceChildren()
      gsi.renderButton(el, { type: 'standard', theme: 'filled_black', size: 'large', text: 'signin_with', shape: 'pill', width: 300 })
      setState('ready')
    }, () => { if (live) setState('failed') })
    return () => {
      live = false
      try { window.google?.accounts?.id?.cancel?.() } catch { /* nothing to cancel */ }
    }
  }, [clientId])

  if (!clientId) return null
  if (state === 'failed') return <p className="dim small google-signin">Google sign in is not available right now.</p>
  return (
    <div className="google-signin">
      <div ref={box} className="google-button" />
      {state === 'bad' && <p className="field-error" role="alert">That sign in did not work. Try again, or just enter a name below.</p>}
      <p className="dim small">Optional. It fills in your name and photo. Games and stats stay on this phone. Signing in does not copy them to another phone.</p>
      <div className="or-divider" role="separator"><span>or</span></div>
    </div>
  )
}
