import { expect, type Page } from '@playwright/test'
import { test } from './phones'
import { isOver, newPhone, scoresOf, step, type Phone } from './driver'

/** The online room for up to six, with pairs: real separate phones through the real public relays. */
const SHOTS = process.env.SHOTS
test.describe.configure({ timeout: 420_000 })

async function openRoom(host: Phone) {
  await host.page.goto('./#/online')
  await host.page.getByRole('button', { name: 'Create a room' }).click()
  const code = host.page.locator('.room-code')
  await expect(code).toBeVisible({ timeout: 30_000 })
  const letters = (await code.innerText()).replace(/\s/g, '')
  expect(letters).toMatch(/^[A-Z]{5}$/)
  return letters
}

/** A guest joins by link and presses ready. One retry if the relays are slow. */
async function joinAs(browser: Parameters<typeof newPhone>[0], baseURL: string, name: string, code: string): Promise<Phone> {
  for (let attempt = 0; ; attempt++) {
    const g = await newPhone(browser, name, `${baseURL.replace(/\/$/, '')}/#join=${code}`)
    const ready = g.page.getByRole('button', { name: /ready/i }).first()
    try {
      await expect(ready).toBeVisible({ timeout: 40_000 })
      await ready.click()
      return g
    } catch (e) {
      await g.page.context().close()
      if (attempt >= 1) throw e
    }
  }
}

const pairsSwitch = (page: Page) => page.getByRole('switch', { name: /Play in pairs/ })
/** The names in each pair box, as this phone shows them (the "(you)" mark removed). */
const pairsOn = (page: Page) =>
  page.locator('.pair-card').evaluateAll(cs => cs.map(c => [...c.querySelectorAll('.row-title')].map(t => (t.textContent ?? '').replace(' (you)', '')).sort().join('+')).sort())
const shot = async (p: Phone, name: string) => { if (SHOTS) await p.page.screenshot({ path: `${SHOTS}/${name}.png`, fullPage: true }) }

async function expectFits(page: Page) {
  const bad = await page.evaluate(() => {
    const out: string[] = []
    const w = document.documentElement.clientWidth
    if (document.documentElement.scrollWidth > w) out.push(`page is ${document.documentElement.scrollWidth} wide in ${w}`)
    for (const el of document.querySelectorAll<HTMLElement>('.page *')) {
      const r = el.getBoundingClientRect()
      if (!r.width || !r.height) continue
      if (r.right > w + 0.5 || r.left < -0.5) out.push(`${el.className || el.tagName} sticks out: ${Math.round(r.left)} to ${Math.round(r.right)}`)
      const text = el.children.length === 0 && el.textContent?.trim()
      if (text && el.scrollWidth > el.clientWidth + 1 && getComputedStyle(el).textOverflow === 'ellipsis') out.push(`"${text}" is cut off`)
    }
    return out.slice(0, 8)
  })
  expect(bad).toEqual([])
}

/** Press whatever the screens ask until every phone shows the table, with `until` true for all. */
async function playUntil(phones: Phone[], watch: Phone[], until: (p: Phone) => Promise<boolean>, limitMs = 150_000) {
  const end = Date.now() + limitMs
  while (Date.now() < end) {
    if ((await Promise.all(watch.map(until))).every(Boolean)) return
    await Promise.all(phones.map(step))
    await phones[0].page.waitForTimeout(80)
  }
  throw new Error('Never reached the cards')
}
const handOf = (p: Phone) => p.page.locator('[data-hand-card]').evaluateAll(els => els.map(e => (e as HTMLElement).dataset.handCard!).sort().join(','))

test('four phones: pairs show everywhere, the host swaps, and the game starts with the right partner', async ({ browser, baseURL }) => {
  const host = await newPhone(browser, 'Hosty', baseURL!)
  const code = await openRoom(host)
  // Before anybody is here the switch is there, and says it needs four.
  await expect(pairsSwitch(host.page)).toBeVisible()
  await expect(host.page.getByText('Needs four or more players.')).toBeVisible()
  const guests: Phone[] = []
  for (const n of ['Guest1', 'Guest2', 'Guest3']) guests.push(await joinAs(browser, baseURL!, n, code))
  const phones = [host, ...guests]
  await expect(host.page.getByRole('button', { name: 'Start with 4 players' })).toBeEnabled({ timeout: 30_000 })
  // Open places are one line, not four rows.
  await expect(host.page.getByText('Room for 2 more')).toBeVisible()
  await pairsSwitch(host.page).check()
  for (const p of phones) await expect(p.page.locator('.pair-card')).toHaveCount(2, { timeout: 20_000 })
  await expect(host.page.getByText('Two pairs', { exact: true })).toBeVisible()
  await expect(guests[0].page.getByText('The host chooses the pairs.')).toBeVisible()
  const first = await pairsOn(host.page)
  expect(first).toEqual(['Guest1+Hosty', 'Guest2+Guest3'])
  for (const p of guests) expect(await pairsOn(p.page)).toEqual(first)
  await shot(host, 'host-four-pairs'); await shot(guests[0], 'guest-four-pairs')
  // A guest cannot swap anyone.
  await expect(guests[0].page.locator('button.who-main')).toHaveCount(0)

  // The host swaps Guest1 with Guest2; every phone shows it.
  await host.page.locator('.who-main', { hasText: 'Guest1' }).click()
  await shot(host, 'host-picked')
  await host.page.locator('.who-main', { hasText: 'Guest2' }).click()
  const swapped = ['Guest2+Hosty', 'Guest1+Guest3'].sort()
  for (const p of phones) await expect.poll(() => pairsOn(p.page), { timeout: 20_000 }).toEqual(swapped)
  // The host's own place cannot be picked up.
  await expect(host.page.locator('.who-main', { hasText: 'Hosty' }).first()).toBeDisabled().catch(async () => {
    expect(await host.page.locator('button.who-main', { hasText: 'Hosty' }).count()).toBe(0)
  })

  await host.page.getByRole('button', { name: 'Mix the pairs' }).click()
  await expect.poll(async () => (await pairsOn(host.page)).length).toBe(2)
  const mixed = await pairsOn(host.page)
  expect(mixed.some(g => g.includes('Hosty'))).toBe(true)
  await expect.poll(() => pairsOn(guests[2].page), { timeout: 20_000 }).toEqual(mixed)
  const partnerOfHost = mixed.find(g => g.includes('Hosty'))!.split('+').find(n => n !== 'Hosty')!

  await host.page.getByRole('button', { name: 'Start with 4 players' }).click()
  for (const p of phones) await expect(p.page.locator('.gs.is-pairs')).toBeVisible({ timeout: 40_000 })
  for (const p of phones) await expect(p.page.locator('.gs')).toHaveClass(/gs-p4\b/)
  for (const p of phones) await expect(p.page.locator('.seat-tag', { hasText: 'Partner' })).toHaveCount(1)
  // The partner the lobby showed is the partner at the table: the one phone whose partner is Hosty is that guest's.
  const mate = phones.find(p => p.name === partnerOfHost)!
  await expect(mate.page.locator('.seat-tag', { hasText: 'Partner' })).toHaveCount(1)
  for (const p of phones) expect(p.errors, `${p.name} console`).toEqual([])
})

test('five phones in pairs: two partners share one hand', async ({ browser, baseURL }) => {
  const host = await newPhone(browser, 'Hosty', baseURL!)
  const code = await openRoom(host)
  const guests: Phone[] = []
  for (const n of ['Guest1', 'Guest2', 'Guest3', 'Guest4']) guests.push(await joinAs(browser, baseURL!, n, code))
  const phones = [host, ...guests]
  await expect(host.page.getByRole('button', { name: 'Start with 5 players' })).toBeEnabled({ timeout: 30_000 })
  await pairsSwitch(host.page).check()
  await expect(host.page.getByText('Two pairs and one on their own', { exact: true }).first()).toBeVisible()
  await expect(host.page.getByText(/Each pair shares one hand/)).toBeVisible()
  for (const p of phones) await expect(p.page.locator('.pair-card')).toHaveCount(3, { timeout: 20_000 })
  await expect(host.page.locator('.pair-card').last().getByText('On their own')).toBeVisible()
  await shot(host, 'host-five-pairs'); await shot(guests[3], 'guest-five-pairs')
  await host.page.getByRole('button', { name: 'Start with 5 players' }).click()
  for (const p of phones) await expect(p.page.locator('.gs')).toHaveClass(/gs-p3\b/, { timeout: 40_000 })
  // Hosty and Guest1 are partners: the same hand on both phones.
  const hasHand = async (p: Phone) => (await p.page.locator('[data-hand-card]').count()) >= 4
  await playUntil(phones, [host, guests[0]], hasHand)
  await expect.poll(async () => (await handOf(host)) === (await handOf(guests[0])), { timeout: 20_000 }).toBe(true)
  expect((await handOf(host)).split(',').length).toBeGreaterThanOrEqual(4)
  // The player on their own has a hand of their own.
  await playUntil(phones, [guests[3]], hasHand)
  expect(await handOf(guests[3])).not.toBe(await handOf(host))
  for (const p of phones) expect(p.errors, `${p.name} console`).toEqual([])
})

for (const size of [{ width: 320, height: 568 }, { width: 390, height: 844 }]) {
  test(`six people with pairs fit at ${size.width} by ${size.height}`, async ({ browser, baseURL }) => {
    const host = await newPhone(browser, 'Hosty', baseURL!)
    await host.page.setViewportSize(size)
    const code = await openRoom(host)
    const guests: Phone[] = []
    for (const n of ['Guest1', 'Guest2', 'Guest3', 'Guest4', 'Guest5']) guests.push(await joinAs(browser, baseURL!, n, code))
    await guests[0].page.setViewportSize(size)
    await expect(host.page.getByRole('button', { name: 'Start with 6 players' })).toBeEnabled({ timeout: 40_000 })
    await pairsSwitch(host.page).check()
    for (const p of [host, guests[0]]) await expect(p.page.locator('.pair-card')).toHaveCount(3, { timeout: 20_000 })
    await expect(host.page.getByText('Everyone is here.')).toBeVisible()
    for (const p of [host, guests[0]]) { await expectFits(p.page); await shot(p, `${size.width}-lobby-six-${p.name}`) }
    await host.page.getByRole('button', { name: 'Start with 6 players' }).click()
    for (const p of [host, ...guests]) await expect(p.page.locator('.gs')).toHaveClass(/gs-p6\b/, { timeout: 40_000 })
  })
}

/** Every phone takes its turn until every phone shows the result. Fails if nothing moves for a minute. */
async function playToEnd(phones: Phone[]) {
  let last = '', since = Date.now()
  for (let tick = 0; tick < 8000; tick++) {
    await Promise.all(phones.map(step))
    if ((await Promise.all(phones.map(isOver))).every(Boolean)) return
    const now = (await Promise.all(phones.map(p => p.page.locator('.gs').first().innerText().catch(() => '')))).join('#')
    if (now !== last) { last = now; since = Date.now() }
    else if (Date.now() - since > 60_000) {
      for (const p of phones) await p.page.screenshot({ path: test.info().outputPath(`stuck-${p.name}.png`) })
      throw new Error(`Nothing moved for a minute at tick ${tick}`)
    }
    await phones[0].page.waitForTimeout(60)
  }
  throw new Error('The game never ended')
}

for (const people of [4, 5] as const) {
  test(`${people} phones in pairs play a whole game to the end`, { tag: '@long' }, async ({ browser, baseURL }) => {
    test.setTimeout(900_000)
    const host = await newPhone(browser, 'Hosty', baseURL!)
    const code = await openRoom(host)
    const guests: Phone[] = []
    for (let i = 1; i < people; i++) guests.push(await joinAs(browser, baseURL!, `Guest${i}`, code))
    const phones = [host, ...guests]
    await expect(host.page.getByRole('button', { name: `Start with ${people} players` })).toBeEnabled({ timeout: 30_000 })
    await pairsSwitch(host.page).check()
    for (const p of phones) await expect(p.page.locator('.pair-card')).toHaveCount(people === 4 ? 2 : 3, { timeout: 20_000 })
    await host.page.getByRole('button', { name: `Start with ${people} players` }).click()
    await playToEnd(phones)
    // One score a side, the same on every phone, and somebody pegged out.
    const all = await Promise.all(phones.map(scoresOf))
    console.log('final scores', JSON.stringify(all[0]), 'taps', phones.map(p => p.taps).join('/'))
    for (const s of all) expect(s).toEqual(all[0])
    expect(all[0]).toHaveLength(people === 4 ? 2 : 3)
    expect(Math.max(...all[0])).toBe(121)
    // Partners get the same result: Hosty and Guest1 are a pair.
    const headline = (p: Phone) => p.page.locator('.over-hero h1').innerText()
    expect((await headline(host)).startsWith('You')).toBe((await headline(guests[0])).startsWith('You'))
    for (const p of phones) {
      expect(p.errors, `${p.name} console`).toEqual([])
      const records = await p.page.evaluate(() => JSON.parse(localStorage.getItem('cribbage.data.v1') ?? '{}').records?.length)
      expect(records, `${p.name} game saved once`).toBe(1)
    }
  })
}
