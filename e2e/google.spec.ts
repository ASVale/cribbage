import { createHash } from 'node:crypto'
import { expect, type Browser, type Page } from '@playwright/test'
import { test } from './phones'

/**
 * Google sign in on the first run screen, with Google's script replaced by a fake. Nothing reaches Google.
 *
 * GOOGLE_URL: a build made with VITE_GOOGLE_CLIENT_ID set (any value). The sign in tests skip without it.
 * baseURL (BASE_URL, or the dev server): a build with no client id, for the "no client id" test.
 */

const GOOGLE_URL = process.env.GOOGLE_URL
const SUB = '1234567890'
const PHOTO = 'https://lh3.googleusercontent.com/a/test-photo=s96-c'
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFBQIAX8jx0gAAAABJRU5ErkJggg==', 'base64')
const KEY = 'cribbage.data.v1'
const GOOGLE_HOST = /(^|\.)(google\.com|googleapis\.com|googleusercontent\.com|gstatic\.com)$/

/** Same rule as src/auth/token.ts googlePlayerId. */
function expectedId(sub: string): string {
  const b = createHash('sha256').update('cribbage-player-v1:google:' + sub).digest().subarray(0, 16)
  b[6] = (b[6] & 15) | 64
  b[8] = (b[8] & 63) | 128
  const h = b.toString('hex')
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`
}

/** A stand-in for google.accounts.id: its button sends back a token with the nonce the page gave it. */
const FAKE_GSI = `
window.__gsiCalls = { initialize: 0, prompt: 0 }
window.google = { accounts: { id: {
  initialize(c) { window.__gsiCalls.initialize++; window.__gsiConfig = c },
  prompt() { window.__gsiCalls.prompt++ },
  cancel() {},
  renderButton(el) {
    const b = document.createElement('button')
    b.type = 'button'
    b.textContent = 'Fake Google button'
    b.onclick = () => {
      const c = window.__gsiConfig
      const enc = s => btoa(String.fromCharCode(...new TextEncoder().encode(s))).replace(/\\+/g, '-').replace(/\\//g, '_').replace(/=+$/, '')
      const p = { iss: 'https://accounts.google.com', aud: c.client_id, exp: Math.floor(Date.now() / 1000) + 600, nonce: c.nonce,
        sub: '${SUB}', given_name: 'Zoë', name: 'Zoë Tester', email: 'zoe@example.com', picture: '${PHOTO}' }
      c.callback({ credential: enc('{"alg":"none"}') + '.' + enc(JSON.stringify(p)) + '.sig' })
    }
    el.appendChild(b)
  },
} } }
`

async function phone(browser: Browser, url: string, opts: { script: 'fake' | 'blocked'; photo?: boolean }) {
  const context = await browser.newContext({ viewport: { width: 393, height: 852 }, hasTouch: true, isMobile: true, serviceWorkers: 'block' })
  const page = await context.newPage()
  const errors: string[] = []
  page.on('pageerror', e => errors.push(String(e)))
  await page.route('https://accounts.google.com/gsi/client', r =>
    opts.script === 'fake' ? r.fulfill({ contentType: 'text/javascript', body: FAKE_GSI }) : r.abort('blockedbyclient'))
  await page.route('https://lh3.googleusercontent.com/**', r =>
    opts.photo ? r.fulfill({ contentType: 'image/png', body: PNG, headers: { 'access-control-allow-origin': '*' } }) : r.abort('failed'))
  await page.goto(url)
  return { page, errors }
}

const saved = (page: Page) => page.evaluate(k => localStorage.getItem(k), KEY)

test.describe('Google sign in', () => {
  test('fills in the form, then saves a profile with the derived id', async ({ browser }) => {
    test.skip(!GOOGLE_URL, 'Set GOOGLE_URL to a build made with VITE_GOOGLE_CLIENT_ID')
    const { page, errors } = await phone(browser, GOOGLE_URL!, { script: 'fake', photo: true })
    await expect(page.getByText('Games and stats stay on this phone.')).toBeVisible()
    await expect(page.getByRole('separator')).toHaveText('or')
    await page.getByRole('button', { name: 'Fake Google button' }).click()

    const name = page.locator('#name')
    await expect(name).toHaveValue('Zoë')
    await expect(page.locator('[aria-label="Your own"] img')).toHaveAttribute('src', /^data:image\/jpeg;base64,/)
    await expect(page.getByText(/^Signed in with Google\. Check who you are/)).toBeVisible()
    expect(await saved(page)).toBeNull()

    await name.fill('Zoë B')
    await page.getByRole('button', { name: 'Start playing' }).click()
    await expect(page.locator('#name')).toHaveCount(0)
    const raw = (await saved(page))!
    const data = JSON.parse(raw)
    expect(data.profile).toMatchObject({ id: expectedId(SUB), name: 'Zoë B' })
    expect(data.profile.avatar).toMatch(/^data:image\/jpeg;base64,/)
    expect(data.google).toBe(true)
    expect(raw).not.toContain(SUB)
    expect(raw).not.toContain('zoe@example.com')
    expect(raw).not.toContain('googleusercontent')
    expect(await page.evaluate(() => (window as unknown as { __gsiCalls: { prompt: number } }).__gsiCalls.prompt)).toBe(0)

    await page.goto(GOOGLE_URL! + '#/profile')
    await expect(page.getByText('Signed in with Google', { exact: true })).toBeVisible()
    expect(errors).toEqual([])
  })

  test('picks one of the family when the photo cannot be read', async ({ browser }) => {
    test.skip(!GOOGLE_URL, 'Set GOOGLE_URL to a build made with VITE_GOOGLE_CLIENT_ID')
    const { page, errors } = await phone(browser, GOOGLE_URL!, { script: 'fake', photo: false })
    await page.getByRole('button', { name: 'Fake Google button' }).click()
    await expect(page.getByText(/^Signed in with Google\. Check who you are/)).toBeVisible()
    await page.waitForTimeout(500)
    await expect(page.locator('[aria-label="Your own"] img')).toHaveCount(0)
    await page.getByRole('button', { name: 'Helena', exact: true }).click()
    await page.getByRole('button', { name: 'Start playing' }).click()
    await expect(page.getByRole('heading', { name: 'Helena' })).toBeVisible()
    const data = JSON.parse((await saved(page))!)
    expect(data.profile.avatar).toBe('preset:helena')
    expect(data.profile.id).toBe(expectedId(SUB))
    expect(errors).toEqual([])
  })

  test('when the script is blocked, the rest still works', async ({ browser }) => {
    test.skip(!GOOGLE_URL, 'Set GOOGLE_URL to a build made with VITE_GOOGLE_CLIENT_ID')
    const { page, errors } = await phone(browser, GOOGLE_URL!, { script: 'blocked' })
    await expect(page.getByText('Google sign in is not available right now.')).toBeVisible()
    await expect(page.getByRole('separator')).toHaveCount(0)
    await page.getByRole('button', { name: 'Simon', exact: true }).click()
    await page.getByRole('button', { name: 'Start playing' }).click()
    await expect(page.getByRole('heading', { name: 'Simon' })).toBeVisible()
    const data = JSON.parse((await saved(page))!)
    expect(data.profile.name).toBe('Simon')
    expect(data.profile.id).not.toBe(expectedId(SUB))
    expect(data.google).toBeUndefined()
    expect(errors).toEqual([])
  })
})

test('with no client id there is no button and no request to Google', async ({ browser, baseURL }) => {
  const context = await browser.newContext({ viewport: { width: 393, height: 852 }, hasTouch: true, isMobile: true, serviceWorkers: 'block' })
  const page = await context.newPage()
  const google: string[] = []
  page.on('request', r => { if (GOOGLE_HOST.test(new URL(r.url()).hostname)) google.push(r.url()) })
  await page.goto(baseURL!)
  await expect(page.getByRole('button', { name: 'Simon', exact: true })).toBeVisible()
  await page.waitForLoadState('networkidle')
  await expect(page.getByText(/google/i)).toHaveCount(0)
  await expect(page.getByRole('separator')).toHaveCount(0)
  await expect(page.locator('script[src*="accounts.google.com"]')).toHaveCount(0)
  await page.getByRole('button', { name: 'Simon', exact: true }).click()
  await page.getByRole('button', { name: 'Start playing' }).click()
  await expect(page.getByRole('heading', { name: 'Simon' })).toBeVisible()
  expect(JSON.parse((await page.evaluate(k => localStorage.getItem(k), KEY))!).google).toBeUndefined()
  expect(google).toEqual([])
})
