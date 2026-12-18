import { expect, test, type Page } from '@playwright/test'
import { step, type Phone } from './driver'

/** Reactions and celebrations, on the development gallery's fixed positions. Needs the dev server, so skipped against a published site. */
test.skip(!!process.env.BASE_URL, 'uses the development gallery')

const open = async (page: Page, f: string): Promise<Phone> => {
  const phone: Phone = { page, name: f, errors: [], taps: 0, seen: new Set(), missed: '' }
  page.on('pageerror', e => phone.errors.push(String(e)))
  page.on('console', m => { if (m.type() === 'error') phone.errors.push(`${m.text()} ${m.location().url}`) })
  await page.goto(`/src/ui/game/gallery.html?f=${f}`)
  await expect(page.locator('.gs')).toBeVisible()
  return phone
}
const shot = (page: Page, name: string) => page.screenshot({ path: test.info().outputPath(`${name}.png`) })
const countHand = async (p: Phone) => {
  for (let i = 0; i < 12 && !(await p.page.locator('[data-moment]').count()); i++) { await step(p); await p.page.waitForTimeout(60) }
}

test.use({ viewport: { width: 390, height: 780 }, hasTouch: true, isMobile: true })

test('every reaction shows the sender\'s own face, and never blocks the cards', async ({ page }) => {
  const p = await open(page, 'big')
  const names = { 'Hello!': 'hello', 'Nice one': 'nice', 'Lucky!': 'lucky', Ouch: 'ouch', 'Hmm, thinking': 'thinking', 'Your go!': 'hurry', 'Ha ha': 'laugh', 'Good game': 'gg' }
  await page.getByRole('button', { name: 'Send a reaction' }).click()
  await page.waitForTimeout(700)
  await shot(page, 'sheet')
  await page.getByRole('button', { name: 'Close' }).first().click()
  for (const [text, id] of Object.entries(names)) {
    await page.getByRole('button', { name: 'Send a reaction' }).click()
    await page.getByRole('button', { name: text }).click()
    await expect(page.locator(`.me-chip [data-reaction="${id}"] .has-mood`)).toBeVisible()
    if (id === 'hello') { await page.waitForTimeout(600); await shot(page, 'mine') }
  }
  // The other player's reaction, as it arrives from their phone.
  await page.evaluate(() => (window as unknown as { __crib: { session: { emote(s: number, e: string): void } } }).__crib.session.emote(1, 'nice'))
  await expect(page.locator('.seat [data-reaction="nice"]')).toBeVisible()
  await page.waitForTimeout(700)
  await shot(page, 'theirs')
  expect(await page.locator('.reaction').first().evaluate(e => getComputedStyle(e).pointerEvents)).toBe('none')
  await expect(page.locator('.reaction')).toHaveCount(0, { timeout: 5000 })
  expect(p.errors).toEqual([])
})

test('a 24 hand is celebrated with a word from the other player, then clears by itself', async ({ page }) => {
  const p = await open(page, 'big')
  await countHand(p)
  await expect(page.locator('[data-moment="hand"]')).toContainText('24')
  await page.waitForTimeout(450)
  await shot(page, 'big')
  await expect(page.locator('[data-moment] [data-quip="adam"]')).toBeVisible()
  await page.waitForTimeout(900)
  await shot(page, 'quip')
  await expect(page.locator('[data-moment]')).toHaveCount(0, { timeout: 5000 })
  expect(p.errors).toEqual([])
})

test('a 29 takes over the screen, and a tap closes it', async ({ page }) => {
  const p = await open(page, 'perfect')
  await countHand(p)
  const m = page.locator('[data-moment="perfect"]')
  await expect(m).toContainText('29')
  await page.waitForTimeout(1900)
  await shot(page, 'perfect')
  await m.click()
  await expect(m).toHaveCount(0)
  expect(p.errors).toEqual([])
})

// Alex is at the table in the first two, so baked beans fall. With other players it is confetti.
for (const [f, n, falls] of [['skunk', 1, 'beans'], ['skunk2', 2, 'beans'], ['skunkOthers', 1, 'confetti']] as const)
  test(`winning by ${n === 1 ? 'a skunk' : 'a double skunk'}: ${falls} and ${n} on the board`, async ({ page }) => {
    const p = await open(page, f)
    await countHand(p)
    await expect(page.locator('.gs-over')).toBeVisible()
    // The winning hand gets its card first. The skunk and the last words wait for it.
    await expect(page.locator('[data-moment="hand"]')).toBeVisible()
    await expect(page.locator('.last-words, .skunk-walk')).toHaveCount(0)
    await expect(page.locator(`[data-skunks="${n}"] .skunk`)).toHaveCount(n)
    await expect(page.locator('.last-words [data-quip]')).toHaveCount(2)
    await page.waitForTimeout(2400)
    await shot(page, 'walk')
    await expect(page.locator('[data-moment="win"]')).toBeAttached()
    await expect(page.locator('[data-moment="win"] .rain')).toHaveAttribute('data-rain', falls)
    await page.waitForTimeout(1300)
    await shot(page, 'rain')
    expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(false)
    await page.getByRole('button', { name: 'Rematch' }).click({ trial: true })   // not blocked by the rain
    await expect(page.locator('[data-moment]')).toHaveCount(0, { timeout: 8000 })
    expect(p.errors).toEqual([])
  })

test('reduced motion: the card shows, nothing falls or walks', async ({ browser, baseURL }) => {
  const context = await browser.newContext({ baseURL, viewport: { width: 390, height: 780 }, reducedMotion: 'reduce', hasTouch: true })
  const page = await context.newPage()
  const p = await open(page, 'skunk')
  await countHand(p)
  await expect(page.locator('[data-moment="hand"] .moment-card')).toBeVisible()
  await expect(page.locator('.skunk-badge')).toBeVisible()
  await expect(page.locator('.skunk-walk')).toBeHidden()
  await page.waitForTimeout(3000)
  await expect(page.locator('.rain')).toBeHidden()
  await context.close()
})

/** Stands in for the phone's voices and keeps what was said. */
const recordSpeech = (page: Page, local = true) => page.addInitScript(isLocal => {
  const said: string[] = []
  ;(window as unknown as { __said: string[] }).__said = said
  Object.defineProperty(window, 'speechSynthesis', { value: {
    getVoices: () => [{ lang: 'en-GB', localService: isLocal, name: 'Test' }], speak: (u: { text: string }) => said.push(u.text), cancel() {},
  } })
  ;(window as unknown as { SpeechSynthesisUtterance: unknown }).SpeechSynthesisUtterance = class { constructor(public text: string) {} }
}, local)
const said = (page: Page) => page.evaluate(() => (window as unknown as { __said: string[] }).__said.filter(t => t.trim()))

for (const local of [true, false])
  test(`versus screen: both lines show, ${local ? 'only the other player is read aloud' : 'a voice that needs a server is never used'}`, async ({ page }) => {
    await recordSpeech(page, local)
    const p = await open(page, 'versus')
    const v = page.locator('[data-moment="versus"]')
    await expect(v).toContainText('Rachel')
    await expect(v).toContainText('Richard')
    await page.waitForTimeout(3100)
    if (local) await shot(page, 'versus')
    const richard = await v.locator('.vs-side', { hasText: 'Richard' }).locator('.vs-line').innerText()
    expect(await said(page)).toEqual(local ? [richard] : [])
    await v.click()
    await expect(v).toHaveCount(0)
    // The deck is shuffled before anyone cuts for the deal.
    await page.getByRole('button', { name: 'Shuffle the deck' }).click()
    await expect(page.getByRole('button', { name: 'Cut the deck' })).toBeVisible()
    expect(p.errors).toEqual([])
  })

test('Easter egg: a hand worth nothing is nineteen', async ({ page }) => {
  const p = await open(page, 'nineteen')
  await page.waitForTimeout(700)
  // Nothing to score: Done asks first (it asks for every hand with nothing scored, so it gives nothing away).
  await page.locator('.bar-done').click()
  await expect(page.locator('.bar-done')).toHaveText('Score nothing')
  await page.waitForTimeout(1300)
  await page.locator('.bar-done').click()
  await expect(page.locator('.count-phrase')).toHaveText('Nineteen!')
  await shot(page, 'nineteen')
  expect(p.errors).toEqual([])
})

test('Easter egg: keep tapping your own name', async ({ page }) => {
  await recordSpeech(page)
  await page.goto('/')
  await page.locator('input').first().fill('Alex')
  await page.getByRole('button', { name: 'Alex', exact: true }).click()
  await page.locator('button[type=submit]').click()
  const name = page.getByRole('heading', { name: 'Alex' })
  await name.click()
  await expect(page.locator('.hello .mood-hello')).toBeVisible()
  await expect(page.locator('.rain')).toHaveCount(0)
  for (let i = 0; i < 6; i++) await name.click()
  await expect(page.locator('.rain')).toBeAttached()
  expect(await said(page)).toEqual(['Full of beans!'])
  await page.waitForTimeout(2300)
  await shot(page, 'egg')
  await expect(page.locator('.rain')).toHaveCount(0, { timeout: 8000 })
  await expect(page.locator('.hello .has-mood')).toHaveCount(0)
})
