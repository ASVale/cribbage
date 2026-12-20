import { expect, type Page } from '@playwright/test'
import { test } from './phones'
import { isOver, newPhone, step, type Phone } from './driver'

/** Saved games, warnings before replacing them, reloads and the error screen. */

const SAVE = 'cribbage.net.game'
const DATA = 'cribbage.data.v1'
const save = (page: Page) => page.evaluate(k => JSON.parse(localStorage.getItem(k) ?? 'null'), SAVE)
const data = (page: Page) => page.evaluate(k => JSON.parse(localStorage.getItem(k) ?? 'null'), DATA)
const route = (page: Page) => page.evaluate(() => location.hash)

async function startBotGame(p: Phone) {
  await p.page.goto('./#/new/bot')
  await p.page.getByRole('button', { name: 'Start game' }).click()
}
async function leaveGame(p: Phone) {
  await p.page.getByRole('button', { name: 'Game menu' }).click()
  await p.page.getByRole('button', { name: 'Leave game' }).click()
  await p.page.getByRole('button', { name: 'Leave game' }).click()
  await expect(p.page.getByRole('button', { name: /Continue game/ })).toBeVisible()
}

test('a new game warns before replacing an unfinished one, and a saved game can be discarded', async ({ browser, baseURL }) => {
  const p = await newPhone(browser, 'Rae', baseURL!)
  await startBotGame(p)
  await expect(p.page.locator('.gs').first()).toBeVisible()
  await expect.poll(async () => (await save(p.page))?.kind).toBe('local')
  const firstId = (await save(p.page)).state.id
  await leaveGame(p)

  // Starting again asks first; Continue goes back to the same game.
  await startBotGame(p)
  const sheet = p.page.getByRole('dialog', { name: 'Start a new game?' })
  await expect(sheet).toBeVisible()
  await expect(sheet).toContainText('not finished')
  await sheet.getByRole('button', { name: 'Continue that game' }).click()
  await expect(p.page.locator('.gs').first()).toBeVisible()
  expect(await route(p.page)).toBe('#/game')
  expect((await save(p.page)).state.id).toBe(firstId)
  await leaveGame(p)

  // Every start path asks: creating a room too. Closing the sheet changes nothing.
  await p.page.goto('./#/online')
  await p.page.getByRole('button', { name: 'Create a room' }).click()
  await expect(sheet).toBeVisible()
  await sheet.getByRole('button', { name: 'Close' }).click()
  await expect(sheet).toBeHidden()
  expect(await route(p.page)).toBe('#/online')
  expect((await save(p.page)).state.id).toBe(firstId)

  // The daily play-out asks too.
  await p.page.goto('./#/daily')
  const cards = p.page.locator('button[data-card]')
  await cards.nth(0).click(); await cards.nth(1).click()
  await p.page.getByRole('button', { name: /To (your|opponent)/i }).click()
  await p.page.getByRole('button', { name: /Play it out/ }).click()
  await expect(sheet).toBeVisible()
  await p.page.keyboard.press('Escape')

  // Start anyway replaces it.
  await startBotGame(p)
  await sheet.getByRole('button', { name: 'Start anyway' }).click()
  await expect(p.page.locator('.gs').first()).toBeVisible()
  await expect.poll(async () => (await save(p.page))?.state?.id).not.toBe(firstId)
  await leaveGame(p)

  // Discard, with a confirm.
  await p.page.getByRole('button', { name: 'Discard' }).click()
  const confirm = p.page.getByRole('dialog', { name: 'Discard this game?' })
  await confirm.getByRole('button', { name: 'Keep it' }).click()
  await expect(p.page.getByRole('button', { name: /Continue game/ })).toBeVisible()
  await p.page.getByRole('button', { name: 'Discard' }).click()
  await confirm.getByRole('button', { name: 'Discard game' }).click()
  await expect(p.page.getByRole('button', { name: /Continue game/ })).toBeHidden()
  expect(await save(p.page)).toBeNull()

  // Nothing left to lose: no warning.
  await startBotGame(p)
  await expect(p.page.locator('.gs').first()).toBeVisible()
  await expect(sheet).toBeHidden()
  expect(p.errors).toEqual([])
})

test('a guest save for a room that is gone is dropped after Back', async ({ browser, baseURL }) => {
  test.setTimeout(120_000)
  const p = await newPhone(browser, 'Gus', baseURL!)
  await p.page.evaluate(k => localStorage.setItem(k, JSON.stringify({
    v: 1, kind: 'guest', at: Date.now(), code: 'BCDFG', players: ['Nobody', 'Gus'], scores: [40, 50], host: 'someone', stage: 'game',
  })), SAVE)
  await p.page.reload()
  await p.page.getByRole('button', { name: /Continue game/ }).click()
  await expect(p.page.getByText('Could not connect')).toBeVisible({ timeout: 60_000 })
  expect(await save(p.page)).not.toBeNull() // kept until the player gives up
  await p.page.getByRole('button', { name: 'Back' }).click()
  await expect(p.page.getByRole('button', { name: /Continue game/ })).toBeHidden()
  expect(await save(p.page)).toBeNull()
})

test('a daily play-out resumed after a reload still records won or lost', { tag: '@long' }, async ({ browser, baseURL }) => {
  test.setTimeout(320_000)
  const p = await newPhone(browser, 'Dee', baseURL!)
  await p.page.getByRole('link', { name: /Daily/ }).last().click()
  const cards = p.page.locator('button[data-card]')
  await cards.nth(0).click(); await cards.nth(1).click()
  await p.page.getByRole('button', { name: /To (your|opponent)/i }).click()
  await p.page.getByRole('button', { name: /Play it out/ }).click()
  await expect(p.page.locator('.gs').first()).toBeVisible()
  for (let i = 0; i < 6; i++) if (!(await step(p))) await p.page.waitForTimeout(100)
  await p.page.reload()
  await expect(p.page.locator('.gs').first()).toBeVisible()
  const end = Date.now() + 280_000
  while (Date.now() < end && !(await isOver(p))) if (!(await step(p))) await p.page.waitForTimeout(40)
  expect(await isOver(p)).toBe(true)
  const d = await data(p.page)
  const day = Object.values(d.daily)[0] as { playedOut: string | null; playedOn: string; date: string }
  expect(day.playedOut).toMatch(/^(won|lost)$/)
  expect(day.playedOn).toBe(day.date)
  expect(p.errors).toEqual([])
})

test('a screen error shows Reload and Back to home, and keeps saved data', async ({ browser, baseURL }) => {
  const p = await newPhone(browser, 'Eve', baseURL!)
  await startBotGame(p)
  await expect(p.page.locator('.gs').first()).toBeVisible()
  await leaveGame(p)
  const before = await p.page.evaluate(() => ({ ...localStorage }))
  // Make the daily calendar throw while it draws.
  await p.page.evaluate(() => {
    const real = Date.prototype.toLocaleDateString
    ;(window as unknown as { realLDS: typeof real }).realLDS = real
    Date.prototype.toLocaleDateString = function () { throw new Error('test crash') }
  })
  p.errors.length = 0
  await p.page.goto('./#/daily')
  const alert = p.page.getByRole('alert').filter({ hasText: 'Something went wrong' })
  await expect(alert).toBeVisible()
  await expect(alert.getByRole('button', { name: 'Reload' })).toBeVisible()
  await p.page.evaluate(() => { Date.prototype.toLocaleDateString = (window as unknown as { realLDS: () => string }).realLDS })
  await alert.getByRole('button', { name: 'Back to home' }).click()
  await expect(p.page.getByRole('button', { name: /Continue game/ })).toBeVisible()
  expect(await route(p.page)).toBe('#/')
  const after = await p.page.evaluate(() => ({ ...localStorage }))
  expect(after[SAVE]).toBe(before[SAVE])
  expect(after[DATA]).toBe(before[DATA])
  // Reload works too.
  await p.page.evaluate(() => { Date.prototype.toLocaleDateString = function () { throw new Error('test crash') } })
  await p.page.goto('./#/daily')
  await expect(alert).toBeVisible()
  await alert.getByRole('button', { name: 'Reload' }).click()
  await expect(p.page.getByRole('heading', { name: 'Daily hand' })).toBeVisible()
})

test('a saved room comes back after a reload, for host and guest, and Continue goes to the room', async ({ browser, baseURL }) => {
  test.setTimeout(240_000)
  const host = await newPhone(browser, 'Hana', baseURL!)
  await host.page.goto('./#/online')
  await host.page.getByRole('button', { name: 'Create a room' }).click()
  const code = (await host.page.locator('.room-code').getAttribute('aria-label', { timeout: 30_000 }))!.replace(/^Room code /, '').replace(/ /g, '')
  expect(code).toMatch(/^[A-Z]{5}$/)
  await expect(host.page.getByRole('img', { name: `Room code ${code.split('').join(' ')}` })).toBeVisible()

  const guest = await newPhone(browser, 'Gil', baseURL!)
  await guest.page.goto(`./#/join/${code}`)
  await expect(guest.page.getByRole('button', { name: "I'm ready" })).toBeVisible({ timeout: 60_000 })
  await expect(host.page.getByText('Gil', { exact: true })).toBeVisible({ timeout: 30_000 })

  // Joining the same room again continues it, without a warning.
  await guest.page.goto('./#/')
  await guest.page.goto(`./#/join/${code}`)
  await expect(guest.page.getByRole('button', { name: "I'm ready" })).toBeVisible({ timeout: 60_000 })
  await expect(guest.page.getByRole('dialog')).toBeHidden()

  // Reload on the room screen: host and guest both come back to it.
  await host.page.reload()
  await expect(host.page.locator('.room-code')).toHaveAttribute('aria-label', `Room code ${code.split('').join(' ')}`, { timeout: 60_000 })
  await expect(host.page.getByText('Your room')).toBeVisible({ timeout: 60_000 })
  await guest.page.reload()
  await expect(guest.page.getByRole('button', { name: /I'm ready|Not ready yet/ })).toBeVisible({ timeout: 90_000 })
  expect(await route(guest.page)).toBe('#/lobby')

  // Host reloads on the home screen: Continue goes to the room, not a game screen stuck on Connecting.
  await host.page.goto('./#/')
  await host.page.reload()
  await host.page.getByRole('button', { name: /Back to your room/ }).click()
  await expect(host.page.getByText('Your room')).toBeVisible({ timeout: 60_000 })
  expect(await route(host.page)).toBe('#/lobby')
  await expect(host.page.getByText('Gil', { exact: true })).toBeVisible({ timeout: 60_000 })

  // A guest who has not reconnected blocks Start, and the host is told why.
  await guest.page.close()
  await host.page.reload()
  await expect(host.page.getByText('Your room')).toBeVisible({ timeout: 60_000 })
  const start = host.page.getByRole('button', { name: /^Start (game|with \d players)$/ })
  await expect(host.page.getByText('Waiting for Gil to reconnect.')).toBeVisible({ timeout: 60_000 })
  await expect(start).toBeDisabled()
  expect(host.errors).toEqual([])
})
