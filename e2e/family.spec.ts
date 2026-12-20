import { expect, type Page } from '@playwright/test'
import { test } from './phones'
import { DOUBLE_SKUNKED_LINES, HELLO_LINES, LOST_LINES, SKUNKED_LINES, WIN_DOUBLE_LINES, WIN_LINES, WIN_SKUNK_LINES } from '../src/ui/game/voices'
import { isOver, newPhone, scoresOf, step, type Phone } from './driver'

const KEY = 'cribbage.data.v1'
const saved = (page: Page) => page.evaluate(k => JSON.parse(localStorage.getItem(k)!), KEY)
/** Changes what is saved on the phone, then opens the app again so it reads it. */
async function seed(page: Page, patch: Record<string, unknown>) {
  await page.evaluate(([k, p]) => localStorage.setItem(k as string, JSON.stringify({ ...JSON.parse(localStorage.getItem(k as string)!), ...(p as object) })), [KEY, patch] as const)
  await page.reload()
}
async function playOut(p: Phone, limitMs = 280_000) {
  const end = Date.now() + limitMs
  while (Date.now() < end) {
    if (await isOver(p)) return
    if (!(await step(p))) await p.page.waitForTimeout(40)
  }
  await p.page.screenshot({ path: test.info().outputPath('stuck.png') })
  throw new Error(`Game did not finish. Last failed tap: ${p.missed}`)
}

/** A finished two-player game with one deal: seat 0 held 5 5 5 J with the last 5 turned up. */
const game = (id: string, me: { id: string; name: string; avatar: string }, other: object, at: number, won = true) => ({
  id, mode: 'local', startedAt: at - 600_000, endedAt: at, config: { players: 2, target: 121, scoring: 'warn' },
  seats: [{ ...me, kind: 'human' }, other], mySeat: 0, scores: won ? [121, 96] : [100, 121], winner: won ? 0 : 1, skunks: [0, 0],
  history: [{
    dealer: 1, dealt: [[4, 17, 30, 49, 23, 7], [0, 1, 2, 3, 13, 14]], thrown: [[23, 7], [13, 14]], cribExtra: null, starter: 43,
    pegged: [3, 2], pegMissed: [0, 0], heels: false, hands: [{ available: 29, taken: 29 }, { available: 4, taken: 4 }],
    crib: { available: 6, taken: 6 }, muggins: [0, 0], scoresAfter: [35, 12],
  }],
})

test.describe.configure({ timeout: 320_000 })

test('play the family: a real game against one of them, and what a win saves', { tag: '@long' }, async ({ browser, baseURL }) => {
  const p = await newPhone(browser, 'Solo', baseURL!)
  p.smart = true
  const { page } = p
  // Everyone but the first was beaten before the family became a ladder. A win over Alex, who is no longer on it, changes nothing.
  await seed(page, { family: { beaten: { alex: 1, rachel: 1, adam: 1, simon: 1, helena: 1, richard: 1 }, boss: null } })
  await page.getByText('Play the family').click()
  await expect(page.getByText('5 of 6 beaten')).toBeVisible()
  await expect(page.getByRole('button', { name: /^Alex/ })).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Richard, beaten', exact: true })).toBeVisible()
  await expect(page.getByRole('img', { name: /^Locked/ })).toBeVisible()
  await expect(page.getByRole('button', { name: 'The Muggins', exact: true })).toHaveCount(0)
  // The one still to beat is already chosen.
  await expect(page.getByRole('button', { name: 'Jack', exact: true })).toHaveAttribute('aria-pressed', 'true')
  await page.screenshot({ path: test.info().outputPath('family.png'), fullPage: true })
  await page.locator('label', { hasText: /^61 points$/ }).click()
  await page.getByRole('button', { name: 'Start game' }).click()

  // He says hello before the first cut.
  const versus = page.locator('[data-moment="versus"]')
  await expect(versus).toBeVisible()
  const hello = await versus.locator('.vs-line').allInnerTexts()
  expect(hello).toHaveLength(1)
  expect(HELLO_LINES.jack).toContain(hello[0])
  await page.screenshot({ path: test.info().outputPath('hello.png') })
  await versus.click()

  await playOut(p)
  const scores = await scoresOf(p)
  const won = (await p.page.locator('.over-hero h1').innerText()).startsWith('You')
  console.log('against Jack:', scores, won ? 'won' : 'lost')
  await expect(page.locator('.last-words')).toBeVisible({ timeout: 15_000 })
  const words = await page.locator('.last-words .quip-text').allInnerTexts()
  expect(words).toHaveLength(1)
  // What he says depends on how it went: beaten, skunked or skunked twice over; or a win, with the player's name in it for a skunk.
  const named = [WIN_SKUNK_LINES.jack, WIN_DOUBLE_LINES.jack].map(t => t.replace('{name}', 'Solo'))
  expect(won ? [LOST_LINES.jack, SKUNKED_LINES.jack, DOUBLE_SKUNKED_LINES.jack] : [...WIN_LINES.jack, ...named]).toContain(words[0])

  const data = await saved(page)
  expect(data.records).toHaveLength(1)
  expect(data.family.beaten.jack !== undefined).toBe(won)
  expect(data.family.boss).toBeNull()
  await expect(page.locator('[data-news="boss-out"]')).toHaveCount(won ? 1 : 0)
  await expect(page.locator('[data-news="first-win"]')).toHaveCount(won ? 1 : 0)
  expect(data.badges['first-win'] !== undefined).toBe(won)
  expect(data.badges.family !== undefined).toBe(won)

  // The hand of the game replays, and the screen is left as it was.
  const best = page.locator('.best-hand')
  await expect(best).toBeVisible()
  await best.scrollIntoViewIfNeeded()
  const replay = best.getByRole('button', { name: 'Replay' })
  await replay.click()
  await expect(replay).toBeDisabled()
  await page.waitForTimeout(1500)
  await page.screenshot({ path: test.info().outputPath('replay.png') })
  await expect(replay).toBeEnabled({ timeout: 20_000 })
  await page.screenshot({ path: test.info().outputPath('over.png'), fullPage: true })

  // Progress is still there after the app is opened again.
  await page.getByRole('button', { name: 'Home', exact: true }).click()
  await page.reload()
  await page.getByText('Play the family').click()
  await expect(page.getByText(won ? '6 of 6 beaten' : '5 of 6 beaten')).toBeVisible()
  await expect(page.getByRole('button', { name: 'The Muggins', exact: true })).toHaveCount(won ? 1 : 0)
  expect(p.errors).toEqual([])
})

test('the ladder: youngest first, only the next one can be played, and a win opens the one after', { tag: '@long' }, async ({ browser, baseURL }) => {
  const p = await newPhone(browser, 'Solo', baseURL!)
  p.smart = true
  const { page } = p
  await page.getByText('Six to beat, youngest first. Each is harder than the last.').click()
  await expect(page.getByText('0 of 6 beaten')).toBeVisible()
  // In order, with Alex not among them, and only Jack to play.
  const names = await page.locator('.family-grid > *').evaluateAll(els => els.map(e => e.getAttribute('aria-label')))
  expect(names).toEqual([
    'Jack', 'Adam, locked. Beat Jack first.', 'Simon, locked. Beat Adam first.', 'Rachel, locked. Beat Simon first.',
    'Helena, locked. Beat Rachel first.', 'Richard, locked. Beat Helena first.', 'Locked. Beat everyone else to find out who this is.',
  ])
  await expect(page.locator('.family-grid button')).toHaveCount(1)
  await expect(page.getByRole('button', { name: 'Jack', exact: true })).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByText('Level 1 of 7')).toBeVisible()
  // A game for two: the number of players is not asked.
  await expect(page.getByText('3 players')).toHaveCount(0)
  await page.getByRole('img', { name: /^Adam, locked/ }).click({ force: true })
  await expect(page.getByRole('button', { name: 'Jack', exact: true })).toHaveAttribute('aria-pressed', 'true')
  await page.screenshot({ path: test.info().outputPath('ladder-start.png'), fullPage: true })

  // Part of the way up: those beaten can be played again, the next one is chosen, the rest wait.
  await seed(page, { family: { beaten: { jack: 1, adam: 2, simon: 3 }, boss: null } })
  await page.goto(baseURL! + '#/new/family')
  await expect(page.getByText('3 of 6 beaten')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Rachel', exact: true })).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByText('Level 4 of 7')).toBeVisible()
  await expect(page.locator('.family-grid button')).toHaveCount(4)
  await page.getByRole('button', { name: 'Adam, beaten', exact: true }).click()
  await expect(page.getByText('Level 2 of 7')).toBeVisible()
  await page.screenshot({ path: test.info().outputPath('ladder-middle.png'), fullPage: true })
  await page.goto(baseURL! + '#/')
  await expect(page.getByText('3 of 6 beaten. Next is Rachel, and each is harder than the last.')).toBeVisible()

  // A real game against the first of them. A win is a step up, and says who is next.
  await seed(page, { family: { beaten: {}, boss: null } })
  await page.goto(baseURL! + '#/new/family')
  await page.locator('label', { hasText: /^61 points$/ }).click()
  await page.getByRole('button', { name: 'Start game' }).click()
  await page.locator('[data-moment="versus"]').click()
  // Nobody on the ladder starts ahead.
  await expect(page.locator('.seat-score').first()).toHaveText('0')
  await expect(page.locator('.me-score')).toHaveText('0')
  await playOut(p)
  const scores = await scoresOf(p)
  const won = (await p.page.locator('.over-hero h1').innerText()).startsWith('You')
  console.log('ladder, against Jack:', scores, won ? 'won' : 'lost')
  await expect(page.locator('.last-words')).toBeVisible({ timeout: 15_000 })
  const news = page.locator('[data-news="step-up"]')
  await expect(news).toHaveCount(won ? 1 : 0)
  if (won) await expect(news).toContainText('Next: Adam')
  await page.screenshot({ path: test.info().outputPath('ladder-over.png'), fullPage: true })
  await page.getByRole('button', { name: 'Home', exact: true }).click()
  await page.getByText('Play the family').click()
  await expect(page.getByText(won ? '1 of 6 beaten' : '0 of 6 beaten')).toBeVisible()
  await expect(page.getByRole('button', { name: won ? 'Adam' : 'Jack', exact: true })).toHaveAttribute('aria-pressed', 'true')
  await expect(page.locator('.family-grid button')).toHaveCount(won ? 2 : 1)
  expect(p.errors).toEqual([])
})

test('the last opponent: unlocked by beating them all, plays muggins with a head start, and his picture is the prize', async ({ browser, baseURL }) => {
  const p = await newPhone(browser, 'Solo', baseURL!)
  const { page } = p
  const all = { alex: 1, rachel: 1, jack: 1, adam: 1, simon: 1, helena: 1, richard: 1 }

  // Before: his picture is not offered, and the looks that are won are locked.
  await page.getByRole('link', { name: 'Profile', exact: true }).click()
  await page.getByRole('button', { name: 'Edit' }).click()
  await expect(page.getByRole('button', { name: 'Richard', exact: true })).toBeVisible()
  await expect(page.getByRole('button', { name: 'The Muggins' })).toHaveCount(0)
  await page.keyboard.press('Escape')
  await page.getByRole('button', { name: /^Skunk, locked/ }).click()
  await expect(page.getByText('To unlock: Win by a skunk.')).toBeVisible()
  expect((await saved(page)).settings.cardBack).toBe('green')
  // The same goes for the ways to shuffle and cut.
  await page.getByRole('button', { name: /^Swing, locked/ }).click()
  await expect(page.getByText('To unlock: Beat every member of the family.')).toBeVisible()
  await expect(page.getByRole('button', { name: /^Wash, locked/ })).toBeVisible()
  expect((await saved(page)).settings).toMatchObject({ shuffleStyle: 'riffle', cutStyle: 'straight' })

  // All seven beaten: he turns up, already chosen, with his own rules.
  await seed(page, { family: { beaten: all, boss: null } })
  await page.goto(baseURL! + '#/new/family')
  await expect(page.getByText('You beat them all. Somebody new has turned up.')).toBeVisible()
  await expect(page.getByRole('button', { name: 'The Muggins', exact: true })).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByText(/takes any points you miss, and starts 20 points ahead/)).toBeVisible()
  await expect(page.getByText('Level 7 of 7')).toBeVisible()
  await page.screenshot({ path: test.info().outputPath('boss.png'), fullPage: true })
  await page.getByRole('button', { name: 'Start game' }).click()
  const versus = page.locator('[data-moment="versus"]')
  await expect(versus).toBeVisible()
  expect(HELLO_LINES.themuggins).toContain((await versus.locator('.vs-line').allInnerTexts())[0])
  await page.screenshot({ path: test.info().outputPath('boss-hello.png') })
  await versus.click()
  // He is 20 ahead before a card is cut, and the board shows it.
  await expect(page.locator('.seat-score').first()).toHaveText('20')
  await expect(page.locator('.me-score')).toHaveText('0')
  await page.screenshot({ path: test.info().outputPath('boss-start.png'), fullPage: true })
  // A few steps of a real game against him, in muggins.
  for (let i = 0; i < 400 && !p.seen.has('play'); i++) if (!(await step(p))) await page.waitForTimeout(40)
  expect(p.seen.has('play')).toBe(true)

  // Once he is beaten: the win is kept, his picture can be worn, and the mask back and crown peg are open.
  await seed(page, { family: { beaten: all, boss: 5 }, badges: { 'beat-muggins': 5, family: 4, 'first-win': 1 } })
  await page.goto(baseURL! + '#/profile')
  await page.getByRole('button', { name: 'Edit' }).click()
  await page.getByRole('button', { name: 'The Muggins' }).click()
  await page.getByRole('button', { name: 'Save', exact: true }).click()
  await page.getByRole('button', { name: 'Mask', exact: true }).click()
  await page.getByRole('button', { name: 'Crown', exact: true }).click()
  // The swing cut is won too, and can be tried there and then.
  await page.getByRole('button', { name: 'Swing', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Swing', exact: true })).toHaveAttribute('aria-pressed', 'true')
  await page.getByRole('button', { name: 'Shuffle the deck' }).click()
  const row = page.getByRole('button', { name: /^Cut the deck/ })
  const box = (await row.boundingBox())!
  await page.mouse.move(box.x + box.width * .3, box.y + box.height / 2)
  await page.mouse.down()
  await page.mouse.move(box.x + box.width * .6, box.y + box.height / 2, { steps: 4 })
  await page.mouse.up()
  await expect(page.locator('.cut-table.is-cutting')).toHaveCount(1)
  await expect(page.locator('.cut-table.is-cutting')).toHaveCount(0)
  const data = await saved(page)
  expect(data.settings.cutStyle).toBe('swing')
  expect(data.profile.avatar).toBe('preset:themuggins')
  expect(data.settings.cardBack).toBe('mask')
  expect(data.settings.peg).toBe('crown')
  expect(data.family).toEqual({ beaten: all, boss: 5 })
  await page.screenshot({ path: test.info().outputPath('looks.png'), fullPage: true })
  expect(p.errors).toEqual([])
})

test('badges, the family trophy and a picture of the best hand', async ({ browser, baseURL }) => {
  const p = await newPhone(browser, 'Solo', baseURL!)
  const { page } = p
  // A computer's browser may offer its own share window, which a test cannot press. Without one the picture is saved.
  await page.addInitScript(() => Object.defineProperty(navigator, 'canShare', { value: () => false }))
  const me = (await saved(page)).profile
  const ann = { id: 'guest-1', name: 'Ann', avatar: 'preset:owl', kind: 'human' }
  const now = Date.now()
  await seed(page, { records: [0, 1, 2, 3].map(i => game(`s${i}`, me, ann, now - (4 - i) * 3_600_000, i !== 1)) })

  // Games from before badges existed still earn them.
  await page.goto(baseURL! + '#/badges')
  await expect(page.getByText('The perfect hand')).toBeVisible()
  // Games are saved with the real date, so in December they also earn the Christmas badge.
  await expect.poll(async () => Object.keys((await saved(page)).badges).filter(b => b !== 'christmas').sort()).toEqual(['first-win', 'hand-20', 'hand-24', 'hand-29'])
  await page.screenshot({ path: test.info().outputPath('badges.png'), fullPage: true })

  // Three wins out of four against Ann this month: the trophy.
  await page.goto(baseURL! + '#/league')
  const rows = page.locator('.league-table tbody tr')
  await expect(rows).toHaveCount(2)
  await expect(rows.nth(0)).toContainText('Solo (you)')
  await expect(rows.nth(0).getByRole('img', { name: 'Trophy holder' })).toBeVisible()
  expect((await rows.nth(0).locator('td').allInnerTexts()).map(t => t.trim())).toEqual(['1', '4', '3', '6'])
  await page.screenshot({ path: test.info().outputPath('league.png'), fullPage: true })
  await page.goto(baseURL! + '#/')
  await expect(page.getByRole('img', { name: 'You hold the family trophy' })).toBeVisible()

  // The best hand of a past game, as a picture to share.
  await page.goto(baseURL! + '#/history/s3')
  const best = page.locator('.best-hand')
  await expect(best).toContainText('29')
  const download = page.waitForEvent('download')
  await best.getByRole('button', { name: 'Share' }).click()
  const file = await download
  expect(file.suggestedFilename()).toBe('cribbage-hand.png')
  await file.saveAs(test.info().outputPath('hand.png'))
  expect(p.errors).toEqual([])
})
