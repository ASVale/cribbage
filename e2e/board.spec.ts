import { expect, test, type Page } from '@playwright/test'
import { boardLayout, holeFor } from '../src/ui/board/layout'
import { newPhone } from './driver'

/** Where a score sits on the screen, from the board's own geometry. */
async function hole(page: Page, seat: number, score: number, players: 2 | 3, target: 121 | 61) {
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
  await page.locator('label', { hasText: /^3 players$/ }).click()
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
