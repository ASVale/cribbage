import { expect, type Page } from '@playwright/test'
import { test } from './phones'
import { newPhone } from './driver'

/**
 * A tablet on its side (`ui/wide.ts`): the board stands on end down the left, the table fills the rest, and the menus
 * have a rail of tabs on the left. A phone, a phone on its side and a tablet held upright keep the phone layout.
 */

/** The smallest screen that gets the wide layout, then iPads on their side: an older one in Safari with its bars showing, an 11 inch one, and the 12.9 inch one. */
const TABLETS = [[900, 560], [1024, 672], [1180, 820], [1366, 1024]] as const

const GAME = [
  'cut2', 'cutStarter2', 'pass2', 'discard2', 'play2', 'play3', 'count2', 'fullCount', 'over2',
  'cut4p', 'cut6', 'cut5p', 'discard4p', 'discard5', 'discard6', 'discard6p', 'discard5p',
  'play4', 'play4p', 'play5', 'play5p', 'play6', 'play6p', 'count6', 'count6p', 'crib4p', 'count5p', 'muggins6p',
  'pass4p', 'pass5p', 'over4p', 'over6', 'over6p', 'over6pSkunk',
]

/** What is wrong with the game screen now on show: nothing, when it is laid out for a tablet on its side and all of it can be seen. */
const faults = (page: Page) => page.evaluate(() => {
  const out: string[] = []
  const box = (e: Element) => e.getBoundingClientRect()
  const name = (e: Element) => `${e.tagName.toLowerCase()}.${String(e.className).slice(0, 30)}`
  const w = document.documentElement.clientWidth, h = document.documentElement.clientHeight
  if (!document.documentElement.classList.contains('wide')) out.push('not laid out wide')
  for (const e of document.querySelectorAll<HTMLElement>('#root *')) {
    if (e.closest('svg, .moment, .skunk-walk, .d3-scene, .cut-table')) continue
    const r = box(e)
    if (r.width > 0 && (r.right > w + 1 || r.left < -1)) { out.push(`off the side: ${name(e)}`); break }
  }
  if (document.documentElement.scrollWidth > w + 1) out.push('the page scrolls sideways')
  for (const e of document.querySelectorAll<HTMLElement>('.seat-name, .me-name, .bar-main, .count-step > span, .cut-who, .table-label, .count-title-text, .side-score, .over-names, .pile-last'))
    if (e.scrollWidth > e.clientWidth + 1) out.push(`cut short: ${e.className}: ${e.textContent}`)
  const playing = document.querySelector('.gs[data-phase]')
  if (!playing) return out
  // The board stands on end, all of it on the screen, with the table beside it and not under it.
  const board = document.querySelector('.gs-board .board'), mid = document.querySelector('.gs-mid'), bar = document.querySelector('.gs-bar')
  if (!board || !mid || !bar) return [...out, 'no board, table or bar']
  const b = box(board), m = box(mid)
  if (b.height <= b.width) out.push('the board lies flat')
  if (b.top < -1 || b.bottom > h + 1 || b.left < -1) out.push('the board runs off the screen')
  if (m.left < b.right - 1) out.push('the table is under the board')
  if (box(bar).bottom > h + 1) out.push('the bar is off the bottom')
  // Nothing on the felt reaches under the bar.
  for (const e of mid.querySelectorAll('.cut-seat, .count-cards, .count-hint, .pile, .gs-hand .pc, .table-deck, .table-crib'))
    if (box(e).bottom > m.bottom + 1) out.push(`under the bar: ${name(e)}`)
  // The words over the pile clear the count.
  const prompt = document.querySelector('.table-prompt'), count = document.querySelector('.count-badge')
  if (prompt && count && box(prompt).bottom > box(count).top + 1) out.push('the prompt covers the count')
  // The list of what has been scored has room for a whole row.
  const list = document.querySelector<HTMLElement>('.count-lists'), row = list?.querySelector<HTMLElement>('.tally-row')
  if (list && row && list.clientHeight < row.offsetHeight) out.push(`the list has ${list.clientHeight} px for a row of ${row.offsetHeight}`)
  return out
})

for (const [w, h] of TABLETS)
  test(`the game fits a tablet on its side, ${w} by ${h}: board on end, nothing off the side or under the bar`, async ({ browser, baseURL }) => {
    test.skip(!!process.env.BASE_URL, 'uses the development gallery')
    test.setTimeout(240_000)
    const page = await browser.newPage({ baseURL, viewport: { width: w, height: h }, hasTouch: true })
    const errors: string[] = []
    page.on('pageerror', e => errors.push(String(e)))
    const bad: unknown[] = []
    for (const f of GAME) {
      await page.goto(`/src/ui/game/gallery.html?f=${f}&stay=1`)
      await expect(page.locator('.gs').first()).toBeVisible()
      await page.waitForTimeout(f.startsWith('over') ? 1500 : 700)
      const found = await faults(page)
      if (found.length) bad.push({ f, found })
      await page.screenshot({ path: test.info().outputPath(`${f}-${w}.png`) })
    }
    expect(bad).toEqual([])
    expect(errors).toEqual([])
  })

test('turning a tablet changes the layout both ways, and a phone on its side keeps the phone layout', async ({ browser, baseURL }) => {
  test.skip(!!process.env.BASE_URL, 'uses the development gallery')
  const page = await browser.newPage({ baseURL, viewport: { width: 820, height: 1180 }, hasTouch: true })
  await page.goto('/src/ui/game/gallery.html?f=play2')
  const board = page.locator('.gs-board .board')
  await expect(board).toBeVisible()
  const shape = async () => {
    const b = (await board.boundingBox())!
    return { wide: await page.evaluate(() => document.documentElement.classList.contains('wide')), upright: b.height > b.width, column: (await page.locator('.gs').boundingBox())!.width }
  }
  // Held upright: the phone layout in a column, as before.
  expect(await shape()).toEqual({ wide: false, upright: false, column: 480 })
  await page.setViewportSize({ width: 1180, height: 820 })
  await expect.poll(shape).toEqual({ wide: true, upright: true, column: 1180 })
  expect(await faults(page)).toEqual([])
  await page.setViewportSize({ width: 820, height: 1180 })
  await expect.poll(shape).toEqual({ wide: false, upright: false, column: 480 })
  // A phone on its side is too short for the wide layout.
  await page.setViewportSize({ width: 844, height: 390 })
  await expect.poll(async () => (await shape()).wide).toBe(false)
})

test('the menus fit a tablet on its side: tabs down the left, nothing off the side', async ({ browser, baseURL }) => {
  const p = await newPhone(browser, 'Bartholomew the Long', baseURL!)
  const { page } = p
  await page.setViewportSize({ width: 1180, height: 820 })
  for (const route of ['', 'daily', 'friends', 'stats', 'profile', 'new/bot', 'new/local', 'new/family', 'online', 'board', 'badges', 'league', 'rules', 'install']) {
    await page.goto(`${baseURL!}#/${route}`)
    await page.waitForTimeout(500)
    const found = await page.evaluate(() => {
      const limit = document.documentElement.clientWidth
      const over = [...document.querySelectorAll<HTMLElement>('#root *')].filter(e => {
        const r = e.getBoundingClientRect()
        return r.width > 0 && (r.right > limit + 1 || r.left < -1)
      }).map(e => `${e.tagName.toLowerCase()}.${String(e.className).slice(0, 40)}`)
      const tabs = document.querySelector('.tabs')?.getBoundingClientRect()
      const page = document.querySelector('.page')?.getBoundingClientRect()
      return {
        wide: document.documentElement.classList.contains('wide'), scroll: document.documentElement.scrollWidth - limit, over: over.slice(0, 5),
        // Where there are tabs they stand in a rail on the left, and the page starts to the right of them.
        rail: !tabs || (tabs.left === 0 && tabs.height > tabs.width && !!page && page.left >= tabs.right - 1),
      }
    })
    await page.screenshot({ path: test.info().outputPath(`${route.replace('/', '-') || 'home'}.png`) })
    expect({ route, ...found }).toEqual({ route, wide: true, scroll: 0, over: [], rail: true })
  }
  expect(p.errors).toEqual([])
})
