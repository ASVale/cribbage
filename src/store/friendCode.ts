import type { PlayerProfile } from '../engine/types'
import { cleanName, nameError, presetFor } from './persist'

/**
 * Friend code: id and name as base 32 text (no look-alike letters) plus two check characters.
 * Any single wrong character, and any two neighbours swapped, is caught.
 * Shown in groups of five: 'K3F9A-...'. Typing is forgiving about case, spaces, dashes, and O/I/L.
 */

const ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ'
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const PRIME = 1021

function toBase32(bytes: number[]): number[] {
  const out: number[] = []
  let bits = 0, acc = 0
  for (const b of bytes) {
    acc = (acc << 8) | b
    bits += 8
    while (bits >= 5) {
      out.push((acc >> (bits - 5)) & 31)
      bits -= 5
    }
    acc &= (1 << bits) - 1
  }
  if (bits > 0) out.push((acc << (5 - bits)) & 31)
  return out
}

function fromBase32(values: number[]): number[] | null {
  const out: number[] = []
  let bits = 0, acc = 0
  for (const v of values) {
    acc = (acc << 5) | v
    bits += 5
    if (bits >= 8) {
      out.push((acc >> (bits - 8)) & 255)
      bits -= 8
    }
    acc &= (1 << bits) - 1
  }
  return acc === 0 ? out : null
}

function checkOf(values: number[]): number {
  let sum = 0
  values.forEach((v, i) => { sum = (sum + (v + 1) * (i + 1)) % PRIME })
  return sum
}

export function encodeFriend(p: PlayerProfile): string {
  const enc = new TextEncoder()
  const name = enc.encode(cleanName(p.name) ?? '')
  const bytes: number[] = []
  if (UUID.test(p.id)) {
    bytes.push(0)
    const hex = p.id.replace(/-/g, '')
    for (let i = 0; i < 32; i += 2) bytes.push(parseInt(hex.slice(i, i + 2), 16))
  } else {
    const id = enc.encode(p.id.slice(0, 64))
    bytes.push(1, id.length, ...id)
  }
  bytes.push(...name)
  const values = toBase32(bytes)
  const check = checkOf(values)
  values.push(check >> 5, check & 31)
  const text = values.map(v => ALPHABET[v]).join('')
  return text.match(/.{1,5}/g)!.join('-')
}

export function decodeFriend(text: string): PlayerProfile | null {
  const clean = text.toUpperCase().replace(/[\s-]/g, '').replace(/O/g, '0').replace(/[IL]/g, '1')
  if (clean.length < 8 || clean.length > 200) return null
  const values: number[] = []
  for (const ch of clean) {
    const v = ALPHABET.indexOf(ch)
    if (v < 0) return null
    values.push(v)
  }
  const check = values.splice(-2)
  if (checkOf(values) !== (check[0] << 5 | check[1])) return null
  const bytes = fromBase32(values)
  if (!bytes || bytes.length < 3) return null
  let id: string, rest: number[]
  const dec = new TextDecoder('utf-8', { fatal: true })
  try {
    if (bytes[0] === 0) {
      if (bytes.length < 17) return null
      const hex = bytes.slice(1, 17).map(b => b.toString(16).padStart(2, '0')).join('')
      id = `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`
      rest = bytes.slice(17)
    } else if (bytes[0] === 1) {
      const len = bytes[1]
      if (len < 1 || bytes.length < 2 + len) return null
      id = dec.decode(new Uint8Array(bytes.slice(2, 2 + len)))
      rest = bytes.slice(2 + len)
    } else return null
    const name = dec.decode(new Uint8Array(rest))
    if (nameError(name) || cleanName(name) !== name.trim()) return null
    return { id, name: name.trim(), avatar: presetFor(id) }
  } catch {
    return null
  }
}
