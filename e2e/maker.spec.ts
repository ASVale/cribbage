import { expect, type Page } from '@playwright/test'
import { test } from './phones'

const choose = async (page: Page, ...choices: [string, string][]) => {
  for (const [tab, name] of choices) {
    await page.getByRole('tab', { name: tab }).click()
    await page.getByRole('button', { name, exact: true }).click()
  }
}
const open = async (page: Page) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'Or make your own from a photo' }).click()
}
const use = (page: Page) => page.getByRole('button', { name: 'Use this avatar' })
const saved = (page: Page) => page.evaluate(() => JSON.parse(localStorage.getItem('cribbage.data.v1')!).profile.avatar as string)

test.use({ viewport: { width: 390, height: 780 }, hasTouch: true, deviceScaleFactor: 4 })

test('a photo becomes a drawn avatar, on the device only', async ({ page, baseURL }) => {
  const outside: string[] = [], sent: string[] = [], errors: string[] = []
  page.on('request', r => {
    const u = new URL(r.url())
    if (u.protocol.startsWith('http') && u.origin !== new URL(baseURL!).origin) outside.push(r.url())
    if (r.method() !== 'GET') sent.push(r.url())
  })
  page.on('pageerror', e => errors.push(e.message))
  // A drawn face stands in for a photo, so no real person is in this repository.
  await open(page)
  const buffer = await page.locator('.maker-top .avatar').screenshot()
  await choose(page, ['Hair', 'Hair: Afro'], ['Glasses', 'Glasses: Round'], ['Beard', 'Beard: Full beard'])
  await page.locator('input[type=file]').setInputFiles({ name: 'photo.png', mimeType: 'image/png', buffer })
  await expect(page.locator('.maker-photo')).toBeVisible({ timeout: 60_000 })
  await page.getByRole('tab', { name: 'Hair' }).click()
  await expect(page.getByRole('button', { name: 'Hair: Short', exact: true })).toHaveAttribute('aria-pressed', 'true')
  await page.getByRole('tab', { name: 'Beard' }).click()
  await expect(page.getByRole('button', { name: 'Beard: None' })).toHaveAttribute('aria-pressed', 'true')
  await use(page).click()
  await page.locator('#name').fill('Maker')
  await page.getByRole('button', { name: 'Start playing' }).click()
  await expect(page.getByRole('heading', { name: 'Maker' })).toBeVisible()
  expect(await saved(page)).toMatch(/^preset:me1-[0-9a-z]{11}$/)
  await page.waitForTimeout(1500)
  expect([outside, sent, errors]).toEqual([[], [], []])
})

test('no face, a broken file, and making one by hand', async ({ page }) => {
  await open(page)
  const file = page.locator('input[type=file]')
  await file.setInputFiles({ name: 'x.png', mimeType: 'image/png', buffer: await page.locator('.sheet-grip').screenshot() })
  await expect(page.getByRole('alert')).toContainText('No face found', { timeout: 60_000 })
  await file.setInputFiles({ name: 'x.jpg', mimeType: 'image/jpeg', buffer: Buffer.from('not a picture') })
  await expect(page.getByRole('alert')).toContainText('could not be opened')
  await expect(use(page)).toBeInViewport()
  await choose(page, ['Skin', 'Skin: Dark brown'], ['Hair', 'Hair: Long curls'], ['Hair', 'Hair colour: Black'], ['Clothes', 'Colour: Yellow'])
  await page.keyboard.press('Escape')
  await expect(page.locator('.maker')).toHaveCount(0)
  expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(false)
})
