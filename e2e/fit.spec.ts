import { expect } from '@playwright/test'
import { test } from './phones'
import { newPhone } from './driver'

const KEY = 'cribbage.data.v1'

/** The newer screens on the narrowest phone still in use: nothing may run off the side. */
test('family, badges, looks, trophy and best hand fit a 320 px phone', async ({ browser, baseURL }) => {
  const p = await newPhone(browser, 'Bartholomew the Long', baseURL!)
  const { page } = p
  await page.setViewportSize({ width: 320, height: 568 })
  const all = { alex: 1, rachel: 1, jack: 1, adam: 1, simon: 1, helena: 1, richard: 1 }
  await page.evaluate(([k, beaten]) => {
    const d = JSON.parse(localStorage.getItem(k as string)!)
    const other = { id: 'guest-1', name: 'Maximilian the Other', avatar: 'preset:owl', kind: 'human' }
    const now = Date.now()
    d.family = { beaten, boss: 5 }
    d.records = [0, 1, 2].map(i => ({
      id: `s${i}`, mode: 'local', startedAt: now - 900_000 - i * 60_000, endedAt: now - i * 60_000, config: { players: 2, target: 121, scoring: 'warn' },
      seats: [{ ...d.profile, kind: 'human' }, other], mySeat: 0, scores: [121, 96], winner: 0, skunks: [0, 0],
      history: [{
        dealer: 1, dealt: [[4, 17, 30, 49, 23, 7], [0, 1, 2, 3, 13, 14]], thrown: [[23, 7], [13, 14]], cribExtra: null, starter: 43,
        pegged: [3, 2], pegMissed: [0, 0], heels: false, hands: [{ available: 29, taken: 29 }, { available: 4, taken: 4 }],
        crib: { available: 6, taken: 6 }, muggins: [0, 0], scoresAfter: [35, 12],
      }],
    }))
    localStorage.setItem(k as string, JSON.stringify(d))
  }, [KEY, all] as const)
  await page.reload()

  for (const route of ['', 'new/family', 'badges', 'league', 'friends', 'profile', 'history/s0']) {
    await page.goto(`${baseURL!}#/${route}`)
    await page.waitForTimeout(500)
    const wide = await page.evaluate(() => {
      const limit = document.documentElement.clientWidth
      const over = [...document.querySelectorAll<HTMLElement>('#root *')].filter(e => {
        const r = e.getBoundingClientRect()
        return r.width > 0 && (r.right > limit + 1 || r.left < -1) && getComputedStyle(e).position !== 'fixed'
      }).map(e => `${e.tagName.toLowerCase()}.${String(e.className).slice(0, 40)}`)
      return { scroll: document.documentElement.scrollWidth - limit, over: over.slice(0, 5) }
    })
    await page.screenshot({ path: test.info().outputPath(`${route.replace('/', '-') || 'home'}.png`), fullPage: true })
    expect({ route, ...wide }).toEqual({ route, scroll: 0, over: [] })
  }
  expect(p.errors).toEqual([])
})

/** Every game screen for four to six players, and for pairs, on the smallest phone and a usual one. On the development gallery. */
const TABLES = [
  'cut4p', 'cut6', 'cut5p', 'discard4p', 'discard5', 'discard6', 'discard6p', 'discard6pZero', 'discard5p',
  'play4', 'play4p', 'play5', 'play5p', 'play6', 'play6p', 'count6', 'count6p', 'crib4p', 'count5p', 'muggins6p',
  'lost6', 'pass4p', 'pass5p', 'over4p', 'over4pSkunk', 'over5p', 'over6', 'over6p', 'over6pSkunk',
]
for (const [w, h] of [[320, 568], [390, 844]] as const)
  test(`four to six at the table, and pairs, fit ${w} by ${h}: nothing off the side, no name cut short`, async ({ browser, baseURL }) => {
    test.skip(!!process.env.BASE_URL, 'uses the development gallery')
    test.setTimeout(240_000)
    const page = await browser.newPage({ baseURL, viewport: { width: w, height: h }, hasTouch: true, isMobile: true })
    const errors: string[] = []
    page.on('pageerror', e => errors.push(String(e)))
    const bad: unknown[] = []
    for (const f of TABLES) {
      await page.goto(`/src/ui/game/gallery.html?f=${f}`)
      await expect(page.locator('.gs').first()).toBeVisible()
      // The result screen waits for its last words; the rest settle at once.
      await page.waitForTimeout(f.startsWith('over') ? 1500 : 700)
      const found = await page.evaluate(() => {
        const limit = document.documentElement.clientWidth
        const off = [...document.querySelectorAll<HTMLElement>('#root *')].filter(e => {
          if (e.closest('svg, .moment, .skunk-walk, .d3-scene, .cut-table')) return false
          const r = e.getBoundingClientRect()
          return r.width > 0 && (r.right > limit + 1 || r.left < -1)
        }).map(e => `${e.tagName.toLowerCase()}.${String(e.className).slice(0, 30)}`)
        const cut = [...document.querySelectorAll<HTMLElement>('.seat-name, .me-name, .bar-main, .count-step > span, .cut-who, .table-label, .count-title-text, .side-score, .over-names, .stats-who > span, .pile-last')]
          .filter(e => e.scrollWidth > e.clientWidth + 1).map(e => `${e.className}: ${e.textContent}`)
        const scroll = (document.querySelector('.gs:not(.gs-over)')?.scrollWidth ?? 0) > limit + 1 || document.documentElement.scrollWidth > limit + 1
        return { off: off.slice(0, 4), cut, scroll }
      })
      if (found.off.length || found.cut.length || found.scroll) bad.push({ f, ...found })
      await page.screenshot({ path: test.info().outputPath(`${f}-${w}.png`) })
    }
    expect(bad).toEqual([])
    expect(errors).toEqual([])
  })
