import { expect, test } from '@playwright/test'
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
