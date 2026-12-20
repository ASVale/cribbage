import { expect } from '@playwright/test'
import { test } from './phones'

/** The crib must never be taken for the hand counted before it. On the development gallery, so skipped against a published site. */
test.skip(!!process.env.BASE_URL, 'uses the development gallery')

for (const size of [{ width: 390, height: 780 }, { width: 320, height: 568 }])
  test(`a dealer's hand then crib at ${size.width} px: named, shown apart, and not given up by two taps`, async ({ browser }) => {
    const page = await browser.newPage({ viewport: size, hasTouch: true, isMobile: true })
    const errors: string[] = []
    page.on('pageerror', e => errors.push(String(e)))
    page.on('console', m => { if (m.type() === 'error') errors.push(`${m.text()} ${m.location().url}`) })
    const fits = () => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth
      && [...document.querySelectorAll('.count-steps, .count-tray, .count-cards > *, .bar-actions > *')].every(e => { const r = e.getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth + .5 }))

    // The dealer's own hand, counted: the strip shows where the count is, and the button names the crib as next.
    // pause=50: the computer player also moves on from the counted hand.
    await page.goto('/src/ui/game/gallery.html?f=handDone2&pause=50')
    await expect(page.locator('.count-panel')).toHaveAttribute('data-count', 'hand')
    await expect(page.locator('.count-step')).toHaveText(['Sam', 'You', 'Crib'])
    await expect(page.locator('.count-step[aria-current="step"]')).toHaveText('You')
    expect(await fits()).toBe(true)
    // The button waits a moment after it appears, like every button that moves the game on.
    await page.waitForTimeout(700)
    // It also presses itself after four seconds, which a busy computer may reach before this tap.
    await page.getByRole('button', { name: 'Next: your crib' }).click({ timeout: 4000 }).catch(() => {})

    // The crib: its own tray, label and colour, and an announcement.
    const panel = page.locator('.count-panel[data-count="crib"]')
    await expect(panel).toBeVisible()
    await expect(page.locator('.count-title')).toHaveText('Your crib')
    await expect(page.locator('.count-tray-cap')).toHaveText('Crib')
    await expect(page.locator('.count-flag')).toHaveText('Now your crib')
    await expect(page.locator('.count-step[aria-current="step"]')).toHaveText('Crib')
    const colours = await page.evaluate(() => [getComputedStyle(document.querySelector('.count-tray')!).boxShadow, getComputedStyle(document.querySelector('.count-title')!).color])
    expect(colours[0]).toContain('240, 178, 62')
    expect(colours[1]).toBe('rgb(240, 178, 62)')
    // The cards are still sliding in from the side: that must not push the page sideways. Once they land, all of it fits.
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
    await page.screenshot({ path: test.info().outputPath('crib-arriving.png') })
    await page.waitForTimeout(700)
    await page.screenshot({ path: test.info().outputPath('crib.png') })
    expect(await fits()).toBe(true)

    // Done with nothing scored asks first, and a second tap straight after does nothing.
    const done = page.locator('.bar-done')
    await expect(done).toHaveText('Done')
    await done.click()
    await expect(done).toHaveText('Score nothing')
    await expect(page.locator('.count-hint')).toHaveText('Nothing scored for your crib yet. Tap the cards, then Score. Or tap Score nothing.')
    await done.click()
    await page.waitForTimeout(200)
    await expect(page.locator('.gs')).toHaveAttribute('data-phase', 'count')
    await page.screenshot({ path: test.info().outputPath('asked.png') })
    expect(await fits()).toBe(true)

    // After a pause it is a choice, and it is taken.
    await page.waitForTimeout(1200)
    await done.click()
    await expect(page.locator('.gs')).toHaveAttribute('data-phase', 'reveal')
    await expect(page.getByRole('button', { name: 'Next deal' })).toBeVisible()
    expect(errors).toEqual([])
    await page.close()
  })

test('three players: every hand in turn on the strip, then the crib', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 })
  await page.goto('/src/ui/game/gallery.html?f=crib3')
  await expect(page.locator('.count-step')).toHaveText(['Sam', 'Jo', 'You', 'Crib'])
  await expect(page.locator('.count-step[aria-current="step"]')).toHaveText('Crib')
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
})

test("somebody else's count: the cards of each combination are held up as it is scored", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 })
  // The computer scores a combination every 6 seconds: slower than in a game, so each can be looked at in turn.
  await page.goto('/src/ui/game/gallery.html?f=theirCount2&pause=6000')
  await expect(page.locator('.count-title')).toContainText("Sam's hand")
  const up = page.locator('.count-panel .pc-selected')
  await expect(up).toHaveCount(0)
  // The first combination: its cards rise, and the row it made is marked.
  await expect(page.locator('.tally-row')).toHaveCount(1, { timeout: 15_000 })
  const first = await page.locator('.tally-row .pc').count()
  await expect(up).toHaveCount(first)
  await expect(page.locator('.tally-row.is-fresh')).toHaveCount(1)
  // A card held up is lifted clear of its neighbours, like a card you tapped yourself.
  // (They take a moment to rise, so the height is looked at until they are up.)
  await expect.poll(() => page.evaluate(() => {
    const cards = [...document.querySelectorAll('.count-cards .pc')].map(c => ({ on: c.classList.contains('pc-selected'), top: c.getBoundingClientRect().top }))
    return Math.min(...cards.filter(c => !c.on).map(c => c.top)) - Math.max(...cards.filter(c => c.on).map(c => c.top))
  }), { timeout: 1200 }).toBeGreaterThan(6)
  // The second: the marked row moves on, and only that combination's cards are up.
  await expect(page.locator('.tally-row')).toHaveCount(2, { timeout: 15_000 })
  await expect(page.locator('.tally-row.is-fresh')).toHaveCount(1)
  await expect(page.locator('.tally-row').nth(1)).toHaveClass(/is-fresh/)
  await expect(up).toHaveCount(await page.locator('.tally-row').nth(1).locator('.pc').count())
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
})

/** What the list of scored rows looks like to the person holding the phone. */
const listState = (page: import('@playwright/test').Page) => page.evaluate(() => {
  const list = document.querySelector<HTMLElement>('.count-lists')!
  const panel = document.querySelector<HTMLElement>('.count-panel')!
  const box = list.getBoundingClientRect()
  const bar = document.querySelector('.gs-bar')!.getBoundingClientRect()
  const rows = [...list.querySelectorAll('.tally-row')].map(r => r.getBoundingClientRect())
  return {
    more: list.dataset.more ?? '',
    room: list.clientHeight, holds: list.scrollHeight, top: list.scrollTop,
    panelScrolls: panel.scrollHeight - panel.clientHeight,
    aboveBar: box.bottom <= bar.top + 1,
    rows: rows.length,
    /** Rows that can be read in full where the list stands now. */
    whole: rows.filter(r => r.top >= box.top - 1 && r.bottom <= box.bottom + 1).length,
    sideways: document.documentElement.scrollWidth > innerWidth,
  }
})

// Small and short phones (an iPhone SE with the browser's bars showing is about 375 by 548), and an ordinary one.
for (const size of [{ width: 320, height: 568 }, { width: 375, height: 548 }, { width: 360, height: 640 }, { width: 393, height: 852 }])
  for (const hand of ['fullCount', 'perfectCount'])
    test(`a long list of scored rows at ${size.width} by ${size.height} (${hand}): every row can be scrolled to and read in full`, async ({ browser }) => {
      const page = await browser.newPage({ viewport: size, hasTouch: true, isMobile: true })
      await page.goto(`/src/ui/game/gallery.html?f=${hand}`)
      await expect(page.locator('.tally-row')).toHaveCount(10)
      await expect(page.locator('.count-lists')).toHaveAttribute('data-more', 'down')
      const start = await listState(page)
      // Room for two whole rows at least, clear of the buttons, and the panel itself has no need to scroll.
      expect(start.room).toBeGreaterThanOrEqual(92)
      expect(start.whole).toBeGreaterThanOrEqual(2)
      expect(start.aboveBar).toBe(true)
      expect(start.panelScrolls).toBeLessThanOrEqual(1)
      expect(start.sideways).toBe(false)
      expect(start.holds).toBeGreaterThan(start.room)
      // The cards stay where they are while the list is scrolled.
      const cards = await page.locator('.count-cards').boundingBox()
      // A finger drags the list up, a bit at a time: each row in turn can be read in full.
      const box = (await page.locator('.count-lists').boundingBox())!
      const seen = new Set<number>()
      const note = async () => {
        const whole = await page.evaluate(() => {
          const list = document.querySelector('.count-lists')!.getBoundingClientRect()
          return [...document.querySelectorAll('.count-lists .tally-row')].flatMap((r, i) => {
            const b = r.getBoundingClientRect()
            return b.top >= list.top - 1 && b.bottom <= list.bottom + 1 ? [i] : []
          })
        })
        whole.forEach(i => seen.add(i))
      }
      await note()
      const client = await page.context().newCDPSession(page)
      const x = box.x + box.width / 2, from = box.y + box.height - 12
      // The list counts as at its end from 2 px away, so one more drag after that takes it all the way.
      for (let i = 0, atEnd = false; i < 60 && !atEnd; i++) {
        atEnd = (await listState(page)).more === 'up'
        await client.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y: from }] })
        for (let k = 1; k <= 6; k++) await client.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y: from - k * 6 }] })
        // The finger rests before it lifts, so the list stops where it was put and does not coast on.
        await page.waitForTimeout(120)
        await client.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
        await page.waitForTimeout(120)
        await note()
      }
      const end = await listState(page)
      expect(end.more).toBe('up')
      expect(end.top).toBeGreaterThan(0)
      expect([...seen].sort((a, b) => a - b)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9])
      expect(await page.locator('.count-cards').boundingBox()).toEqual(cards)
      await page.screenshot({ path: test.info().outputPath('scrolled.png') })
      await page.close()
    })

for (const size of [{ width: 320, height: 568 }, { width: 375, height: 548 }, { width: 393, height: 852 }])
  test(`a short list at ${size.width} by ${size.height}: all of it shows and nothing scrolls`, async ({ browser }) => {
    const page = await browser.newPage({ viewport: size, hasTouch: true, isMobile: true })
    await page.goto('/src/ui/game/gallery.html?f=count2')
    await expect(page.locator('.tally-row')).toHaveCount(2)
    await page.waitForTimeout(400)
    const s = await listState(page)
    expect(s.more).toBe('')
    expect(s.holds).toBeLessThanOrEqual(s.room)
    expect(s.whole).toBe(2)
    expect(s.panelScrolls).toBeLessThanOrEqual(1)
    expect(s.aboveBar).toBe(true)
    await page.close()
  })

test('on a short screen a row somebody else has just scored is brought into view', async ({ browser }) => {
  const page = await browser.newPage({ viewport: { width: 375, height: 548 }, hasTouch: true, isMobile: true })
  await page.goto('/src/ui/game/gallery.html?f=theirCount2&pause=700')
  // Two rows fit. As the third and later ones are scored, the newest is the one in view, whole.
  for (const n of [3, 4]) {
    await expect(page.locator('.tally-row')).toHaveCount(n, { timeout: 8000 })
    await expect.poll(() => page.evaluate(() => {
      const list = document.querySelector('.count-lists')!.getBoundingClientRect()
      const last = [...document.querySelectorAll('.count-lists .tally-row')].pop()!.getBoundingClientRect()
      return last.top >= list.top - 1 && last.bottom <= list.bottom + 1
    }), { timeout: 2000 }).toBe(true)
    if ((await page.locator('.gs').getAttribute('data-phase')) !== 'count') break
  }
  await page.close()
})

test('with the setting on box, the crib count and its tray say box', async ({ browser }) => {
  const page = await browser.newPage({ viewport: { width: 390, height: 780 }, hasTouch: true, isMobile: true })
  await page.goto('/src/ui/game/gallery.html?f=crib2&crib=box')
  await expect(page.locator('.count-panel[data-count="crib"]')).toBeVisible()
  await expect(page.locator('.count-title')).toHaveText('Your box')
  await expect(page.locator('.count-tray-cap')).toHaveText('Box')
  await expect(page.locator('.count-step').last()).toHaveText('Box')
  expect(await page.locator('.count-panel').innerText()).not.toMatch(/crib/i)
  await page.close()
})
