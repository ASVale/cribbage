import { expect, test, type Page } from '@playwright/test'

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
    'A secret picture. Not yours yet.',
  ])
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
  expect(list).not.toContain('A secret picture. Not yours yet.')
  await page.getByRole('button', { name: 'The Muggins', exact: true }).click()
  await page.getByRole('button', { name: 'Save', exact: true }).click()
  expect((await saved(page)).profile.avatar).toBe('preset:themuggins')
  await page.screenshot({ path: test.info().outputPath('as-muggins.png') })
  expect(errors).toEqual([])
})
