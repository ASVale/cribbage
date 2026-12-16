import { describe, expect, it } from 'vitest'
import { checkIdToken, decodePayload, googlePlayerId, makeNonce, nameFromGoogle } from './token'
import { nameError } from '../store/persist'

const CLIENT = '1234-abc.apps.googleusercontent.com'
const NONCE = 'n0nce_value'
const NOW = 1_800_000_000_000

const b64url = (s: string) => Buffer.from(s, 'utf8').toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
const jwt = (payload: unknown) => `${b64url('{"alg":"RS256"}')}.${b64url(JSON.stringify(payload))}.c2ln`
const good = {
  iss: 'https://accounts.google.com', aud: CLIENT, exp: NOW / 1000 + 600, nonce: NONCE, sub: '109876543210',
  given_name: 'Zoë', name: 'Zoë Ångström', picture: 'https://lh3.googleusercontent.com/a/abc=s96-c', email: 'z@example.com',
}
const check = (p: unknown, nonce = NONCE) => checkIdToken(jwt(p), { clientId: CLIENT, nonce, now: NOW })

describe('decodePayload', () => {
  it('reads base64url with UTF-8 text', () => {
    expect(decodePayload(jwt({ name: 'Zoë 🂡 ü' }))).toEqual({ name: 'Zoë 🂡 ü' })
  })
  it('refuses broken tokens', () => {
    expect(decodePayload('abc')).toBeNull()
    expect(decodePayload('a.b+c.d')).toBeNull()
    expect(decodePayload(`a.${b64url('[1,2]')}.c`)).toBeNull()
    expect(decodePayload(`a.${b64url('not json')}.c`)).toBeNull()
    expect(decodePayload(`a.${Buffer.from([0xff, 0xfe]).toString('base64url')}.c`)).toBeNull()
  })
})

describe('checkIdToken', () => {
  it('accepts a good token and keeps only sub, name and picture', () => {
    const r = check(good)
    expect(r).toEqual({ ok: true, identity: { sub: '109876543210', name: 'Zoë', picture: good.picture } })
    expect(check({ ...good, iss: 'accounts.google.com' }).ok).toBe(true)
  })
  it('refuses a token that cannot be read', () => {
    expect(checkIdToken('nonsense', { clientId: CLIENT, nonce: NONCE, now: NOW })).toEqual({ ok: false, problem: 'format' })
  })
  it('refuses another issuer', () => {
    expect(check({ ...good, iss: 'https://evil.example.com' })).toEqual({ ok: false, problem: 'iss' })
    expect(check({ ...good, iss: undefined })).toEqual({ ok: false, problem: 'iss' })
  })
  it('refuses another audience', () => {
    expect(check({ ...good, aud: 'other.apps.googleusercontent.com' })).toEqual({ ok: false, problem: 'aud' })
    expect(check({ ...good, aud: [CLIENT] })).toEqual({ ok: false, problem: 'aud' })
    expect(checkIdToken(jwt({ ...good, aud: '' }), { clientId: '', nonce: NONCE, now: NOW })).toEqual({ ok: false, problem: 'aud' })
  })
  it('refuses an expired token', () => {
    expect(check({ ...good, exp: NOW / 1000 - 1 })).toEqual({ ok: false, problem: 'exp' })
    expect(check({ ...good, exp: NOW / 1000 })).toEqual({ ok: false, problem: 'exp' })
    expect(check({ ...good, exp: String(NOW / 1000 + 600) })).toEqual({ ok: false, problem: 'exp' })
  })
  it('refuses a nonce that is not ours', () => {
    expect(check({ ...good, nonce: 'other' })).toEqual({ ok: false, problem: 'nonce' })
    expect(check({ ...good, nonce: undefined })).toEqual({ ok: false, problem: 'nonce' })
    expect(check({ ...good, nonce: '' }, '')).toEqual({ ok: false, problem: 'nonce' })
  })
  it('refuses a missing or empty sub', () => {
    expect(check({ ...good, sub: '' })).toEqual({ ok: false, problem: 'sub' })
    expect(check({ ...good, sub: '   ' })).toEqual({ ok: false, problem: 'sub' })
    expect(check({ ...good, sub: 42 })).toEqual({ ok: false, problem: 'sub' })
  })
  it('drops a picture that is not a Google photo address', () => {
    const r = check({ ...good, picture: 'http://lh3.googleusercontent.com/x' })
    expect(r.ok && r.identity.picture).toBeNull()
    const r2 = check({ ...good, picture: 'https://evil.example.com/googleusercontent.com/x' })
    expect(r2.ok && r2.identity.picture).toBeNull()
  })
})

describe('nameFromGoogle', () => {
  it('uses the given name, else the full name, cleaned to fit', () => {
    expect(nameFromGoogle('  Sam  ', 'Sam Smith')).toBe('Sam')
    expect(nameFromGoogle('J', 'J Smith')).toBe('J Smith')
    expect(nameFromGoogle(undefined, 'Pat Jones')).toBe('Pat Jones')
    expect(nameFromGoogle('A‮B\u0007', null)).toBe('AB')
    expect(nameFromGoogle('Ann   Marie', null)).toBe('Ann Marie')
    const long = nameFromGoogle('Bartholomew-Alexander Maximilian', null)!
    expect([...long].length).toBeLessThanOrEqual(16)
    expect(nameError(long)).toBeNull()
    expect(nameFromGoogle('X', 'Y')).toBeNull()
    expect(nameFromGoogle(undefined, undefined)).toBeNull()
  })
})

describe('googlePlayerId', () => {
  it('is stable, differs per account, and looks like a normal player id', async () => {
    const a = await googlePlayerId('109876543210')
    expect(await googlePlayerId('109876543210')).toBe(a)
    expect(await googlePlayerId('109876543211')).not.toBe(a)
    expect(a).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/)
    expect(a).not.toContain('109876543210')
    // Pinned so a change to the prefix or format (which would give people new ids) is caught.
    expect(a).toBe('538ea3ec-2812-4435-a1f2-275d0cd38f60')
  })
  it('refuses an empty sub', async () => {
    await expect(googlePlayerId('')).rejects.toThrow()
  })
})

describe('makeNonce', () => {
  it('is random url safe text', () => {
    const a = makeNonce()
    expect(a).toMatch(/^[A-Za-z0-9_-]{24}$/)
    expect(makeNonce()).not.toBe(a)
  })
})
