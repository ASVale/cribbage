import { expect, test } from '@playwright/test'
import { isOver, newPhone, scoresOf, step, type Phone } from './driver'

async function playOut(p: Phone, limitMs = 280_000) {
  const end = Date.now() + limitMs
  while (Date.now() < end) {
    if (await isOver(p)) return
    if (!(await step(p))) await p.page.waitForTimeout(40)
  }
  await p.page.screenshot({ path: test.info().outputPath('stuck.png') })
  throw new Error(`Game did not finish. Last failed tap: ${p.missed}`)
}
const pick = (p: Phone, label: string) => p.page.locator('label', { hasText: new RegExp(`^${label}$`) }).first().click()
const saved = (p: Phone) => p.page.evaluate(() => JSON.parse(localStorage.getItem('cribbage.data.v1')!))

test.describe.configure({ timeout: 320_000 })

for (const [players, scoring, target] of [[3, 'Muggins', 61], [2, 'Points lost', 121]] as const) {
  test(`${players} players against the computer, ${scoring}, ${target}`, async ({ browser, baseURL }) => {
    const p = await newPhone(browser, 'Solo', baseURL!)
    await p.page.getByText('Play the computer').click()
    await pick(p, `${players} players`); await pick(p, `${target} points`); await pick(p, scoring)
    await p.page.getByRole('button', { name: 'Start game' }).click()
    await playOut(p)
    const scores = await scoresOf(p)
    console.log(scoring, scores, [...p.seen].join(','))
    expect(Math.max(...scores)).toBe(target)
    expect(p.seen.has('muggins')).toBe(scoring === 'Muggins')
    const data = await saved(p)
    expect(data.records).toHaveLength(1)
    // Every point this player tapped for must have been counted.
    const deals = data.records[0].history as { hands: ({ available: number; taken: number } | null)[]; crib: { available: number; taken: number } | null; dealer: number; pegMissed: number[] }[]
    const short = deals.flatMap((d, i) => [
      ...(d.hands[0] && d.hands[0].available !== d.hands[0].taken ? [`deal ${i + 1} hand ${d.hands[0].taken}/${d.hands[0].available}`] : []),
      ...(d.dealer === 0 && d.crib && d.crib.available !== d.crib.taken ? [`deal ${i + 1} crib ${d.crib.taken}/${d.crib.available}`] : []),
      ...(d.pegMissed[0] ? [`deal ${i + 1} pegging missed ${d.pegMissed[0]}`] : [])])
    console.log('missed by the test player:', short.join('; ') || 'nothing', '| taps that failed:', p.missed || 'none')
    expect(short).toEqual([])
    await p.page.screenshot({ path: test.info().outputPath('over.png'), fullPage: true })
    await p.page.getByRole('button', { name: 'Home' }).click()
    await p.page.getByRole('link', { name: /Stats/ }).last().click()
    await expect(p.page.getByText(/1 won, 0 lost|0 won, 1 lost/)).toBeVisible()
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
  let covers = 0
  const end = Date.now() + 280_000
  while (Date.now() < end && !(await isOver(p))) {
    if (await p.page.locator('.gs-cover').isVisible()) {
      covers++
      expect(await p.page.locator('[data-card]').count(), 'no cards behind the cover').toBe(0)
    }
    if (!(await step(p))) await p.page.waitForTimeout(40)
  }
  const scores = await scoresOf(p)
  console.log('pass and play', scores, 'covers shown', covers)
  expect(Math.max(...scores)).toBe(61)
  expect(covers).toBeGreaterThan(4)
  expect((await saved(p)).records).toHaveLength(1)
  expect(p.errors).toEqual([])
})

test('daily hand: throw, ranked results, play it out', async ({ browser, baseURL }) => {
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
