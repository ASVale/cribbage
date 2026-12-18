import { expect, test } from '@playwright/test'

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
    await page.getByRole('button', { name: 'Next: your crib' }).click()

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
