import { cleanName, nameError } from '../store/persist'

/**
 * Checks on the ID token Google hands the page after sign in.
 * There is no server, so the signature is not checked and this is no proof to other players: it only
 * guards against a mixed up or stale token on this phone. Never store, log or send the token, the email
 * or the raw sub.
 */

export const GOOGLE_ISSUERS = ['accounts.google.com', 'https://accounts.google.com']

export interface GoogleIdentity {
  sub: string
  name: string | null
  picture: string | null
}

export type TokenProblem = 'format' | 'iss' | 'aud' | 'exp' | 'nonce' | 'sub'

/** The middle part of a JWT as an object, or null. base64url, UTF-8. */
export function decodePayload(token: string): Record<string, unknown> | null {
  if (typeof token !== 'string' || token.length > 20_000) return null
  const parts = token.split('.')
  if (parts.length !== 3 || !/^[A-Za-z0-9_-]+$/.test(parts[1])) return null
  try {
    const b64 = parts[1].replace(/-/g, '+').replace(/_/g, '/')
    const bin = atob(b64 + '='.repeat((4 - (b64.length % 4)) % 4))
    const bytes = Uint8Array.from(bin, c => c.charCodeAt(0))
    const v = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes)) as unknown
    return typeof v === 'object' && v !== null && !Array.isArray(v) ? (v as Record<string, unknown>) : null
  } catch {
    return null
  }
}

/** A name that passes nameError: the given name, else the full name. Null if neither fits. */
export function nameFromGoogle(given: unknown, full: unknown): string | null {
  for (const raw of [given, full]) {
    if (typeof raw !== 'string') continue
    const name = cleanName(raw.replace(/\s+/g, ' '))
    if (name && !nameError(name)) return name
  }
  return null
}

export function checkIdToken(
  token: string, expect: { clientId: string; nonce: string; now?: number },
): { ok: true; identity: GoogleIdentity } | { ok: false; problem: TokenProblem } {
  const p = decodePayload(token)
  if (!p) return { ok: false, problem: 'format' }
  if (typeof p.iss !== 'string' || !GOOGLE_ISSUERS.includes(p.iss)) return { ok: false, problem: 'iss' }
  if (!expect.clientId || p.aud !== expect.clientId) return { ok: false, problem: 'aud' }
  const now = (expect.now ?? Date.now()) / 1000
  if (typeof p.exp !== 'number' || !Number.isFinite(p.exp) || p.exp <= now) return { ok: false, problem: 'exp' }
  if (!expect.nonce || p.nonce !== expect.nonce) return { ok: false, problem: 'nonce' }
  if (typeof p.sub !== 'string' || !p.sub.trim() || p.sub.length > 255) return { ok: false, problem: 'sub' }
  const picture = typeof p.picture === 'string' && /^https:\/\/[a-z0-9.-]+\.googleusercontent\.com\//i.test(p.picture) ? p.picture : null
  return { ok: true, identity: { sub: p.sub, name: nameFromGoogle(p.given_name, p.name), picture } }
}

/** Random text for the nonce claim. */
export function makeNonce(): string {
  const b = new Uint8Array(18)
  crypto.getRandomValues(b)
  return btoa(String.fromCharCode(...b)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

const ID_PREFIX = 'cribbage-player-v1:google:'

/**
 * The same player id for the same Google account on any phone: SHA-256 of a fixed prefix and sub,
 * shaped like the random ids newId makes (UUID, version 4 bits) so every check and friend code accepts it.
 */
export async function googlePlayerId(sub: string): Promise<string> {
  if (typeof sub !== 'string' || !sub) throw new Error('No sub')
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(ID_PREFIX + sub))
  const b = new Uint8Array(digest).slice(0, 16)
  b[6] = (b[6] & 15) | 64
  b[8] = (b[8] & 63) | 128
  const h = Array.from(b, x => x.toString(16).padStart(2, '0')).join('')
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`
}
