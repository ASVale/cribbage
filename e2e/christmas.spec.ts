import { expect, type Page } from '@playwright/test'
import { test } from './phones'
import { JOKES } from '../src/ui/game/jokes'
import { HELLO_LINES } from '../src/ui/game/voices'
import { isOver, newPhone, step, type Phone } from './driver'

/**
 * Christmas: the look, the Cup, crackers, snow and sprouts, Father Christmas and the twelve days.
 * Every other test is pinned to a summer day in playwright.config.ts. These set a December date of their own.
 */
const KEY = 'cribbage.data.v1'
const on = (page: Page, date: string) => page.addInitScript(d => localStorage.setItem('cribbage.clock', d), date)
async function join(page: Page, name = 'Sam') {
  await page.goto('./')
  await page.locator('input').first().fill(name)
  await page.locator('button[type=submit]').click()
  await expect(page.getByRole('heading', { name })).toBeVisible()
}
/** Changes what is saved on the phone, then opens the app again so it reads it. */
async function seed(page: Page, patch: (d: Record<string, unknown>) => Record<string, unknown>) {
  const d = await page.evaluate(k => JSON.parse(localStorage.getItem(k)!), KEY)
  await page.evaluate(([k, v]) => localStorage.setItem(k, v), [KEY, JSON.stringify({ ...d, ...patch(d) })] as const)
  await page.reload()
}
const shot = (page: Page, name: string, fullPage = false) => page.screenshot({ path: test.info().outputPath(`${name}.png`), fullPage })
const watch = (page: Page) => {
  const errors: string[] = []
  page.on('pageerror', e => errors.push(String(e)))
  page.on('console', m => { if (m.type() === 'error' && !/WebSocket|ERR_|Failed to load resource/.test(m.text())) errors.push(m.text()) })
  return errors
}

test.use({ viewport: { width: 390, height: 780 }, hasTouch: true, isMobile: true })

test('in summer nothing is Christmassy, also on a phone the tests make themselves', async ({ browser, baseURL }) => {
  const { page, errors } = await newPhone(browser, 'Sam', baseURL!)
  await expect(page.getByRole('heading', { name: 'Sam' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Christmas' })).toHaveCount(0)
  await expect(page.locator('.snow')).toHaveCount(0)
  await expect(page.getByText('Family cup')).toBeVisible()
  await page.getByText('Play the family').click()
  await expect(page.getByRole('button', { name: 'Jack', exact: true })).toBeVisible()
  await expect(page.getByRole('button', { name: /Father Christmas/ })).toHaveCount(0)
  await page.goto(baseURL! + '#/profile')
  await expect(page.getByText('Sound')).toBeVisible()
  await expect(page.getByRole('switch', { name: /Christmas/ })).toHaveCount(0)
  await page.goto(baseURL! + '#/cup')
  await expect(page.getByRole('heading', { name: 'Family cup' })).toBeVisible()
  expect(errors).toEqual([])
  await page.context().close()
})

test('in December Home has snow and a Christmas section, and one switch turns it all off', async ({ page }) => {
  const errors = watch(page)
  await on(page, '2026-12-18')
  await join(page)
  await expect(page.getByRole('heading', { name: 'Christmas', exact: true })).toBeVisible()
  await expect(page.locator('.snow i')).toHaveCount(14)
  await expect(page.getByText('Christmas Cup')).toBeVisible()
  await expect(page.getByText('Starts on Christmas Day.')).toBeVisible()
  await expect(page.getByText('Family cup')).toHaveCount(0)
  // Nothing runs off the side of the phone.
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390)
  await shot(page, 'home', true)

  await page.getByRole('link', { name: 'Profile', exact: true }).click()
  const xmas = page.getByRole('switch', { name: /^Christmas/ })
  await expect(xmas).toBeChecked()
  await shot(page, 'profile', true)
  await xmas.uncheck()
  await page.getByRole('link', { name: 'Home', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Christmas', exact: true })).toHaveCount(0)
  await expect(page.locator('.snow')).toHaveCount(0)
  await expect(page.getByText('Family cup')).toBeVisible()
  // The choice is kept.
  await page.reload()
  await expect(page.getByText('Family cup')).toBeVisible()
  expect(errors).toEqual([])
})

test('at Christmas only the people wear a hat, and a locked ? stands where the secret picture will be', async ({ page }) => {
  const errors = watch(page)
  await on(page, '2026-12-18')
  await page.goto('./')
  const hatOn = (name: string) => page.getByRole('button', { name, exact: true }).locator('path[fill="#d42b2b"]')
  // All seven wear a red hat that fits. Alex's hat of beans comes off first.
  for (const name of ['Alex', 'Rachel', 'Jack', 'Adam', 'Simon', 'Helena', 'Richard']) await expect(hatOn(name)).toHaveCount(1)
  await expect(page.getByRole('button', { name: 'Alex', exact: true }).locator('path[fill="#f0964a"]')).toHaveCount(0)
  for (const name of ['Fox', 'Owl', 'Spade', 'Diamond']) {
    await expect(page.getByRole('button', { name, exact: true })).toBeVisible()
    await expect(hatOn(name)).toHaveCount(0)
  }
  // The hat is the size of the head, not of the whole picture.
  const size = await page.getByRole('button', { name: 'Rachel', exact: true }).evaluate(el => {
    const hat = el.querySelector('path[fill="#d42b2b"]')!.getBoundingClientRect(), all = el.getBoundingClientRect()
    return hat.width / all.width
  })
  expect(size).toBeGreaterThan(0.4)
  expect(size).toBeLessThan(0.62)

  // Somebody is hiding: a ? that is not a button and chooses nothing.
  const secret = page.getByRole('img', { name: /A secret picture/ })
  await expect(secret).toHaveText('?')
  await expect(page.locator('button.avatar-secret')).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'The Muggins' })).toHaveCount(0)
  const before = await page.locator('.avatar-choice[aria-pressed="true"]').getAttribute('aria-label')
  await secret.click({ force: true })
  expect(await page.locator('.avatar-choice[aria-pressed="true"]').getAttribute('aria-label')).toBe(before)
  await shot(page, 'welcome-december', true)
  expect(errors).toEqual([])
})

test('the Muggins swaps his own hat for a Santa hat at Christmas, and has it back in summer', async ({ page }) => {
  const errors = watch(page)
  const own = 'path[fill="#3b4459"]', santa = 'path[fill="#d42b2b"]'
  const all = Object.fromEntries(['alex', 'rachel', 'jack', 'adam', 'simon', 'helena', 'richard'].map((id, i) => [id, i + 1]))
  await on(page, '2026-12-18')
  await join(page)
  await seed(page, d => ({ family: { ...(d.family as object), beaten: all, boss: 9 }, profile: { ...(d.profile as object), avatar: 'preset:themuggins' } }))
  // As the player's own picture.
  await page.goto('./#/profile')
  const mine = page.locator('.avatar').first()
  await expect(mine.locator(santa)).toHaveCount(1)
  await expect(mine.locator(own)).toHaveCount(0)
  // The hat sits on his head: its brim is above his mask, and it is no wider than the picture.
  // Wait until the picture has its size: on a busy computer the page can be there before it is laid out.
  await expect.poll(() => mine.evaluate(el => el.getBoundingClientRect().width)).toBeGreaterThan(0)
  const fit = await mine.evaluate(el => {
    const hat = el.querySelector('path[fill="#d42b2b"]')!.getBoundingClientRect(), all = el.getBoundingClientRect()
    return { width: hat.width / all.width, bottom: (hat.bottom - all.top) / all.height }
  })
  expect(fit.width).toBeGreaterThan(0.4)
  expect(fit.width).toBeLessThan(0.65)
  expect(fit.bottom).toBeLessThan(0.45)
  await shot(page, 'muggins-december')
  // As the opponent to choose, and in the picture list.
  await page.goto('./#/new/family')
  const him = page.getByRole('button', { name: /Muggins/ }).first()
  await expect(him.locator(santa)).toHaveCount(1)
  await expect(him.locator(own)).toHaveCount(0)

  // Christmas switched off: his own hat again.
  await seed(page, d => ({ settings: { ...(d.settings as object), festive: false } }))
  await page.goto('./#/profile')
  await expect(page.locator('.avatar').first().locator(own)).toHaveCount(1)
  await expect(page.locator('.avatar').first().locator(santa)).toHaveCount(0)
  expect(errors).toEqual([])
})

test('after 5 January it is all gone again', async ({ page }) => {
  await on(page, '2027-01-06')
  await join(page)
  await expect(page.getByRole('heading', { name: 'Christmas', exact: true })).toHaveCount(0)
  await expect(page.getByText('Family cup')).toBeVisible()
})

test('Father Christmas visits the family, says hello, and beating him gives a hat to keep', async ({ page }) => {
  const errors = watch(page)
  await on(page, '2026-12-18')
  await join(page)
  await page.getByText('Play the family').click()
  const santa = page.getByRole('button', { name: 'Father Christmas', exact: true })
  await expect(santa).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByText('Beat him to keep a Santa hat for your picture all year.')).toBeVisible()
  await shot(page, 'family', true)
  await page.getByRole('button', { name: 'Start game' }).click()
  const versus = page.locator('[data-moment="versus"]')
  await expect(versus).toBeVisible()
  const hello = await versus.locator('.vs-line').allInnerTexts()
  expect(hello).toHaveLength(1)
  expect(HELLO_LINES.santa).toContain(hello[0])
  await shot(page, 'hello')
  await versus.click()
  // The deck is shuffled before anyone cuts for the deal.
  await page.getByRole('button', { name: 'Shuffle the deck' }).click()
  await expect(page.getByRole('button', { name: 'Cut the deck' })).toBeVisible()
  await shot(page, 'table')

  // A win over him, as the phone would have saved it.
  await page.goto('./')
  await seed(page, d => ({ family: { ...(d.family as object), beaten: { santa: 1 } }, settings: { ...(d.settings as object), hat: true } }))
  await page.getByRole('link', { name: 'Profile', exact: true }).click()
  const hat = page.getByRole('switch', { name: /Wear your Santa hat/ })
  await expect(hat).toBeChecked()
  expect(errors).toEqual([])
})

test('the hat won from Father Christmas is worn in summer too, and can be taken off', async ({ page }) => {
  await join(page)
  await expect(page.locator('.hello .avatar path[fill="#d42b2b"]')).toHaveCount(0)
  await seed(page, d => ({ family: { ...(d.family as object), beaten: { santa: 1 } }, settings: { ...(d.settings as object), hat: true } }))
  await expect(page.locator('.hello .avatar path[fill="#d42b2b"]')).toHaveCount(1)
  await shot(page, 'summer-hat')
  await page.getByRole('link', { name: 'Profile', exact: true }).click()
  await page.getByRole('switch', { name: /Wear your Santa hat/ }).uncheck()
  await page.getByRole('link', { name: 'Home', exact: true }).click()
  await expect(page.locator('.hello .avatar path[fill="#d42b2b"]')).toHaveCount(0)
})

test('twelve days: a game on a day does its challenge, and a missed day can be caught up', async ({ page }) => {
  const errors = watch(page)
  await on(page, '2026-12-27')
  await join(page)
  const at = await page.evaluate(() => new Date(2026, 11, 26, 15).getTime())
  // Played on Boxing Day: 5 5 5 J with a 5 turned up. A finished game (day 1) and a pair (day 2), but no run (day 3).
  await seed(page, d => ({ records: [{
    id: 'boxing', mode: 'bot', startedAt: at - 600_000, endedAt: at, config: { players: 2, target: 121, scoring: 'warn' },
    seats: [{ ...(d.profile as object), kind: 'human' }, { id: 'bot-easy', name: 'Robin', avatar: 'preset:bot-easy', kind: 'bot', botLevel: 'easy' }],
    mySeat: 0, scores: [121, 96], winner: 0, skunks: [0, 0],
    history: [{
      dealer: 1, dealt: [[4, 17, 30, 49, 23, 7], [0, 1, 2, 3, 13, 14]], thrown: [[23, 7], [13, 14]], cribExtra: null, starter: 43,
      pegged: [3, 2], pegMissed: [0, 0], heels: false, hands: [{ available: 29, taken: 29 }, { available: 4, taken: 4 }],
      crib: { available: 6, taken: 6 }, muggins: [0, 0], scoresAfter: [35, 12],
    }],
  }] }))
  await expect(page.getByText('2 of 12 done. Today: Three in a row.')).toBeVisible()
  await page.getByText('Twelve days of cribbage').click()
  await expect(page.getByText('2 of 12 done')).toBeVisible()
  await expect(page.getByText(/^Opens (28 December|December 28)$/)).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390)
  await shot(page, 'twelve', true)
  const saved = await page.evaluate(k => JSON.parse(localStorage.getItem(k)!).twelve, KEY)
  expect(saved).toEqual({ '2026-1': at, '2026-2': at })
  expect(errors).toEqual([])
})

test('the Cup: three players, every game, a final and a winner', async ({ page }) => {
  const errors = watch(page)
  await on(page, '2026-12-25')
  await join(page)
  await page.getByText('Christmas Cup').click()
  await expect(page.getByRole('heading', { name: 'Christmas Cup' })).toBeVisible()
  const draw = page.getByRole('button', { name: 'Draw the fixtures' })
  await expect(draw).toBeDisabled()
  for (const name of ['Jo', 'Kim']) {
    await page.getByLabel('Player name').fill(name)
    await page.getByRole('button', { name: 'Add', exact: true }).click()
  }
  await shot(page, 'cup-setup', true)
  await draw.click()

  // Three group games, then the final between the top two. The first name offered wins each time.
  for (let game = 1; game <= 4; game++) {
    await expect(page.getByText(/^Next game/)).toBeVisible()
    if (game === 1) await shot(page, 'cup-running', true)
    await page.getByRole('button', { name: 'Enter the result' }).click()
    await page.locator('.cup-pick').first().click()
    if (game === 1) { await page.locator('label', { hasText: /^Skunk$/ }).click(); await shot(page, 'cup-result') }
    await page.locator('.sheet .btn.primary').click()
    if (game === 3) { await expect(page.getByText(/^Next game, final/)).toBeVisible(); await shot(page, 'cup-final', true) }
  }
  await expect(page.getByRole('heading', { name: /wins the Christmas Cup$/ })).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390)
  await shot(page, 'cup-won', true)
  // It is still there after closing the app.
  await page.reload()
  await expect(page.getByRole('heading', { name: /wins the Christmas Cup$/ })).toBeVisible()
  expect(errors).toEqual([])
})

test('the Cup: a game played on this phone is added to the cup by itself', { tag: '@long' }, async ({ page }) => {
  test.setTimeout(320_000)
  const errors = watch(page)
  await on(page, '2026-12-25')
  await join(page)
  await page.getByText('Christmas Cup').click()
  for (const name of ['Jo', 'Kim']) {
    await page.getByLabel('Player name').fill(name)
    await page.getByRole('button', { name: 'Add', exact: true }).click()
  }
  await page.locator('label', { hasText: /^61 points$/ }).click()
  await page.getByRole('button', { name: 'Draw the fixtures' }).click()
  // The first game may be between the other two: type its result in, until one with this phone's owner comes up.
  const here = page.getByRole('button', { name: 'Play on this phone' })
  let typed = 0
  while (!(await here.isVisible())) {
    await page.getByRole('button', { name: 'Enter the result' }).click()
    await page.locator('.cup-pick').first().click()
    await page.locator('.sheet .btn.primary').click()
    typed++
  }
  await here.click()
  const p: Phone = { page, name: 'Sam', errors, taps: 0, seen: new Set(), missed: '' }
  const end = Date.now() + 280_000
  while (Date.now() < end && !(await isOver(p))) if (!(await step(p))) await page.waitForTimeout(40)
  expect(await isOver(p)).toBe(true)
  await shot(page, 'cup-game-over', true)
  await page.getByRole('button', { name: 'Home' }).click()
  await page.getByText('Christmas Cup').click()
  await expect(page.locator('.cup-played')).toHaveCount(typed + 1)
  await shot(page, 'cup-after', true)
  expect(errors).toEqual([])
})

test('just the board at Christmas: the Christmas board is offered first', async ({ page }) => {
  await on(page, '2026-12-18')
  await join(page)
  await page.getByText('Just the board').click()
  await expect(page.getByRole('radio', { name: 'Christmas' })).toBeChecked()
  await shot(page, 'board-setup', true)
})

test('the Christmas screens fit a 320 px phone', async ({ browser, baseURL }) => {
  const context = await browser.newContext({ baseURL, viewport: { width: 320, height: 640 }, hasTouch: true, isMobile: true })
  const page = await context.newPage()
  const errors = watch(page)
  await on(page, '2026-12-27')
  await join(page)
  const fits = async (name: string) => {
    await page.waitForTimeout(300)
    expect(await page.evaluate(() => document.documentElement.scrollWidth), name).toBeLessThanOrEqual(320)
    await shot(page, `320-${name}`, true)
  }
  await fits('home')
  for (const [name, hash] of [['family', '#/new/family'], ['twelve', '#/twelve'], ['profile', '#/profile'], ['badges', '#/badges'], ['cup', '#/cup']]) {
    await page.goto('./' + hash)
    await fits(name)
  }
  // The longest names the Cup takes, eight of them, as a knockout.
  for (const name of ['Bartholomew Jr', 'Wilhelmina-Rose', 'Christopher St', 'Jo', 'Kim', 'Lee', 'Max']) {
    await page.getByLabel('Player name').fill(name)
    await page.getByRole('button', { name: 'Add', exact: true }).click()
  }
  await fits('cup-eight')
  await page.getByRole('button', { name: 'Draw the fixtures' }).click()
  await expect(page.getByText(/^Next game/)).toBeVisible()
  await fits('cup-knockout')
  await page.getByRole('button', { name: 'Enter the result' }).click()
  await fits('cup-result')
  if (!process.env.BASE_URL) {
    await page.goto('/src/ui/game/gallery.html?f=over2')
    await page.getByRole('button', { name: 'Pull', exact: true }).click()
    await expect(page.locator('.ck-win')).toBeVisible()
    await fits('cracker')
  }
  expect(errors).toEqual([])
  await context.close()
})

test.describe('on the development gallery', () => {
  test.skip(!!process.env.BASE_URL, 'uses the development gallery')
  const open = async (page: Page, f: string): Promise<Phone> => {
    const phone: Phone = { page, name: f, errors: watch(page), taps: 0, seen: new Set(), missed: '' }
    await page.goto(`/src/ui/game/gallery.html?f=${f}`)
    await expect(page.locator('.gs')).toBeVisible()
    return phone
  }
  const countHand = async (p: Phone) => {
    for (let i = 0; i < 12 && !(await p.page.locator('[data-moment]').count()); i++) { await step(p); await p.page.waitForTimeout(60) }
  }

  test('snow and presents fall on the winner, Alex in a Santa hat included, and the board, cards and pegs are dressed up', async ({ page }) => {
    await on(page, '2026-12-18')
    const p = await open(page, 'skunkOthers')
    await countHand(p)
    await expect(page.locator('[data-rain="snow"]')).toBeVisible({ timeout: 8000 })
    await page.waitForTimeout(1600)
    await shot(page, 'snow')
    const alex = await open(page, 'skunk')
    await countHand(alex)
    // Beans belong to the bean hat. At Christmas Alex wears a Santa hat, so it snows on him as on everybody.
    await expect(page.locator('[data-rain="snow"]')).toBeVisible({ timeout: 8000 })
    await expect(page.locator('[data-rain="beans"]')).toHaveCount(0)
    expect([...p.errors, ...alex.errors]).toEqual([])
  })

  test('sprouts fall on the phone that lost', async ({ page }) => {
    await on(page, '2026-12-18')
    const errors = watch(page)
    // The other seat counts its own winning hand after a short pause.
    await page.goto('/src/ui/game/gallery.html?f=lostOthers&pause=300')
    await expect(page.locator('[data-rain="sprouts"]')).toBeVisible({ timeout: 20_000 })
    await expect(page.getByRole('heading', { name: 'Rachel wins' })).toBeVisible()
    await page.waitForTimeout(1600)
    await shot(page, 'sprouts')
    expect(errors).toEqual([])
  })

  test('in summer the phone that lost gets nothing', async ({ page }) => {
    await page.goto('/src/ui/game/gallery.html?f=lostOthers&pause=300')
    await expect(page.getByRole('heading', { name: 'Rachel wins' })).toBeVisible({ timeout: 20_000 })
    await page.waitForTimeout(1500)
    await expect(page.locator('[data-rain]')).toHaveCount(0)
    await expect(page.getByRole('heading', { name: 'Pull a cracker' })).toHaveCount(0)
  })

  test('a cracker on the result screen: a joke, and a paper crown for one player', async ({ page }) => {
    await on(page, '2026-12-18')
    const p = await open(page, 'over2')
    await expect(page.getByRole('heading', { name: 'Pull a cracker' })).toBeVisible()
    await page.getByRole('button', { name: 'Pull', exact: true }).click()
    const q = await page.locator('.ck-q').innerText()
    const joke = JOKES.find(j => j.q === q)
    expect(joke).toBeTruthy()
    await expect(page.locator('.ck-a')).toHaveText(joke!.a)
    await expect(page.locator('.ck-win')).toContainText('wins the paper crown')
    await expect(page.getByRole('button', { name: 'Pull', exact: true })).toHaveCount(0)
    await shot(page, 'cracker', true)
    const crown = await page.evaluate(() => JSON.parse(localStorage.getItem('cribbage.crown.v1')!))
    expect(typeof crown.id).toBe('string')
    expect(p.errors).toEqual([])
  })

  test('with Christmas switched off there is no cracker, and the board is the one chosen', async ({ page }) => {
    await on(page, '2026-12-18')
    await join(page)
    await seed(page, d => ({ settings: { ...(d.settings as object), festive: false } }))
    await open(page, 'over2')
    await expect(page.getByRole('button', { name: 'Rematch' })).toBeVisible()
    await expect(page.getByRole('heading', { name: 'Pull a cracker' })).toHaveCount(0)
  })
})
