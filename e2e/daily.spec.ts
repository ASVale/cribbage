import { expect } from '@playwright/test'
import { test } from './phones'
import { newPhone } from './driver'

test('daily hand: Explain says why the best throw beats yours, and fits a small phone', async ({ browser, baseURL }) => {
  const p = await newPhone(browser, 'Rachel', baseURL!)
  await p.page.setViewportSize({ width: 320, height: 640 })
  // 18 December 2026: ace, ace, four, six, jack, king, with the crib. Throwing the king is second best.
  await p.page.goto('./#/daily/2026-12-18')
  await p.page.getByLabel(/six of spades/i).click()
  await p.page.getByLabel(/king of hearts/i).click()
  await p.page.getByRole('button', { name: /To your crib/ }).click()
  await expect(p.page.getByText('Your throw ranked 2 of 15')).toBeVisible()

  await p.page.getByRole('button', { name: 'Explain' }).click()
  const why = p.page.locator('.why')
  await expect(why).toContainText('very little in it')
  await expect(why).toContainText('his nob cancels out')
  await expect(why).toContainText('A jack can be part of 3 different runs of three and a king only 1')
  await expect(why.getByRole('row', { name: /Hand plus crib/ })).toContainText('11.84')
  await expect(why.getByRole('columnheader', { name: 'Yours' })).toBeVisible()
  expect(await p.page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0)

  // Any other throw can be compared with the best one, and the panel closes again.
  await p.page.getByRole('button', { name: /better than number 5/ }).click()
  await expect(why.getByRole('columnheader', { name: 'Number 5' })).toBeVisible()
  await expect(why).toContainText('gains 3.13 in the hand')
  await p.page.getByRole('button', { name: 'Close the explanation' }).click()
  await expect(why).toHaveCount(0)
  expect(p.errors).toEqual([])
})
