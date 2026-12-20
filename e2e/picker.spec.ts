import { expect, type Page } from '@playwright/test'
import { test } from './phones'

/** Who somebody is: one of the seven, a picture of their own, or whoever they have beaten. */
const KEY = 'cribbage.data.v1'
async function seed(page: Page, patch: (d: Record<string, unknown>) => Record<string, unknown>) {
  const d = await page.evaluate(k => JSON.parse(localStorage.getItem(k)!), KEY)
  await page.evaluate(([k, v]) => localStorage.setItem(k, v), [KEY, JSON.stringify({ ...d, ...patch(d) })] as const)
  await page.reload()
}
const saved = (page: Page) => page.evaluate(k => JSON.parse(localStorage.getItem(k)!), KEY)
const people = (page: Page) => page.locator('.who-grid .who-pick').evaluateAll(els => els.map(e => e.getAttribute('aria-label') ?? e.textContent))
const FAMILY = ['Alex', 'Rachel', 'Jack', 'Adam', 'Simon', 'Helena', 'Richard']
const SECRET = 'A secret picture. Locked. Beat everyone in Play the family to unlock.'
const pick = (page: Page, name: string) => page.getByRole('button', { name, exact: true })

test.use({ viewport: { width: 390, height: 780 }, hasTouch: true, isMobile: true })

test('a new player picks one of the family and takes their name, and can become somebody else later', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', e => errors.push(String(e)))
  await page.goto('./')
  expect(await people(page)).toEqual([...FAMILY, SECRET])
  await expect(page.locator('#name')).toHaveCount(0)
  // Nobody starts as somebody by accident.
  await page.locator('button[type=submit]').click()
  await expect(page.getByText('Pick somebody first.')).toBeVisible()

  // Pointing at the ? or tapping it says how to unlock it, and chooses nothing.
  const tip = page.locator('.secret-tip')
  await expect(tip).toHaveCount(0)
  await page.locator('.avatar-secret').tap()
  await expect(tip).toHaveText('Locked. Beat everyone in Play the family to unlock.')
  const fits = await tip.locator('span').evaluate(el => { const r = el.getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth && r.top >= 0 })
  expect(fits).toBe(true)
  await expect(page.locator('.who-pick[aria-pressed="true"]')).toHaveCount(0)
  await page.screenshot({ path: test.info().outputPath('locked.png'), fullPage: true })
  await expect(tip).toHaveCount(0, { timeout: 6000 })

  await pick(page, 'Jack').click()
  await expect(pick(page, 'Jack')).toHaveAttribute('aria-pressed', 'true')
  await page.locator('button[type=submit]').click()
  await expect(page.getByRole('heading', { name: 'Jack' })).toBeVisible()
  const first = (await saved(page)).profile
  expect(first).toMatchObject({ name: 'Jack', avatar: 'preset:jack' })

  await page.goto('./#/profile')
  await page.getByRole('button', { name: 'Edit' }).click()
  await pick(page, 'Helena').click()
  await page.getByRole('button', { name: 'Save', exact: true }).click()
  expect((await saved(page)).profile).toEqual({ ...first, name: 'Helena', avatar: 'preset:helena' })

  // Beat the Muggins, and the pair nobody mentions, and they can be picked too.
  const all = Object.fromEntries(FAMILY.map((n, i) => [n.toLowerCase(), i + 1]))
  await seed(page, d => ({ family: { ...(d.family as object), beaten: all, boss: 9 }, skunks: { stunk: null, visits: 1, beaten: 9, smelly: 0, scene: null } }))
  await page.goto('./#/profile')
  await page.getByRole('button', { name: 'Edit' }).click()
  expect(await people(page)).toEqual([...FAMILY, 'The Muggins', 'Cam and Bert'])
  await page.screenshot({ path: test.info().outputPath('everybody.png') })
  await pick(page, 'Cam and Bert').click()
  await page.getByRole('button', { name: 'Save', exact: true }).click()
  expect((await saved(page)).profile).toMatchObject({ name: 'Cam and Bert', avatar: 'preset:camandbert' })
  expect(errors).toEqual([])
})

test('a player from before, with an animal, chooses who they are and keeps everything else', async ({ page }) => {
  await page.goto('./')
  await pick(page, 'Adam').click()
  await page.locator('button[type=submit]').click()
  await expect(page.getByRole('heading', { name: 'Adam' })).toBeVisible()
  await seed(page, d => ({
    profile: { ...(d.profile as object), name: 'Sam', avatar: 'preset:whale' }, badges: { 'first-win': 5 },
    friends: [{ id: 'f1', name: 'Priya', avatar: 'preset:owl', addedAt: 4, daily: {} }],
  }))
  const was = await saved(page)
  await expect(page.getByRole('heading', { name: 'Who are you?' })).toBeVisible()
  await expect(page.getByText('all stay, Sam.')).toBeVisible()
  await expect(page.getByRole('navigation', { name: 'Main' })).toHaveCount(0)
  await page.screenshot({ path: test.info().outputPath('again.png'), fullPage: true })
  await pick(page, 'Simon').click()
  await page.getByRole('button', { name: 'Carry on' }).click()
  await expect(page.getByRole('heading', { name: 'Simon' })).toBeVisible()
  const now = await saved(page)
  expect(now.profile).toEqual({ id: was.profile.id, name: 'Simon', avatar: 'preset:simon' })
  expect(now.friends).toEqual(was.friends)
  expect(now.badges).toEqual(was.badges)
  await page.reload()
  await expect(page.getByRole('heading', { name: 'Simon' })).toBeVisible()
})

test('a seat on the same phone can be one of the family, or somebody with a typed name and their initials', async ({ page }) => {
  await page.goto('./')
  await pick(page, 'Adam').click()
  await page.locator('button[type=submit]').click()
  await page.goto('./#/new/local')
  await page.getByRole('button', { name: /^Seat 2/ }).click()
  await page.getByRole('button', { name: 'Rachel', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Seat 2, Rachel' })).toBeVisible()
  await page.getByRole('button', { name: 'Seat 2, Rachel' }).click()
  await page.getByRole('textbox', { name: 'Guest name' }).fill('Priya')
  await page.getByRole('button', { name: 'Add', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Seat 2, Priya' }).locator('.avatar.initials')).toHaveText('P')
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
  await pick(page, 'Alex').hover()
  await expect(tip).toHaveCount(0)
  // By keyboard too.
  await page.getByRole('img', { name: SECRET }).focus()
  await expect(tip).toHaveCount(1)
  await context.close()
})
