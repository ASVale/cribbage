import { expect, type Page } from '@playwright/test'
import { test } from './phones'

/** The picture list: seven people, five animals, four suits, and a locked ? that turns into the Muggins once he is beaten. */
const KEY = 'cribbage.data.v1'
async function seed(page: Page, patch: (d: Record<string, unknown>) => Record<string, unknown>) {
  const d = await page.evaluate(k => JSON.parse(localStorage.getItem(k)!), KEY)
  await page.evaluate(([k, v]) => localStorage.setItem(k, v), [KEY, JSON.stringify({ ...d, ...patch(d) })] as const)
  await page.reload()
}
const saved = (page: Page) => page.evaluate(k => JSON.parse(localStorage.getItem(k)!), KEY)
const labels = (page: Page) => page.locator('.avatar-grid .avatar-choice').evaluateAll(els => els.map(e => e.getAttribute('aria-label')))

test.use({ viewport: { width: 390, height: 780 }, hasTouch: true, isMobile: true })

test('the picture list is short, keeps a picture someone already has, and the ? becomes the Muggins to play as', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', e => errors.push(String(e)))
  await page.goto('./')
  expect(await labels(page)).toEqual([
    'Alex', 'Rachel', 'Jack', 'Adam', 'Simon', 'Helena', 'Richard', 'Fox', 'Owl', 'Bear', 'Cat', 'Penguin', 'Spade', 'Heart', 'Club', 'Diamond',
    'A secret picture. Locked. Beat everyone in Play the family to unlock.',
  ])
  // Pointing at the ? or tapping it says how to unlock it, and chooses nothing.
  const tip = page.locator('.secret-tip')
  await expect(tip).toHaveCount(0)
  const picked = await page.locator('.avatar-choice[aria-pressed="true"]').getAttribute('aria-label')
  await page.locator('.avatar-secret').tap()
  await expect(tip).toHaveText('Locked. Beat everyone in Play the family to unlock.')
  const fits = await tip.locator('span').evaluate(el => { const r = el.getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth && r.top >= 0 })
  expect(fits).toBe(true)
  expect(await page.locator('.avatar-choice[aria-pressed="true"]').getAttribute('aria-label')).toBe(picked)
  await expect.poll(() => tip.evaluate(el => getComputedStyle(el).opacity)).toBe('1')
  await page.waitForTimeout(200)
  await page.screenshot({ path: test.info().outputPath('locked.png'), fullPage: true })
  await expect(tip).toHaveCount(0, { timeout: 6000 })
  await page.screenshot({ path: test.info().outputPath('welcome.png'), fullPage: true })
  await page.locator('input').first().fill('Sam')
  await page.getByRole('button', { name: 'Fox', exact: true }).click()
  await page.locator('button[type=submit]').click()
  await expect(page.getByRole('heading', { name: 'Sam' })).toBeVisible()

  // Somebody who chose a whale before it left the list still has it, is still offered it, and can move on from it.
  await seed(page, d => ({ profile: { ...(d.profile as object), avatar: 'preset:whale' } }))
  await page.goto('./#/profile')
  await expect(page.locator('.avatar svg').first()).toBeVisible()
  await page.getByRole('button', { name: 'Edit' }).click()
  await expect(page.getByRole('button', { name: 'Whale', exact: true })).toHaveAttribute('aria-pressed', 'true')
  expect((await labels(page))[0]).toBe('Whale')
  await page.getByRole('button', { name: 'Owl', exact: true }).click()
  await page.getByRole('button', { name: 'Save', exact: true }).click()
  expect((await saved(page)).profile.avatar).toBe('preset:owl')
  await page.getByRole('button', { name: 'Edit' }).click()
  await expect(page.getByRole('button', { name: 'Whale', exact: true })).toHaveCount(0)
  await expect(page.getByRole('img', { name: /A secret picture/ })).toBeVisible()
  await page.keyboard.press('Escape')

  // Beat the Muggins and he takes the place of the ?, to pick and play as.
  const all = Object.fromEntries(['alex', 'rachel', 'jack', 'adam', 'simon', 'helena', 'richard'].map((id, i) => [id, i + 1]))
  await seed(page, d => ({ family: { ...(d.family as object), beaten: all, boss: 9 } }))
  await page.goto('./#/profile')
  await page.getByRole('button', { name: 'Edit' }).click()
  const list = await labels(page)
  expect(list[list.length - 1]).toBe('The Muggins')
  expect(list.some(l => /secret/.test(l ?? ''))).toBe(false)
  await page.getByRole('button', { name: 'The Muggins', exact: true }).click()
  await page.getByRole('button', { name: 'Save', exact: true }).click()
  expect((await saved(page)).profile.avatar).toBe('preset:themuggins')
  await page.screenshot({ path: test.info().outputPath('as-muggins.png') })
  expect(errors).toEqual([])
})

test('with a mouse the locked words show while pointing at the ?, and they fit a 320 px screen', async ({ browser, baseURL }) => {
  const context = await browser.newContext({ viewport: { width: 320, height: 700 }, baseURL })
  const page = await context.newPage()
  await page.goto('./')
  const tip = page.locator('.secret-tip')
  await page.locator('.avatar-secret').hover()
  await expect(tip).toHaveText('Locked. Beat everyone in Play the family to unlock.')
  const box = await tip.locator('span').evaluate(el => { const r = el.getBoundingClientRect(); return { left: r.left, right: r.right, wide: innerWidth, scroll: document.documentElement.scrollWidth } })
  expect(box.left).toBeGreaterThanOrEqual(0)
  expect(box.right).toBeLessThanOrEqual(box.wide)
  expect(box.scroll).toBeLessThanOrEqual(box.wide)
  await expect.poll(() => tip.evaluate(el => getComputedStyle(el).opacity)).toBe('1')
  await page.waitForTimeout(200)
  await page.screenshot({ path: test.info().outputPath('locked-320.png'), fullPage: true })
  await page.getByRole('button', { name: 'Fox', exact: true }).hover()
  await expect(tip).toHaveCount(0)
  // By keyboard too.
  await page.locator('.avatar-secret').focus()
  await expect(tip).toHaveCount(1)
  await context.close()
})
