import { diceFrom, type Dice } from '../engine/rng'
/** Room codes: 5 letters, no vowels (no accidental words) and no look-alikes (L, S, Y). */
export const CODE_ALPHABET = 'BCDFGHJKMNPQRTVWXZ'
export const CODE_LENGTH = 5

export function randomCode(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(CODE_LENGTH * 2))
  let code = ''
  // 252 is the largest multiple of 18 below 256, so every letter is equally likely.
  for (const b of bytes) if (b < 252 && code.length < CODE_LENGTH) code += CODE_ALPHABET[b % CODE_ALPHABET.length]
  return code.length === CODE_LENGTH ? code : randomCode()
}

export const randomSeed = () => crypto.getRandomValues(new Uint32Array(1))[0]

/** The dice every real game is shuffled with: the device's secure random source, with nothing favoured. */
export const secureDice: Dice = diceFrom(into => crypto.getRandomValues(into))

export const randomId = () =>
  Array.from(crypto.getRandomValues(new Uint8Array(9)), b => b.toString(36).padStart(2, '0')).join('').slice(0, 16)

/** A typed or pasted code, any case, spaces and dashes ignored. Also accepts a join link. */
export function normalizeCode(text: string): string | null {
  if (/[/#?=]/.test(text)) return codeFromUrl(text)
  const code = text.toUpperCase().replace(/[\s-]/g, '')
  if (code.length !== CODE_LENGTH) return null
  return [...code].every(c => CODE_ALPHABET.includes(c)) ? code : null
}

function baseUrl(): string {
  if (typeof location === 'undefined') return 'https://localhost/'
  return location.origin + location.pathname
}

export const joinUrl = (code: string) => `${baseUrl()}#join=${code}`

export function codeFromUrl(url: string): string | null {
  const m = /[#?&]join=([A-Za-z-]+)/.exec(url)
  return m ? normalizeCode(m[1]) : null
}
