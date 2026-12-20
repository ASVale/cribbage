import { expect } from '@playwright/test'
import { test } from './phones'

/** Every way to shuffle and to cut, run for real in a browser on the development gallery. Needs the dev server, so skipped against a published site. */
test.skip(!!process.env.BASE_URL, 'uses the development gallery')
test.use({ viewport: { width: 390, height: 780 }, hasTouch: true, isMobile: true })

const watch = (page: import('@playwright/test').Page) => {
  const errors: string[] = []
  page.on('pageerror', e => errors.push(String(e)))
  page.on('console', m => { if (m.type() === 'error') errors.push(`${m.text()} ${m.location().url}`) })
  return errors
}

for (const style of ['riffle', 'overhand', 'wash', 'bridge'])
  test(`the ${style} shuffle: one tap, one pass, and the pack is whole again`, async ({ page }) => {
    const errors = watch(page)
    await page.goto(`/src/ui/game/gallery.html?f=shuffle&shuffle=${style}`)
    const deck = page.getByRole('button', { name: 'Shuffle the deck' })
    await deck.click()
    // Part way through, nothing pushes the page sideways.
    await page.waitForTimeout(450)
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
    await page.screenshot({ path: test.info().outputPath(`${style}.png`) })
    await expect(page.locator('[data-done]')).toHaveText('Shuffles finished: 1', { timeout: 6000 })
    // Squared: every card lies flat in the middle, one above another.
    const flat = await deck.locator('.d3-leaf').evaluateAll(els => els.map(e => (e as HTMLElement).style.transform))
    expect(flat).toHaveLength(20)
    // The new deck is ready for the next one.
    for (const t of flat) expect(t).toMatch(/^translate3d\(0px, 0(px)?, [\d.]+px\)/)
    expect(errors).toEqual([])
  })

for (const style of ['straight', 'three', 'running', 'swing'])
  test(`the ${style} cut: hold, slide, let go, and the starter is turned`, async ({ page }) => {
    const errors = watch(page)
    await page.goto(`/src/ui/game/gallery.html?f=cutStarter2&cut=${style}`)
    const row = page.getByRole('button', { name: /^Cut the deck/ })
    const box = (await row.boundingBox())!
    const y = box.y + box.height / 2
    await page.mouse.move(box.x + box.width * .25, y)
    await page.mouse.down()
    await page.mouse.move(box.x + box.width * .55, y, { steps: 4 })
    await page.mouse.up()
    await expect(page.locator('.cut-table.is-cutting')).toHaveCount(1)
    await page.waitForTimeout(450)
    await page.screenshot({ path: test.info().outputPath(`${style}.png`) })
    // The cut is reported only when the pack is whole again.
    await expect(page.locator('.gs')).not.toHaveAttribute('data-phase', 'cutStarter', { timeout: 6000 })
    await expect(page.locator('[data-starter]')).toBeVisible()
    expect(errors).toEqual([])
  })
