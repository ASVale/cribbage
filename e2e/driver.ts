import type { Browser, Page } from '@playwright/test'
import { handCombos, matchSelection, pegCombos, comboKey } from '../src/engine/score'
import type { Combo, Players } from '../src/engine/types'
import { rankThrows } from '../src/ai/discard'
import { emptyData, serialize } from '../src/store/persist'

/** A phone-sized player in its own browser profile, driven only through what is on screen. */
export interface Phone {
  page: Page; name: string; errors: string[]; taps: number; seen: Set<string>; missed: string
  /** Throws and pegs with some thought, for a test that would like to win. Otherwise the first cards go. */
  smart?: boolean
}

/** Opens the app as somebody who has played before. `avatar` is one of the family; without it, a face made in the app. Call before the page loads. */
export const enterAs = (page: Page, name: string, avatar?: string) => page.addInitScript(([k, v]) => { if (localStorage.getItem(k) === null) localStorage.setItem(k, v) }, [
  'cribbage.data.v1',
  serialize({ ...emptyData(), profile: { id: crypto.randomUUID(), name: name.slice(0, 16).trim(), avatar: avatar ? `preset:${avatar.toLowerCase()}` : 'preset:me1-12200000400' } }),
] as const)

export async function newPhone(browser: Browser, name: string, url: string, avatar?: string): Promise<Phone> {
  const context = await browser.newContext({ viewport: { width: 393, height: 852 }, hasTouch: true, isMobile: true })
  const page = await context.newPage()
  const phone: Phone = { page, name, errors: [], taps: 0, seen: new Set(), missed: '' }
  page.on('pageerror', e => phone.errors.push(String(e)))
  page.on('console', m => { if (m.type() === 'error' && !/WebSocket|ERR_|Failed to load resource/.test(m.text())) phone.errors.push(m.text()) })
  await enterAs(page, name, avatar)
  await page.goto(url)
  return phone
}

const cardsOf = (page: Page, selector: string) =>
  page.locator(selector).evaluateAll(els => els.map(e => Number((e as HTMLElement).dataset.card)))

/** Distinct selections that take every combination. */
function selections(all: Combo[]): number[][] {
  const taken: Combo[] = [], out: number[][] = []
  for (const c of [...all].sort((a, b) => b.cards.length - a.cards.length)) {
    if (taken.some(t => comboKey(t) === comboKey(c))) continue
    const m = matchSelection(all, taken, c.cards)
    if (m.ok) { taken.push(...m.combos); out.push(c.cards) }
  }
  return out
}

/** Do whatever the screen asks of this player, once. Returns false if there is nothing to do. */
export async function step(p: Phone): Promise<boolean> {
  const { page } = p
  const quick = { timeout: 1500 }
  const tap = async (loc: ReturnType<Page['locator']>) => { await loc.click(quick); p.taps++ }
  try {
    // Pass and play hands the phone on: "I am Sam", or "We are Jo and Nell" for two sharing a seat.
    const cover = page.getByRole('button', { name: /^(I am|We are) / })
    if (await cover.isVisible()) { await tap(cover); return true }
    const phase = await page.locator('.gs').first().getAttribute('data-phase', quick).catch(() => null)
    if (!phase) return false
    p.seen.add(phase)
    // The deck is shuffled by a tap (a test cannot shake the phone). It carries on by itself once started.
    const shuffle = page.getByRole('button', { name: 'Shuffle the deck' })
    if (await shuffle.isVisible()) {
      await tap(shuffle)
      p.seen.add('shuffle')
      // One tap is one riffle; the table comes back when it is over.
      await shuffle.waitFor({ state: 'hidden', timeout: 4000 }).catch(() => {})
      return true
    }
    // Somebody else's shuffle plays by itself. Which one is drawn is noted: it should be the dealer's, not this phone's.
    // Not this phone's own, which has a button and can appear just after the look for it above.
    const theirs = page.getByRole('region', { name: 'Shuffle' }).filter({ hasNot: page.getByRole('button') })
    if (await theirs.isVisible()) {
      p.seen.add('theirShuffle')
      const style = await theirs.getAttribute('data-style', { timeout: 300 }).catch(() => null)
      if (style) p.seen.add(`theirShuffle:${style}`)
    }
    const deal = page.getByRole('button', { name: 'Deal', exact: true })
    if (await deal.isVisible()) { await tap(deal); return true }
    const cut = page.getByRole('button', { name: 'Cut the deck' })
    if (await cut.isVisible()) {
      // Hold the deck, slide along it, and let go.
      const box = (await cut.boundingBox(quick))!
      const y = box.y + box.height / 2, from = box.x + box.width * (0.1 + Math.random() * 0.3), to = box.x + box.width * (0.5 + Math.random() * 0.4)
      await page.mouse.move(from, y)
      await page.mouse.down()
      await page.mouse.move((from + to) / 2, y)
      await page.mouse.move(to, y)
      await page.mouse.up(); p.taps++
      return true
    }
    const heels = page.getByRole('button', { name: /Tap for his heels/ })
    if (await heels.isVisible()) { await tap(heels); return true }
    if (phase === 'discard') {
      const main = page.locator('.bar-main')
      if (!(await main.isVisible())) return false
      const held = await cardsOf(page, '.gs-hand button[data-card]')
      // Every hand is four once the crib is made: six held throws two, five one, four (five or six at the table) none.
      const need = held.length - 4
      if (need <= 0) return false
      const players = Number(/gs-p(\d)/.exec(await page.locator('.gs').first().getAttribute('class', quick) ?? '')?.[1] ?? 2) as Players
      const out = p.smart ? rankThrows(held, false, players)[0].thrown : held.slice(0, need)
      for (const c of out) await tap(page.locator(`.gs-hand button[data-card="${c}"]`))
      await tap(main)
      return true
    }
    if (phase === 'play') {
      // No card fits: the only button is Can't go, or Done for 1 after playing the last card.
      const only = page.locator('.bar-main')
      if (await only.isVisible()) {
        const label = await only.innerText(quick)
        // The step moved on since the phase was read (a count's Score): look again.
        if (label !== "Can't go" && label !== 'Done') return true
        p.seen.add(label)
        await tap(only)
        await page.waitForTimeout(120)
        return true
      }
      const held = await cardsOf(page, '.gs-hand button[data-card]')
      if (!held.length) return false
      let card = held[0]
      if (p.smart) {
        // Take the points on offer; otherwise keep the low cards for later.
        const pile = await cardsOf(page, '.pile [data-card]')
        const worth = (c: number) => pegCombos([...pile, c], null).reduce((n, x) => n + x.points, 0) * 100 + Math.min(c % 13 + 1, 10)
        const can = await cardsOf(page, '.gs-hand button[data-card]:not([disabled]):not(.pc-dim)')
        card = (can.length ? can : held).reduce((a, b) => (worth(b) > worth(a) ? b : a))
      }
      await tap(page.locator(`.gs-hand button[data-card="${card}"]`))
      return true
    }
    const done = page.locator('.bar-done')
    if (phase === 'count' && await done.isVisible()) {
      // The step can change between the two looks above. Never press Done on a step that was not read.
      if (await page.locator('.gs').first().getAttribute('data-phase', quick) !== phase) return true
      const root = '.count-cards'
      const cards = await cardsOf(page, `${root} button[data-card]`)
      const starter = (await cardsOf(page, '.count-starter button[data-card]'))[0]
      const crib = await page.locator('.count-panel').getAttribute('data-count', quick) === 'crib'
      const all = handCombos(cards.filter(c => c !== starter), starter, crib)
      for (const sel of selections(all)) {
        // Cards may overlap, so tap near the left edge, where a person would.
        const pick = async (c: number) => { await page.locator(`${root} button[data-card="${c}"]`).click({ ...quick, position: { x: 9, y: 24 } }); p.taps++ }
        for (const c of sel) await pick(c)
        await tap(page.locator('.bar-main'))
        const taken = await page.waitForFunction(() => document.querySelector<HTMLButtonElement>('.bar-main')?.disabled !== false, null, { timeout: 700 })
          .then(() => true, () => false)
        // Not a score after all: put the cards back and carry on.
        if (!taken) for (const c of await cardsOf(page, `${root} button[data-card][aria-pressed="true"]`)) await pick(c)
      }
      await tap(done)
      await page.waitForTimeout(120)
      return true
    }
    if (phase === 'muggins' && await done.isVisible()) { await tap(done); await page.waitForTimeout(120); return true }
    if (phase === 'reveal') {
      // The button names what comes next: "Next: your crib", "Next deal".
      const go = page.getByRole('button', { name: /^Next/ })
      if (await go.isVisible()) { await tap(go); return true }
    }
  } catch (e) { p.missed = String(e).slice(0, 900) /* the screen moved on while we were tapping; look again */ }
  return false
}

export const isOver = (p: Phone) => p.page.locator('.gs-over').isVisible()
export const scoresOf = async (p: Phone) =>
  (await p.page.locator('.over-score .over-pts').allInnerTexts()).map(t => Number(t.trim()))
