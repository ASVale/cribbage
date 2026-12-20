import { expect, type Locator, type Page } from '@playwright/test'
import { test } from './phones'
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
// Taps through the count until a scene comes up. By the clock, not by a number of taps: on a busy computer many taps
// land while the screen is still settling and do nothing.
const countHand = async (p: Phone) => {
  const end = Date.now() + 25_000
  while (Date.now() < end && !(await p.page.locator('[data-moment]').count())) { await step(p); await p.page.waitForTimeout(60) }
}
/** Waits until everything that moves into place on the scene has arrived (the falling pieces never end, so not those). */
const settled = (scene: Locator) => scene.evaluate(el => Promise.all(el.getAnimations({ subtree: true })
  .filter(a => a.effect?.getComputedTiming().iterations !== Infinity).map(a => a.finished.catch(() => null))).then(() => null))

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
  const p = await open(page, 'perfect&stay=1')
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

// Feedback: in an online game for three, only two players came up on the screen before the first cut.
for (const [w, h] of [[320, 568], [375, 548], [393, 852]])
  test(`versus screen for three at ${w} by ${h}: all three are on it, whole, with the phone's owner among them`, async ({ page }) => {
    await page.setViewportSize({ width: w, height: h })
    // `stay=1`: the screen waits for the tap, so a busy computer cannot miss it.
    const p = await open(page, 'versus3&stay=1')
    const v = page.locator('[data-moment="versus"]')
    await expect(v.locator('.vs-side')).toHaveCount(3)
    for (const name of ['Rachel', 'Richard', 'Helena']) await expect(v.locator('.vs-name', { hasText: name })).toBeVisible()
    // All three have a line, each under their own name; a VS stands between each two.
    await expect(v.locator('.vs-line')).toHaveCount(3)
    await expect(v.locator('.vs-mark')).toHaveCount(2)
    for (const name of ['Rachel', 'Richard', 'Helena']) await expect(v.locator('.vs-side', { hasText: name }).locator('.vs-line')).toHaveCount(1)
    // The third line comes last.
    await settled(v)
    for (const l of await v.locator('.vs-line').all()) await expect(l).toBeVisible()
    const boxes = await v.locator('.vs-side, .vs-mark').evaluateAll(els => els.map(e => {
      const r = e.getBoundingClientRect()
      const words = [...e.querySelectorAll('.vs-name, .vs-line, .avatar')].map(x => x.getBoundingClientRect())
      return { top: r.top, bottom: r.bottom, left: Math.min(r.left, ...words.map(x => x.left)), right: Math.max(r.right, ...words.map(x => x.right)) }
    }))
    expect(boxes).toHaveLength(5)
    for (const b of boxes) {
      expect(b.top).toBeGreaterThanOrEqual(0)
      expect(b.bottom).toBeLessThanOrEqual(h)
      expect(b.left).toBeGreaterThanOrEqual(0)
      expect(b.right).toBeLessThanOrEqual(w)
    }
    // One under the other, and none on top of the next.
    for (let i = 1; i < boxes.length; i++) expect(boxes[i].top).toBeGreaterThanOrEqual(boxes[i - 1].bottom - 0.5)
    await shot(page, `versus3-${w}`)
    await v.click()
    await expect(v).toHaveCount(0)
    expect(p.errors).toEqual([])
  })

// Four to six at the table: everybody is on the screen once, by side. With three sides or more three speak, one from
// each of three sides and never more; with two sides, two.
for (const [f, faces, sides] of [['versus4p', 4, 2], ['versus5p', 5, 3], ['versus6p', 6, 3], ['versus6', 6, 6], ['versus6quiet', 6, 6]] as const)
  for (const [w, h] of [[320, 568], [390, 844]] as const)
    test(`versus screen for ${f} at ${w} by ${h}: every face whole and on the screen, grouped by side`, async ({ page }) => {
      await page.setViewportSize({ width: w, height: h })
      const p = await open(page, `${f}&stay=1`)
      const v = page.locator('[data-moment="versus"]')
      await expect(v.locator('.avatar').first()).toBeVisible()
      const people = v.locator('.vs-team .vs-faces > .avatar, .vs-seat > .avatar')
      await expect(people).toHaveCount(faces)
      await expect(v.locator('.vs-team, .vs-seat')).toHaveCount(sides)
      const said = v.locator('.vs-say')
      if (f === 'versus6quiet') { await expect(said).toHaveCount(0); await settled(v) }
      else {
        await expect(said).toHaveCount(sides >= 3 ? 3 : 2)
        // The third line comes last.
        await settled(v)
        for (const line of await said.all()) await expect(line).toBeVisible()
        expect(new Set(await said.evaluateAll(els => els.map(e => (e as HTMLElement).dataset.speaker))).size).toBe(sides >= 3 ? 3 : 2)
      }
      for (const t of await v.locator('.vs-line').allInnerTexts()) expect(t.trim()).not.toBe('')
      const boxes = await v.locator('.vs-team, .vs-seat, .vs-say, .vs-mark').evaluateAll(els => els.map(e => e.getBoundingClientRect()).map(r => ({ l: r.left, r: r.right, t: r.top, b: r.bottom })))
      for (const b of boxes) {
        expect(b.l).toBeGreaterThanOrEqual(0)
        expect(b.r).toBeLessThanOrEqual(w)
        expect(b.t).toBeGreaterThanOrEqual(0)
        expect(b.b).toBeLessThanOrEqual(h)
      }
      // Names are never cut short.
      expect(await v.locator('.vs-name').evaluateAll(els => els.filter(e => e.scrollWidth > e.clientWidth + 1).map(e => e.textContent))).toEqual([])
      await shot(page, `${f}-${w}`)
      await v.click()
      await expect(v).toHaveCount(0)
      expect(p.errors).toEqual([])
    })

// After a game for three of the family all three talk: the winner first, then both of the others.
for (const [w, h, f] of [[320, 568, 'overFamily0'], [393, 852, 'overFamily1'], [375, 548, 'overFamily2'], [320, 568, 'overFamilySkunk']] as const)
  test(`result screen for three at ${w} by ${h} (${f}): the winner speaks, both of the others answer, and all of it can be read`, async ({ page }) => {
    await page.setViewportSize({ width: w, height: h })
    const p = await open(page, f)
    await expect(page.locator('.gs-over')).toBeVisible()
    const quips = page.locator('.last-words [data-quip]')
    await expect(quips).toHaveCount(3, { timeout: 10_000 })
    const who = await quips.evaluateAll(els => els.map(e => (e as HTMLElement).dataset.quip))
    expect([...who].sort()).toEqual(['helena', 'rachel', 'richard'])
    // The winner is the one whose face heads the screen.
    const title = await page.locator('.over-hero h1').innerText()
    if (!title.startsWith('You')) expect(title.toLowerCase()).toContain(who[0]!)
    // The third line comes last. Then all three are there, whole, one under the other.
    await page.waitForTimeout(5400)
    const texts = await page.locator('.last-words .quip-text').allInnerTexts()
    expect(new Set(texts).size).toBe(3)
    if (f === 'overFamilySkunk') expect(texts[0]).toMatch(/double skunk/i)
    let last = -1
    for (const q of await quips.all()) {
      await q.scrollIntoViewIfNeeded()
      await expect(q).toBeVisible()
      const b = (await q.boundingBox())!
      expect(b.x).toBeGreaterThanOrEqual(0)
      expect(b.x + b.width).toBeLessThanOrEqual(w)
      const top = await q.evaluate(e => (e as HTMLElement).offsetTop)
      expect(top).toBeGreaterThan(last)
      last = top
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(false)
    await page.locator('.last-words').scrollIntoViewIfNeeded()
    await shot(page, `${f}-${w}`)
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

// A card that makes 31 ends its series at once in the rules. The table keeps it, and the count of 31, on show for a moment.
for (const f of ['my31', 'their31'] as const)
  test(`a 31 stays on the table before it is cleared (${f})`, async ({ page }) => {
    const errors: string[] = []
    page.on('pageerror', e => errors.push(String(e)))
    await page.goto(`/src/ui/game/gallery.html?f=${f}${f === 'their31' ? '&pause=500' : ''}`)
    await expect(page.locator('.gs')).toBeVisible()
    const count = page.locator('.count-num')
    if (f === 'my31') {
      const now = Number(await count.innerText())
      const cards = await page.locator('[data-hand-card]').evaluateAll(els => els.map(e => Number((e as HTMLElement).dataset.handCard)))
      const card = cards.find(c => Math.min((c % 13) + 1, 10) === 31 - now)
      expect(card, `a card worth ${31 - now} among ${cards}`).toBeDefined()
      await page.locator(`[data-hand-card="${card}"] button, [data-hand-card="${card}"] [role="button"]`).first().click()
    }
    // The 31 is there to be seen: the count says so and the card that made it is on the pile.
    await expect(count).toHaveText('31', { timeout: 5000 })
    // The words come with it, and stay: the +2 badge does not take their place until they have been read.
    const words = page.locator('.bubble', { hasText: 'Thirty-one for two' })
    await expect(words).toBeVisible()
    await page.waitForTimeout(500)
    await expect(words).toBeVisible()
    const pile = await page.locator('[data-pile-card]').count()
    expect(pile).toBeGreaterThan(1)
    await page.waitForTimeout(400)
    await expect(count).toHaveText('31')
    await expect(page.locator('[data-pile-card]')).toHaveCount(pile)
    await page.screenshot({ path: test.info().outputPath(`${f}.png`) })
    // Then the table is cleared for the next series.
    await expect(page.locator('[data-pile-card]')).toHaveCount(0, { timeout: 3000 })
    expect(errors).toEqual([])
  })

// The top bar keeps one height, so the board and the table under it never jolt when the other player starts or stops
// thinking. It showed most at the end of the crib: the screen moved down and back up during the shuffle.
test('from the crib into the next deal the board stays put and nobody is thinking during the shuffle', async ({ page }) => {
  const p = await open(page, 'crib2&pause=400')
  await page.evaluate(() => {
    const w = window as unknown as { __tops: number[]; __busy: number; __shuffles: number }
    w.__tops = []
    w.__busy = 0
    w.__shuffles = 0
    let on = false
    const tick = () => {
      const now = !!document.querySelector('.shuf-panel')
      if (now && !on) w.__shuffles++
      on = now
      const top = Math.round(document.querySelector('.gs-board')?.getBoundingClientRect().top ?? -1)
      if (!w.__tops.includes(top)) w.__tops.push(top)
      if (document.querySelector('.shuf-panel') && document.querySelector('.seat.is-active, .seat [data-seat-backs]')) w.__busy++
      requestAnimationFrame(tick)
    }
    requestAnimationFrame(tick)
  })
  // Two shuffles: one dealt by each player.
  const done = () => page.evaluate(() => (window as unknown as { __shuffles: number }).__shuffles >= 2 && !document.querySelector('.shuf-panel'))
  for (let i = 0; i < 600 && !(await done()); i++) { await step(p); await page.waitForTimeout(60) }
  expect(await done()).toBe(true)
  const seen = await page.evaluate(() => { const w = window as unknown as { __tops: number[]; __busy: number }; return { tops: w.__tops, busy: w.__busy } })
  expect(seen.tops, 'every place the top of the board was seen').toHaveLength(1)
  expect(seen.busy, 'frames with a player lit up or holding cards during the shuffle').toBe(0)
  expect(p.errors).toEqual([])
})
