import { expect, type Page } from '@playwright/test'
import { test } from './phones'
import { boardLayout, holeFor, type Tracks } from '../src/ui/board/layout'
import { newPhone } from './driver'

/** Where a score sits on the screen, from the board's own geometry. */
async function hole(page: Page, seat: number, score: number, players: Tracks, target: 121 | 61) {
  const l = boardLayout(target, players, true)
  const p = holeFor(l, seat, score, 0, target)
  const at = { x: 1 - p.y / l.h, y: p.x / l.w }
  const box = (await page.locator('.sb-board').boundingBox())!
  return { x: box.x + at.x * box.width, y: box.y + at.y * box.height }
}

/** Drags with a real touch. The peg is held 46 px above the finger, so the finger ends that much lower. */
async function drag(page: Page, from: { x: number; y: number }, to: { x: number; y: number }, shot?: string) {
  const cdp = await page.context().newCDPSession(page)
  const send = (type: 'touchStart' | 'touchMove' | 'touchEnd', p?: { x: number; y: number }) =>
    cdp.send('Input.dispatchTouchEvent', { type, touchPoints: p ? [p] : [] })
  const end = { x: to.x, y: to.y + 46 }
  await send('touchStart', from)
  // Out to the side first, so a drop close by still counts as a drag.
  for (const p of [{ x: from.x + 30, y: from.y + 60 }, { x: (from.x + end.x) / 2, y: (from.y + end.y) / 2 + 60 }, end]) await send('touchMove', p)
  if (shot) await page.screenshot({ path: shot })
  await send('touchEnd')
  await cdp.detach()
}
const scores = (page: Page) => page.locator('.sb').getAttribute('data-scores')
const type = async (page: Page, name: RegExp, digits: string, total = false) => {
  await page.locator('.sb-player').filter({ hasText: name }).click()
  if (total) await page.locator('label', { hasText: /^Total$/ }).click()
  for (const d of digits) await page.getByRole('button', { name: d, exact: true }).click()
  await page.getByRole('button', { name: total ? 'Set' : 'Peg', exact: true }).click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
}

test('just the board: drag pegs, type points, correct, undo, win', async ({ browser, baseURL }) => {
  const p = await newPhone(browser, 'Owner', baseURL!)
  const { page } = p
  const shot = (n: string) => page.screenshot({ path: test.info().outputPath(`${n}.png`) })
  await page.getByText('Just the board').click()
  await page.getByLabel('Name of player 2').fill('Bob')
  await page.getByRole('group', { name: 'Peg colour of player 2' }).getByRole('button', { name: 'green' }).click()
  await page.locator('label', { hasText: /^61 holes$/ }).click()
  await page.getByRole('radio', { name: 'Ocean' }).check()
  await page.screenshot({ path: test.info().outputPath('setup.png'), fullPage: true })
  await page.getByRole('button', { name: 'Start', exact: true }).click()
  await expect(page.locator('.sb-board')).toBeVisible()

  // Typed points move the pegs, the back one past the front one.
  await type(page, /Owner/, '8'); expect(await scores(page)).toBe('8,0')
  await type(page, /Owner/, '12'); expect(await scores(page)).toBe('20,0')
  await type(page, /Bob/, '5'); expect(await scores(page)).toBe('20,5')
  await page.waitForTimeout(1800)
  await shot('typed')

  // Drag the back peg (on 8) to 24.
  await drag(page, await hole(page, 0, 8, 2, 61), await hole(page, 0, 24, 2, 61), test.info().outputPath('dragging.png'))
  expect(await scores(page)).toBe('24,5')
  // A touch with no movement does nothing.
  const still = await hole(page, 0, 24, 2, 61)
  await page.touchscreen.tap(still.x, still.y)
  expect(await scores(page)).toBe('24,5')
  // A correction, then undo twice.
  await type(page, /Owner/, '22', true); expect(await scores(page)).toBe('22,5')
  await page.getByRole('button', { name: 'Undo' }).click(); expect(await scores(page)).toBe('24,5')
  await page.getByRole('button', { name: 'Undo' }).click(); expect(await scores(page)).toBe('20,5')

  // Survives closing the app.
  await page.reload()
  await expect(page.locator('.sb-board')).toBeVisible()
  expect(await scores(page)).toBe('20,5')
  await page.getByRole('button', { name: 'Home' }).click()
  await page.getByText('Just the board').click()
  await page.getByText('Carry on').click()
  expect(await scores(page)).toBe('20,5')

  // Change the look in the middle of a game: the pegs stay put.
  await page.getByRole('button', { name: 'Customise' }).click()
  await page.getByRole('radio', { name: 'Baked beans' }).check()
  await shot('customise')
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog')).toHaveCount(0)
  expect(await scores(page)).toBe('20,5')

  // Past the end still counts as the last hole.
  await type(page, /Bob/, '60')
  expect(await scores(page)).toBe('20,61')
  await expect(page.getByRole('heading', { name: 'Bob wins' })).toBeVisible()
  await page.waitForTimeout(1200)
  await shot('won')
  await page.getByRole('button', { name: 'Not yet, undo' }).click(); expect(await scores(page)).toBe('20,5')
  await type(page, /Bob/, '56')
  await page.getByRole('button', { name: 'Play again' }).click(); expect(await scores(page)).toBe('0,0')
  // Nothing about it reaches the statistics, and nothing pushed the screen sideways.
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('cribbage.data.v1')!).records.length)).toBe(0)
  expect(await page.evaluate(() => [document.querySelector('.gs')!.scrollLeft, document.documentElement.scrollLeft])).toEqual([0, 0])
  expect(p.errors).toEqual([])
})

test('just the board: three players, 121 holes, every board style', async ({ browser, baseURL }) => {
  const p = await newPhone(browser, 'Owner', baseURL!)
  const { page } = p
  await page.goto(`${baseURL!.replace(/\/$/, '')}/#/board`)
  await page.locator('label', { hasText: /^3$/ }).click()
  await page.getByRole('button', { name: 'Start', exact: true }).click()
  await type(page, /Owner/, '47'); await type(page, /Player 2/, '88'); await type(page, /Player 3/, '31')
  await page.waitForTimeout(2300)
  for (const s of ['Walnut', 'Maple', 'Cherry', 'Slate', 'Ocean', 'Baked beans']) {
    await page.getByRole('button', { name: 'Customise' }).click()
    await page.getByRole('radio', { name: s }).check()
    await page.keyboard.press('Escape')
    await expect(page.getByRole('dialog')).toHaveCount(0)
    await page.screenshot({ path: test.info().outputPath(`${s.replace(' ', '-')}.png`) })
  }
  // The last hole, reached by dragging from the far side of the board.
  await drag(page, await hole(page, 1, 88, 3, 121), await hole(page, 1, 120, 3, 121))
  expect(await scores(page)).toBe('47,120,31')
  expect(p.errors).toEqual([])
})

// A quick flick on a slow phone: the finger moves and lifts before the page has drawn the movement.
test('just the board: a peg lands where the finger lifted, even before it was drawn there', async ({ browser, baseURL }) => {
  const p = await newPhone(browser, 'Owner', baseURL!)
  const { page } = p
  await page.goto(`${baseURL!.replace(/\/$/, '')}/#/board`)
  await page.getByRole('button', { name: 'Start', exact: true }).click()
  await type(page, /Owner/, '20')
  await page.waitForTimeout(1800)
  const [from, half, to] = [await hole(page, 0, 20, 2, 121), await hole(page, 0, 50, 2, 121), await hole(page, 0, 90, 2, 121)]
  await page.locator('.sb-board').evaluate((el, [from, half, to]) => {
    el.setPointerCapture = () => {}
    const fire = (type: string, x: number, y: number) =>
      el.dispatchEvent(new PointerEvent(type, { bubbles: true, pointerId: 7, pointerType: 'touch', isPrimary: true, clientX: x, clientY: y }))
    fire('pointerdown', from.x, from.y)
    fire('pointermove', half.x, half.y + 46)
    fire('pointermove', to.x, to.y + 46)
    fire('pointerup', to.x, to.y + 46)
  }, [from, half, to])
  expect(await scores(page)).toBe('90,0')
  expect(p.errors).toEqual([])
})

/** The peg positions on a board as the page draws them, in hundredths of a percent of the board. */
async function pegSpots(board: ReturnType<Page['locator']>) {
  return board.locator('.peg').evaluateAll(els => els.map(e => {
    const m = /translate\(([-\d.]+)%, ([-\d.]+)%\)/.exec((e as HTMLElement).style.transform)!
    return [Math.round(Number(m[1]) * 100), Math.round(Number(m[2]) * 100)] as [number, number]
  }))
}
const spot = (l: ReturnType<typeof boardLayout>, track: number, score: number, target: 121 | 61) => {
  const p = holeFor(l, track, score, 0, target)
  return [Math.round(p.x / l.w * 10000), Math.round(p.y / l.h * 10000)] as [number, number]
}
const near = (a: [number, number][], b: [number, number][]) => {
  const left = [...b]
  return a.every(x => { const i = left.findIndex(y => Math.abs(x[0] - y[0]) <= 2 && Math.abs(x[1] - y[1]) <= 2); if (i < 0) return false; left.splice(i, 1); return true; }) && !left.length
}

test('boards of four, five and six tracks: pegs in the right holes, nothing sideways, normal and tall', async ({ browser, baseURL }) => {
  const p = await newPhone(browser, 'Owner', baseURL!)
  const { page } = p
  await page.goto(`${baseURL!.replace(/\/$/, '')}/src/ui/game/gallery.html?f=boards&fast=1`)
  const boards = page.locator('button.board')
  await expect(boards).toHaveCount(10)
  // Gallery order after the first five: 4, 5 and 6 tracks, six seats in pairs (three tracks), then 61 holes with six.
  const cases = [
    { at: 5, tracks: 4, target: 121, scores: [88, 120, 91, 14], prev: [80, 116, 85, 10] },
    { at: 6, tracks: 5, target: 121, scores: [88, 120, 91, 14, 57], prev: [80, 116, 85, 10, 50] },
    { at: 7, tracks: 6, target: 121, scores: [88, 120, 91, 14, 57, 103], prev: [80, 116, 85, 10, 50, 99] },
    { at: 8, tracks: 3, target: 121, scores: [88, 120, 91], prev: [80, 116, 85] },
    { at: 9, tracks: 6, target: 61, scores: [12, 30, 44, 8, 51, 23], prev: [6, 28, 40, 2, 48, 20] },
  ] as const
  for (const [vw, vh, tall] of [[320, 568, false], [390, 844, true], [360, 780, true]] as const) {
    await page.setViewportSize({ width: vw, height: vh })
    await page.waitForTimeout(300)
    for (const c of cases) {
      const b = boards.nth(c.at)
      await b.scrollIntoViewIfNeeded()
      const l = boardLayout(c.target, c.tracks as Tracks, tall)
      const want = c.scores.flatMap((s, t) => [spot(l, t, s, c.target), spot(l, t, Math.min(c.prev[t], s), c.target)])
      const got = await pegSpots(b)
      expect(got, `${vw}x${vh} board ${c.at}`).toHaveLength(c.tracks * 2)
      expect(near(got, want), `${vw}x${vh} board ${c.at} pegs ${JSON.stringify(got)} want ${JSON.stringify(want)}`).toBe(true)
      const box = (await b.boundingBox())!
      expect(box.x + box.width).toBeLessThanOrEqual(vw)
      expect(box.height / box.width).toBeCloseTo(l.h / l.w, 2)
    }
    await page.screenshot({ path: test.info().outputPath(`boards-${vw}x${vh}.png`) })
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
  }
  // The zoomed view names everyone on a side, and a pair as one.
  await boards.nth(8).click()
  await expect(page.locator('.board-zoom-player')).toHaveCount(3)
  await expect(page.locator('.board-zoom-name').first()).toHaveText('Sam and Kit')
  await page.screenshot({ path: test.info().outputPath('zoom-pairs.png') })
  await page.keyboard.press('Escape')
  await boards.nth(7).click()
  await expect(page.locator('.board-zoom-player')).toHaveCount(6)
  await page.screenshot({ path: test.info().outputPath('zoom-six.png') })
  expect(p.errors).toEqual([])
})

test('just the board: six players at 320 px, set up, scored and dragged, nothing sideways', async ({ browser, baseURL }) => {
  const p = await newPhone(browser, 'Owner', baseURL!)
  const { page } = p
  await page.setViewportSize({ width: 320, height: 568 })
  const wide = () => page.evaluate(() => [document.documentElement.scrollWidth, document.body.scrollWidth, innerWidth, [...document.querySelectorAll('.page, .gs')].map(e => e.scrollWidth - e.clientWidth)])
  const fits = async () => {
    const [a, b, w, rest] = (await wide()) as [number, number, number, number[]]
    expect(Math.max(a, b)).toBeLessThanOrEqual(w)
    for (const r of rest) expect(r).toBeLessThanOrEqual(0)
  }
  await page.goto(`${baseURL!.replace(/\/$/, '')}/#/board`)
  for (const n of [2, 3, 4, 5, 6]) {
    await page.locator('label', { hasText: new RegExp(`^${n}$`) }).click()
    await expect(page.locator('input[aria-label^="Name of player"]')).toHaveCount(n)
    await fits()
  }
  // Names and pegs: a colour is changed from its disc, and two players never end up with one.
  await page.getByLabel('Name of player 2').fill('Bea')
  await page.getByLabel('Name of player 6').fill('Fay')
  await page.getByRole('button', { name: /Peg colour of player 6/ }).click()
  await page.getByRole('group', { name: 'Peg colour of player 6' }).getByRole('button', { name: 'red' }).click()
  await expect(page.getByRole('button', { name: /Peg colour of player 6: red/ })).toBeVisible()
  await expect(page.getByRole('button', { name: /Peg colour of player 1: (?!red)/ })).toBeVisible()
  await page.screenshot({ path: test.info().outputPath('setup-six.png'), fullPage: true })
  await fits()
  await page.getByRole('button', { name: 'Start', exact: true }).click()
  await expect(page.locator('.sb-board')).toBeVisible()
  await expect(page.locator('.sb-player')).toHaveCount(6)
  for (const b of await page.locator('.sb-player').all()) {
    const box = (await b.boundingBox())!
    expect(box.height).toBeGreaterThanOrEqual(44)
    expect(box.width).toBeGreaterThanOrEqual(44)
    expect(box.x).toBeGreaterThanOrEqual(0)
    expect(box.x + box.width).toBeLessThanOrEqual(320)
  }
  await fits()
  await type(page, /Owner/, '12'); await type(page, /Bea/, '30'); await type(page, /Player 3/, '45')
  await type(page, /Player 4/, '60'); await type(page, /Player 5/, '75'); await type(page, /Fay/, '90')
  expect(await scores(page)).toBe('12,30,45,60,75,90')
  await page.waitForTimeout(2500)
  await page.screenshot({ path: test.info().outputPath('play-six.png') })
  // Drag the sixth track's peg from 90 to 100.
  await drag(page, await hole(page, 5, 90, 6, 121), await hole(page, 5, 100, 6, 121))
  expect(await scores(page)).toBe('12,30,45,60,75,100')
  await fits()
  expect(p.errors).toEqual([])
})

test('just the board: +1 and +2 quick buttons score, undo, and fit a small phone with two to six players', async ({ browser, baseURL }) => {
  const errors: string[] = []
  const shots = process.env.SHOTS
  for (const n of [6, 2, 3, 4, 5]) {
    const p = await newPhone(browser, 'Owner', baseURL!)
    const { page } = p
    await page.setViewportSize({ width: 320, height: 568 })
    await page.goto(`${baseURL!.replace(/\/$/, '')}/#/board`)
    await page.locator('label', { hasText: new RegExp(`^${n}$`) }).click()
    await page.getByRole('button', { name: 'Start', exact: true }).click()
    await expect(page.locator('.sb-board')).toBeVisible()
    const quick = page.locator('.sb-add')
    await expect(quick).toHaveCount(n * 2)
    const zero = Array(n).fill(0)
    expect(await scores(page)).toBe(zero.join())
    // Every button is a finger wide and tall, on the screen, and none sits on another.
    const boxes = await Promise.all((await quick.all()).map(async b => (await b.boundingBox())!))
    const all = [...boxes, ...(await Promise.all((await page.locator('.sb-player').all()).map(async b => (await b.boundingBox())!)))]
    for (const b of boxes) {
      expect(b.width).toBeGreaterThanOrEqual(44)
      expect(b.height).toBeGreaterThanOrEqual(44)
    }
    for (const b of all) {
      expect(b.x).toBeGreaterThanOrEqual(0)
      expect(b.y).toBeGreaterThanOrEqual(0)
      expect(b.x + b.width).toBeLessThanOrEqual(320)
      expect(b.y + b.height).toBeLessThanOrEqual(568)
    }
    for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) {
      const a = all[i], c = all[j]
      const apart = a.x + a.width <= c.x + 0.5 || c.x + c.width <= a.x + 0.5 || a.y + a.height <= c.y + 0.5 || c.y + c.height <= a.y + 0.5
      expect(apart, `buttons ${i} and ${j} overlap at ${n} players`).toBe(true)
    }
    const board = (await page.locator('.sb-board').boundingBox())!
    expect(board.height).toBeGreaterThanOrEqual(200)
    // One tap each: +1 then +2 for the first player, +2 for the last, and Undo takes the last back.
    const first = page.getByRole('button', { name: 'Add 1 for Owner' })
    await first.click()
    expect((await scores(page))!.split(',')[0]).toBe('1')
    await page.getByRole('button', { name: 'Add 2 for Owner' }).click()
    expect((await scores(page))!.split(',')[0]).toBe('3')
    await page.getByRole('button', { name: /^Add 2 for (?!Owner)/ }).last().click()
    const after = (await scores(page))!.split(',').map(Number)
    expect(after[0]).toBe(3)
    expect(after[n - 1]).toBe(2)
    await page.getByRole('button', { name: 'Undo' }).click()
    expect(await scores(page)).toBe([3, ...zero.slice(1)].join())
    await expect(page.getByRole('dialog')).toHaveCount(0)
    // The big button still opens the pad.
    await page.locator('.sb-player').first().click()
    await expect(page.getByRole('dialog')).toHaveCount(1)
    await page.keyboard.press('Escape')
    await expect(page.getByRole('dialog')).toHaveCount(0)
    if (shots) { await page.waitForTimeout(1500); await page.screenshot({ path: `${shots}/quick-${n}.png` }) }
    errors.push(...p.errors)
    await p.page.context().close()
  }
  expect(errors).toEqual([])
})
