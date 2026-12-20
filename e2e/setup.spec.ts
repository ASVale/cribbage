import { expect, type Page } from '@playwright/test'
import { test } from './phones'
import { newPhone } from './driver'

/** The new game screen with two to six players, and with pairs. Screens are saved to SHOTS when it is set. */
const SHOTS = process.env.SHOTS
const SIZES = [{ width: 320, height: 568 }, { width: 390, height: 844 }]

const setPlayers = (page: Page, n: number) => page.locator('label', { hasText: new RegExp(`^${n} players$`) }).first().click()
const pairsSwitch = (page: Page) => page.getByRole('switch', { name: /Play in pairs/ })

/** Nothing sideways, and no text cut off at either end of its box. */
async function expectFits(page: Page) {
  const bad = await page.evaluate(() => {
    const out: string[] = []
    const w = document.documentElement.clientWidth
    if (document.documentElement.scrollWidth > w) out.push(`page is ${document.documentElement.scrollWidth} wide in ${w}`)
    for (const el of document.querySelectorAll<HTMLElement>('.page *')) {
      const r = el.getBoundingClientRect()
      if (!r.width || !r.height) continue
      if (r.right > w + 0.5 || r.left < -0.5) out.push(`${el.className || el.tagName} sticks out: ${Math.round(r.left)} to ${Math.round(r.right)}`)
      const text = el.children.length === 0 && el.textContent?.trim()
      if (text && el.scrollWidth > el.clientWidth + 1 && getComputedStyle(el).textOverflow === 'ellipsis') out.push(`"${text}" is cut off`)
    }
    return out.slice(0, 8)
  })
  expect(bad).toEqual([])
}

async function open(page: Page, mode: 'Play the computer' | 'Same phone') {
  await page.getByText(mode, { exact: true }).first().click()
  await expect(page.getByRole('button', { name: 'Start game' })).toBeVisible()
}
const shot = async (page: Page, name: string) => {
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/${name}.png`, fullPage: true })
}

for (const size of SIZES) {
  test.describe(`${size.width} by ${size.height}`, () => {
    test.describe.configure({ timeout: 180_000 })

    test('computer opponents: sizes, the pairs switch and the layout', async ({ browser, baseURL }) => {
      const p = await newPhone(browser, 'Solo', baseURL!)
      await p.page.setViewportSize(size)
      await open(p.page, 'Play the computer')
      const page = p.page
      const rows = () => page.locator('.who-row')

      await setPlayers(page, 6)
      await expect(rows()).toHaveCount(6)
      await expect(pairsSwitch(page)).toBeVisible()
      await expect(page.getByText('The dealer and the player on their right are dealt four cards')).toBeVisible()
      // Six computer players have six different names.
      const names = await page.locator('.who-row .row-title').allTextContents()
      expect(new Set(names).size).toBe(6)
      await expectFits(page); await shot(page, `${size.width}-six`)

      // The switch comes and goes with the size, and remembers its setting.
      await setPlayers(page, 3)
      await expect(pairsSwitch(page)).toHaveCount(0)
      await setPlayers(page, 4)
      await pairsSwitch(page).check()
      await setPlayers(page, 2)
      await expect(pairsSwitch(page)).toHaveCount(0)
      await setPlayers(page, 4)
      await expect(pairsSwitch(page)).toBeChecked()
      await expect(page.locator('.pair-card')).toHaveCount(2)
      await expectFits(page); await shot(page, `${size.width}-four-pairs`)

      await setPlayers(page, 5)
      await expect(page.locator('.pair-card')).toHaveCount(3)
      await expect(page.getByText('Shares your hand. You play it.')).toBeVisible()
      await expect(page.getByText(/Each pair shares one hand and one score/)).toBeVisible()
      await expectFits(page); await shot(page, `${size.width}-five-pairs`)

      await setPlayers(page, 6)
      await expect(page.locator('.pair-card')).toHaveCount(3)
      await expect(page.locator('.pair-card').first().getByText('Your pair')).toBeVisible()
      await expectFits(page); await shot(page, `${size.width}-six-pairs`)

      // Each computer player's level on its own.
      await page.getByRole('button', { name: 'Set each level on its own' }).click()
      await expect(page.getByRole('radiogroup').or(page.locator('.who-level'))).toHaveCount(5)
      await expectFits(page); await shot(page, `${size.width}-six-pairs-levels`)
      expect(p.errors).toEqual([])
    })

    test('swapping changes the pairs', async ({ browser, baseURL }) => {
      const p = await newPhone(browser, 'Solo', baseURL!)
      await p.page.setViewportSize(size)
      await open(p.page, 'Play the computer')
      const { page } = p
      await setPlayers(page, 4)
      await pairsSwitch(page).check()
      const pairOf = async () => (await page.locator('.pair-card').evaluateAll(cs => cs.map(c => [...c.querySelectorAll('.row-title')].map(t => t.textContent))))
      const before = await pairOf()
      expect(before[0][0]).toBe('Solo')
      // Pick my partner, then a player in the other pair.
      await page.locator('.pair-card').nth(0).locator('.who-main').nth(1).click()
      await expect(page.getByText(/Now tap who .* swaps places with/)).toBeVisible()
      await shot(page, `${size.width}-picked`)
      await page.locator('.pair-card').nth(1).locator('.who-main').nth(0).click()
      const after = await pairOf()
      expect(after[0][1]).toBe(before[1][0])
      expect(after[1][0]).toBe(before[0][1])
      // I cannot be moved out of my own pair.
      await expect(page.locator('.pair-card').nth(0).locator('button.who-main')).toHaveCount(1)
      await page.getByRole('button', { name: 'Mix the pairs' }).click()
      expect((await pairOf())[0][0]).toBe('Solo')
      expect(p.errors).toEqual([])
    })

    for (const [n, pairs, seats] of [[6, false, 6], [4, true, 4], [5, true, 3], [6, true, 6]] as const) {
      test(`${n} against the computer${pairs ? ' in pairs' : ''} starts a game with ${seats} seats`, async ({ browser, baseURL }) => {
        const p = await newPhone(browser, 'Solo', baseURL!)
        await p.page.setViewportSize(size)
        await open(p.page, 'Play the computer')
        const { page } = p
        await setPlayers(page, n)
        if (pairs) await pairsSwitch(page).check()
        await page.getByRole('button', { name: 'Start game' }).click()
        await expect(page.locator('.gs')).toBeVisible({ timeout: 30_000 })
        await expect(page.locator('.gs')).toHaveClass(new RegExp(`gs-p${seats}\\b`))
        await shot(page, `${size.width}-game-${n}${pairs ? 'p' : ''}`)
      })
    }

    test('same phone: six seats, pairs, and a person sits once', async ({ browser, baseURL }) => {
      const p = await newPhone(browser, 'Solo', baseURL!)
      await p.page.setViewportSize(size)
      await open(p.page, 'Same phone')
      const { page } = p
      await setPlayers(page, 6)
      await expect(page.locator('.who-row')).toHaveCount(6)
      await expect(page.getByRole('button', { name: 'Start game' })).toBeDisabled()
      await expectFits(page); await shot(page, `${size.width}-same-six`)
      // Fill the five empty seats with guests.
      for (let i = 1; i < 6; i++) {
        await page.locator('.who-row.open .who-main').first().click()
        await page.getByPlaceholder('Guest name').fill(`Guest${i}`)
        await page.getByRole('button', { name: 'Add', exact: true }).click()
      }
      await expect(page.getByRole('button', { name: 'Start game' })).toBeEnabled()
      await pairsSwitch(page).check()
      await expect(page.locator('.pair-card')).toHaveCount(3)
      await expectFits(page); await shot(page, `${size.width}-same-six-pairs`)
      // Choosing someone who already sits elsewhere swaps them: nobody sits twice.
      await page.locator('.who-edit').nth(1).click()
      await page.getByRole('button', { name: /Solo \(you\)/ }).click()
      const titles = await page.locator('.who-row .row-title').allTextContents()
      expect(new Set(titles).size).toBe(6)
      await page.getByRole('button', { name: 'Start game' }).click()
      await expect(page.locator('.gs')).toHaveClass(/gs-p6\b/, { timeout: 30_000 })
      expect(p.errors).toEqual([])
    })
  })
}
