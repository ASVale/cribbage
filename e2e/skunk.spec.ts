import { expect, type Page } from '@playwright/test'
import { opponentSeat } from '../src/ai/family'
import { createGame } from '../src/engine/game'
import { test } from './phones'
import { enterAs, isOver, step, type Phone } from './driver'

/** What happens to somebody who is skunked twice over. Nothing in the app says this exists, so it is all tested here. */
const KEY = 'cribbage.data.v1', SAVE = 'cribbage.net.game'
const saved = (page: Page) => page.evaluate(k => JSON.parse(localStorage.getItem(k)!), KEY)
const shot = (page: Page, name: string) => page.screenshot({ path: test.info().outputPath(`${name}.png`) })
const shop = (page: Page) => page.getByRole('dialog', { name: "Cam and Bert's shop" })
const button = (page: Page, name: string | RegExp) => page.getByRole('button', typeof name === 'string' ? { name, exact: true } : { name })
const skip = async (page: Page) => { await expect(shop(page)).toBeVisible({ timeout: 20_000 }); await button(page, 'Skip').click() }
const CHALLENGE = 'Challenge Cam and Bert for your freedom'

function watch(page: Page): Phone {
  const p: Phone = { page, name: 'Jack', errors: [], taps: 0, seen: new Set(), missed: '', smart: true }
  page.on('pageerror', e => p.errors.push(String(e)))
  page.on('console', m => { if (m.type() === 'error' && !/WebSocket|ERR_|Failed to load resource/.test(m.text())) p.errors.push(m.text()) })
  return p
}
async function seed(page: Page, skunks: Record<string, unknown>) {
  await page.evaluate(([k, s]) => {
    const d = JSON.parse(localStorage.getItem(k)!)
    localStorage.setItem(k, JSON.stringify({ ...d, skunks: { ...d.skunks, ...JSON.parse(s) } }))
  }, [KEY, JSON.stringify(skunks)] as const)
  await page.goto('./#/')
  await page.reload()
}
/** A game under way on this phone with the scores as given, opened. */
async function openGame(page: Page, against: 'rachel' | 'camandbert', scores: [number, number]) {
  const me = (await saved(page)).profile
  const state = createGame({ players: 2, target: 121, scoring: 'warn' }, [{ ...me, kind: 'human' }, opponentSeat(against)], 7, { now: Date.now() })
  state.scores = scores
  state.prevScores = [...scores]
  // From a page without the app in it: a game still open would save itself over this one.
  await page.goto('./privacy.html')
  await page.evaluate(([k, v]) => localStorage.setItem(k, v), [SAVE, JSON.stringify({ v: 1, kind: 'local', at: Date.now(), mode: 'bot', state, mySeats: [0] })] as const)
  await page.goto('./#/game')
}
async function finish(p: Phone) {
  await expect.poll(async () => { await step(p); return isOver(p) }, { timeout: 80_000, intervals: [60] }).toBe(true)
}

test.use({ viewport: { width: 390, height: 780 }, hasTouch: true, isMobile: true })

test('skunked twice over: the two of them arrive, and everything but Play has gone off', async ({ page }) => {
  const p = watch(page)
  await enterAs(page, 'Jack', 'Jack')
  await page.goto('./')
  // Before: one thing on the home screen that will not open, and nothing else anywhere.
  await expect(button(page, /^\?? ?Locked/)).toBeVisible()
  await expect(page.getByText(/skunk|Cam and Bert|smell/i)).toHaveCount(0)

  await openGame(page, 'rachel', [20, 118])
  await finish(p)
  const { stunk } = (await saved(page)).skunks
  expect(stunk.score).toBeLessThan(61)
  // The result stays for its last words, without a rematch, and then they come by themselves.
  await expect(button(page, 'Rematch')).toHaveCount(0)
  await shot(page, 'result')
  await expect(shop(page)).toBeVisible({ timeout: 25_000 })
  await expect(page.getByText('Evening. Cam.')).toBeVisible()
  await shot(page, 'arrive')
  // Tap through to the first question. The score is the real one.
  const reply = button(page, 'It was the cards.')
  for (let i = 0; i < 30 && !(await reply.isVisible()); i++) { await shop(page).click({ position: { x: 30, y: 700 } }); await page.waitForTimeout(90) }
  await expect(page.locator('.shop-slate b')).toHaveText(String(stunk.score))
  await shot(page, 'question')
  await reply.click()
  await expect(page.getByText("It's always the cards.")).toBeVisible()
  // The scene has not been seen to its end, so it starts again if the app is closed.
  await page.reload()
  await skip(page)
  await expect(page.locator('.shop.pegged.has-key')).toBeVisible()
  await button(page, 'Let me look around').click()

  // Home: every button but one says no, and so does every way round it.
  await expect(page.getByText('It stinks in here')).toBeVisible()
  await page.waitForTimeout(400)
  await shot(page, 'home')
  await button(page, 'Stats').click()
  await expect(page.locator('.toast')).toContainText('Stats')
  await page.getByRole('button', { name: /^Play online/ }).click()
  await expect(page.locator('.toast')).toContainText('Play online')
  for (const to of ['profile', 'new/bot', 'join/ABCDE', 'friends', 'board', 'cup']) {
    await page.evaluate(h => { location.hash = `#/${h}` }, to)
    await expect.poll(() => page.evaluate(() => location.hash)).toBe('#/')
    await expect(page.getByText('It stinks in here')).toBeVisible()
  }
  await page.reload()
  await expect(page.getByText('It stinks in here')).toBeVisible()

  // Play, then the challenge. Leaving the game part way leads back here, and to the same game.
  await button(page, 'Play').click()
  await expect(page.getByText("Ready? Best of luck. You'll want it.")).toBeVisible()
  await expect(button(page, /Wear it home/)).toHaveCount(0)
  await shot(page, 'challenge')
  await button(page, CHALLENGE).click()
  await expect(page.locator('.gs')).toBeVisible()
  await expect.poll(() => page.evaluate(k => JSON.parse(localStorage.getItem(k) ?? 'null')?.state?.seats?.[1]?.name, SAVE)).toBe('Cam and Bert')
  await page.goto('./#/')
  await button(page, 'Play').click()
  await expect(button(page, 'Back to the game')).toBeVisible()
  expect(p.errors).toEqual([])
})

test('losing to them: a short word, and another go a step easier', async ({ page }) => {
  const p = watch(page)
  await enterAs(page, 'Jack', 'Jack')
  await page.goto('./')
  await seed(page, { stunk: { at: 5, score: 44, tries: 0, wear: false }, visits: 1, scene: null })
  await openGame(page, 'camandbert', [100, 120])
  await finish(p)
  await button(page, 'Carry on').click()
  await expect(page.getByText("That's us, then.")).toBeVisible()
  await shot(page, 'lost')
  await skip(page)
  await button(page, 'Try again').click()
  await expect(page.locator('.gs')).toBeVisible()
  await expect.poll(() => page.evaluate(k => JSON.parse(localStorage.getItem(k) ?? 'null')?.state?.seats?.[1]?.ease, SAVE)).toBe(1)
  expect(p.errors).toEqual([])
})

test('beating them: the peg comes off, the hat goes on, the door opens, and they can be played and played as', async ({ page }) => {
  const p = watch(page)
  await enterAs(page, 'Jack', 'Jack')
  await page.goto('./')
  await seed(page, { stunk: { at: 5, score: 44, tries: 1, wear: false }, visits: 1, scene: null })
  await openGame(page, 'camandbert', [120, 70])
  await finish(p)
  // The surprise is not given away on the result.
  await expect(page.getByText(/New badge: Fresh air/)).toHaveCount(0)
  await button(page, 'Carry on').click()
  await expect(page.getByText(/: Well\.$/)).toBeVisible()
  await shot(page, 'won')
  await skip(page)
  await expect(page.getByText('Cam and Bert are yours')).toBeVisible()
  await page.waitForTimeout(700)
  await shot(page, 'prize')
  await button(page, 'Unlock the door').click()
  await page.waitForTimeout(500)
  await shot(page, 'escape')
  await expect(page.getByRole('link', { name: /Play online/ })).toBeVisible()
  await expect(page.locator('.stunk-escape')).toHaveCount(0, { timeout: 6000 })
  await expect(page.locator('.mode-card', { hasText: 'Cam and Bert' })).toBeVisible()
  const d = await saved(page)
  expect(d.skunks).toMatchObject({ stunk: null, scene: null, visits: 1 })
  expect(d.settings).toMatchObject({ boater: true, hat: false })
  expect(d.badges['beat-skunks']).toBe(d.skunks.beaten)
  expect(p.errors).toEqual([])
})

test('the next time there is another way out: wear it home, and smell for three games', async ({ page }) => {
  const p = watch(page)
  await enterAs(page, 'Jack', 'Jack')
  await page.goto('./')
  await seed(page, { stunk: { at: 5, score: 44, tries: 0, wear: true }, visits: 2, scene: 'again' })
  await skip(page)
  await shot(page, 'again')
  await expect(button(page, CHALLENGE)).toBeVisible()
  await button(page, /^Wear it home/).click()
  await expect(page.getByText('Smelly for 3 more games')).toBeVisible()
  await expect(page.locator('.hello .avatar-reek')).toBeAttached()
  await shot(page, 'smelly')
  // One game later it is two.
  await openGame(page, 'rachel', [120, 100])
  await finish(p)
  await expect(page.locator('.over .avatar-reek').first()).toBeAttached()
  await button(page, 'Home').click()
  await expect(page.getByText('Smelly for 2 more games')).toBeVisible()
  expect(p.errors).toEqual([])
})

for (const [width, height] of [[320, 568], [360, 640], [430, 932], [844, 390], [1280, 800]] as const)
  test(`the shop and the smelly home fit a ${width} by ${height} screen`, async ({ browser, baseURL }) => {
    const context = await browser.newContext({ viewport: { width, height }, baseURL })
    const page = await context.newPage()
    const p = watch(page)
    await enterAs(page, 'Jack', 'Jack')
    await page.goto('./')
    const inside = async (selector: string) => {
      const bad = await page.locator(selector).evaluateAll(els => els.map(e => e.getBoundingClientRect())
        .filter(r => r.left < -1 || r.top < -1 || r.right > innerWidth + 1 || r.bottom > innerHeight + 1).map(r => JSON.stringify(r)))
      expect(bad, selector).toEqual([])
    }
    await seed(page, { stunk: { at: 5, score: 44, tries: 0, wear: true }, visits: 2, scene: 'again' })
    await skip(page)
    await page.waitForTimeout(700)
    await shot(page, `again-${width}`)
    await inside('.shop-choices button, .shop-bubble, .shop-me, .shop-key, .shop-slate')
    // The player is never behind the buttons, however many there are.
    const gap = await page.evaluate(() => document.querySelector('.shop-choices')!.getBoundingClientRect().top - document.querySelector('.shop-me')!.getBoundingClientRect().bottom)
    expect(gap).toBeGreaterThanOrEqual(0)
    for (const b of await page.locator('.shop-choices button').all()) expect((await b.boundingBox())!.height).toBeGreaterThanOrEqual(42)
    await seed(page, { stunk: { at: 5, score: 44, tries: 2, wear: true }, scene: 'lose' })
    await skip(page)
    await page.waitForTimeout(700)
    await shot(page, `lose-${width}`)
    await inside('.shop-choices button, .shop-bubble')
    await seed(page, { stunk: { at: 5, score: 44, tries: 0, wear: true }, scene: null })
    await expect(page.getByText('It stinks in here')).toBeVisible()
    await page.waitForTimeout(400)
    await shot(page, `home-${width}`)
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width)
    // No words spill out of their skunk.
    const spill = await page.locator('.stunk-label').evaluateAll(els => els.filter(e => e.scrollHeight > e.clientHeight + 2 || e.scrollWidth > e.clientWidth + 1).map(e => e.textContent))
    expect(spill).toEqual([])
    expect(p.errors).toEqual([])
    await context.close()
  })

test('with less movement asked for, every scene still gets to its end and nothing is missing from it', async ({ browser, baseURL }) => {
  const context = await browser.newContext({ viewport: { width: 390, height: 780 }, reducedMotion: 'reduce', baseURL })
  const page = await context.newPage()
  const p = watch(page)
  await enterAs(page, 'Jack', 'Jack')
  await page.goto('./')
  await seed(page, { stunk: { at: 5, score: 58, tries: 0, wear: false }, visits: 1, scene: 'first' })
  await skip(page)
  await page.waitForTimeout(300)
  for (const part of ['.shop-peg', '.shop-key', '.shop-slate', '.shop-reek', '.shop-me', '.shop-mate.is-cam .shut', '.shop-mate.is-bert .shut'])
    expect(await page.locator(part).evaluate(e => getComputedStyle(e).opacity), part).toBe('1')
  await shot(page, 'calm')
  await button(page, 'Let me look around').click()
  await button(page, 'Daily').click()
  await expect(page.locator('.toast')).toContainText('Daily')
  expect(p.errors).toEqual([])
  await context.close()
})
