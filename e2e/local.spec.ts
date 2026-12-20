import { expect } from '@playwright/test'
import { test } from './phones'
import { isOver, newPhone, scoresOf, step, type Phone } from './driver'

// A whole game to 121 at the computer's own pace: it holds each score it counts, and waits on a 31, so that they can be read.
async function playOut(p: Phone, limitMs = 440_000) {
  const end = Date.now() + limitMs
  while (Date.now() < end) {
    if (await isOver(p)) return
    // Nothing, such as a moving peg or a long speech bubble, may push the screen sideways.
    expect(await p.page.evaluate(() => document.querySelector('.gs')?.scrollLeft ?? 0)).toBe(0)
    if (!(await step(p))) await p.page.waitForTimeout(40)
  }
  await p.page.screenshot({ path: test.info().outputPath('stuck.png') })
  throw new Error(`Game did not finish. Last failed tap: ${p.missed}`)
}
const pick = (p: Phone, label: string) => p.page.locator('label', { hasText: new RegExp(`^${label}$`) }).first().click()
const saved = (p: Phone) => p.page.evaluate(() => JSON.parse(localStorage.getItem('cribbage.data.v1')!))

test.describe.configure({ timeout: 500_000 })

for (const [players, scoring, target] of [[3, 'Muggins', 61], [2, 'Points lost', 121]] as const) {
  test(`${players} players against the computer, ${scoring}, ${target}`, { tag: '@long' }, async ({ browser, baseURL }) => {
    const p = await newPhone(browser, 'Solo', baseURL!)
    await p.page.getByText('Play the computer').click()
    await pick(p, `${players} players`); await pick(p, `${target} points`); await pick(p, scoring)
    await p.page.getByRole('button', { name: 'Start game' }).click()
    await playOut(p)
    const scores = await scoresOf(p)
    console.log(scoring, scores, [...p.seen].join(','))
    expect(Math.max(...scores)).toBe(target)
    expect(p.seen.has('muggins')).toBe(scoring === 'Muggins')
    // Pegging scores itself: no claiming step, and the player pressed Done for a go or last card.
    expect(p.seen.has('pegClaim')).toBe(false)
    expect(p.seen.has('Done')).toBe(true)
    const data = await saved(p)
    expect(data.records).toHaveLength(1)
    // Every point this player tapped for must have been counted.
    const deals = data.records[0].history as { hands: ({ available: number; taken: number } | null)[]; crib: { available: number; taken: number } | null; dealer: number; pegMissed: number[]; pegged: number[] }[]
    const short = deals.flatMap((d, i) => [
      ...(d.hands[0] && d.hands[0].available !== d.hands[0].taken ? [`deal ${i + 1} hand ${d.hands[0].taken}/${d.hands[0].available}`] : []),
      ...(d.dealer === 0 && d.crib && d.crib.available !== d.crib.taken ? [`deal ${i + 1} crib ${d.crib.taken}/${d.crib.available}`] : []),
      ...(d.pegMissed.some(Boolean) ? [`deal ${i + 1} pegging missed ${d.pegMissed}`] : [])])
    console.log('missed by the test player:', short.join('; ') || 'nothing', '| taps that failed:', p.missed || 'none')
    expect(short).toEqual([])
    await p.page.screenshot({ path: test.info().outputPath('over.png'), fullPage: true })
    await p.page.getByRole('button', { name: 'Home' }).click()
    if (data.records[0].skunks[0] === 2) {
      // Skunked twice over, by chance, so they are not going home yet.
      await expect(p.page.getByRole('dialog', { name: "Cam and Bert's shop" })).toBeVisible()
    } else {
      await p.page.getByRole('link', { name: /Stats/ }).last().click()
      await expect(p.page.getByText(/1 won, 0 lost|0 won, 1 lost/)).toBeVisible()
    }
    expect(p.errors).toEqual([])
  })
}

test('pass and play with a guest covers private hands', async ({ browser, baseURL }) => {
  const p = await newPhone(browser, 'Owner', baseURL!)
  await p.page.getByText('Same phone').first().click()
  await pick(p, '2 players'); await pick(p, '61 points')
  await p.page.getByText('Choose a player').first().click()
  await p.page.getByLabel('Guest name').fill('Visitor')
  await p.page.getByRole('button', { name: 'Add', exact: true }).click()
  await p.page.getByRole('button', { name: 'Start game' }).click()
  await expect(p.page.locator('.gs').first()).toBeVisible()
  // Look at every frame: a card left flying over the cover for a moment would show a hand to the wrong player.
  await p.page.evaluate(() => {
    const w = window as unknown as { peeks: string[] }
    w.peeks = []
    const look = () => {
      const seen = document.querySelector('.gs-cover') ? [...document.querySelectorAll('[data-card]')] : []
      if (seen.length) w.peeks.push(seen.map(e => `${(e as HTMLElement).dataset.card} in ${e.closest('.gs') ? 'game' : 'flight'}`).join())
      requestAnimationFrame(look)
    }
    look()
  })
  let covers = 0
  const end = Date.now() + 440_000
  while (Date.now() < end && !(await isOver(p))) {
    if (await p.page.locator('.gs-cover').isVisible()) {
      covers++
    }
    if (!(await step(p))) await p.page.waitForTimeout(40)
  }
  const scores = await scoresOf(p)
  console.log('pass and play', scores, 'covers shown', covers)
  expect(Math.max(...scores)).toBe(61)
  expect(covers).toBeGreaterThan(4)
  expect(await p.page.evaluate(() => (window as unknown as { peeks: string[] }).peeks), 'no cards on the cover, in any frame').toEqual([])
  expect((await saved(p)).records).toHaveLength(1)
  expect(p.errors).toEqual([])
})

test('daily hand: throw, ranked results, play it out', { tag: '@long' }, async ({ browser, baseURL }) => {
  const p = await newPhone(browser, 'Daily', baseURL!)
  await p.page.getByRole('link', { name: /Daily/ }).last().click()
  const cards = p.page.locator('button[data-card]')
  await expect(cards).toHaveCount(6)
  await cards.nth(0).click(); await cards.nth(1).click()
  await p.page.getByRole('button', { name: /To (your|opponent)/i }).click()
  await expect(p.page.getByRole('button', { name: /Play it out/ })).toBeVisible()
  await p.page.screenshot({ path: test.info().outputPath('daily.png'), fullPage: true })
  const data = await saved(p)
  expect(Object.values(data.daily)).toHaveLength(1)
  await p.page.getByRole('button', { name: /Play it out/ }).click()
  await playOut(p)
  const after = await saved(p)
  console.log('daily', JSON.stringify(Object.values(after.daily)))
  expect((Object.values(after.daily)[0] as { playedOut: string }).playedOut).toMatch(/won|lost/)
  expect(p.errors).toEqual([])
})

// Four in pairs and six at the table, one person against the computer. The setup screen for these is being rebuilt, so the
// games start from the development gallery's live tables (a 61 point game each, to keep it short).
for (const [f, label] of [['live4p', 'four in pairs'], ['live6', 'six players']] as const)
  test(`a whole game of ${label}, played through the screen`, async ({ page }) => {
    test.skip(!!process.env.BASE_URL, 'uses the development gallery')
    await page.setViewportSize({ width: 390, height: 844 })
    const p: Phone = { page, name: f, errors: [], taps: 0, seen: new Set(), missed: '' }
    page.on('pageerror', e => p.errors.push(String(e)))
    page.on('console', m => { if (m.type() === 'error') p.errors.push(m.text()) })
    await page.goto(`/src/ui/game/gallery.html?f=${f}&short=1&pause=40&fast=1`)
    await expect(page.locator('.gs').first()).toBeVisible()
    await playOut(p)
    const scores = await scoresOf(p)
    console.log(label, scores, [...p.seen].join(','))
    // One score a side: two sides in pairs, six alone.
    expect(scores).toHaveLength(f === 'live4p' ? 2 : 6)
    expect(Math.max(...scores)).toBe(61)
    expect(p.seen.has('discard') && p.seen.has('play') && p.seen.has('count')).toBe(true)
    await page.screenshot({ path: test.info().outputPath(`${f}-over.png`) })
    expect(p.errors).toEqual([])
  })
