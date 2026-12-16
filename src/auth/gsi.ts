/**
 * Google Identity Services: the script, loaded only when asked for (on the first run screen, with a client id).
 * The client id is public. There is no client secret and there must never be one.
 */

export const GSI_SRC = 'https://accounts.google.com/gsi/client'

export const googleClientId = (): string => (import.meta.env.VITE_GOOGLE_CLIENT_ID ?? '').trim()

interface CredentialResponse { credential?: string }

export interface GsiId {
  initialize(config: {
    client_id: string
    callback: (r: CredentialResponse) => void
    nonce?: string
    auto_select?: boolean
    cancel_on_tap_outside?: boolean
    ux_mode?: 'popup' | 'redirect'
  }): void
  renderButton(parent: HTMLElement, options: Record<string, string | number>): void
  cancel?(): void
}

declare global {
  interface Window { google?: { accounts?: { id?: GsiId } } }
}

let loading: Promise<GsiId> | null = null

/** Loads the script once. A failure clears it so a later visit can try again. */
function loadScript(): Promise<GsiId> {
  const ready = () => window.google?.accounts?.id
  const now = ready()
  if (now) return Promise.resolve(now)
  if (loading) return loading
  loading = new Promise<GsiId>((resolve, reject) => {
    const s = document.createElement('script')
    s.src = GSI_SRC
    s.async = true
    s.onload = () => {
      const id = ready()
      if (id) resolve(id)
      else { s.remove(); loading = null; reject(new Error('Google sign in did not start')) }
    }
    s.onerror = () => { s.remove(); loading = null; reject(new Error('Google sign in could not load')) }
    document.head.appendChild(s)
  })
  return loading
}

/** Rejects after timeoutMs if the script is slow; it may still finish loading for a later visit. */
export function loadGsi(timeoutMs = 10_000): Promise<GsiId> {
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error('Google sign in is slow')), timeoutMs)
    loadScript().then(
      id => { clearTimeout(t); resolve(id) },
      e => { clearTimeout(t); reject(e) },
    )
  })
}
