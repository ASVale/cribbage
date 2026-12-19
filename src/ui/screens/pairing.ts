import { canPair, seatTable, type Setup, type Table } from '../../engine/table'
import type { BotLevel, SeatInfo } from '../../engine/types'

/** One box on the setup screen: a pair, or (with five in pairs) the player on their own. */
export interface Group { label: string; side: number; members: number[]; alone: boolean }

/**
 * How `count` people are boxed up. People are in pairing order: the first with the second, the third with the fourth,
 * the fifth with the sixth. Null when nobody is paired, which is a plain list in seat order.
 */
export function groupsOf(count: number, pairs: boolean): Group[] | null {
  if (!pairs || !canPair(count)) return null
  const out: Group[] = []
  for (let i = 0; i < count; i += 2) {
    const members = i + 1 < count ? [i, i + 1] : [i]
    out.push({ label: members.length === 2 ? `Pair ${out.length + 1}` : 'On their own', side: out.length, members, alone: members.length === 1 })
  }
  return out
}

/** Side colours: side k uses `--peg-k`. The last three fall back until the board colours exist. */
const PEG_FALLBACK = ['#e5534b', '#4f9cf0', '#f0b23e', '#4fc4a8', '#c779d9', '#e8e0d0']
export const sideColour = (k: number) => `var(--peg-${k}, ${PEG_FALLBACK[k] ?? PEG_FALLBACK[0]})`

/** A copy of `list` with two places swapped. */
export function swapped<T>(list: readonly T[], a: number, b: number): T[] {
  const next = [...list]
  ;[next[a], next[b]] = [next[b], next[a]]
  return next
}

/** A copy of `list` with everything from `from` on shuffled; the first `from` stay where they are. */
export function mixed<T>(list: readonly T[], from: number, rand: () => number = Math.random): T[] {
  const next = [...list]
  for (let i = next.length - 1; i > from; i--) {
    const j = from + Math.floor(rand() * (i - from + 1))
    ;[next[i], next[j]] = [next[j], next[i]]
  }
  return next
}

/** Five names for each level, none twice anywhere, so up to five computer players are told apart. The first two are the long-standing ones. */
const BOT_LOOK: Record<BotLevel, { names: string[]; avatar: string }> = {
  easy: { names: ['Pip', 'Dot', 'Fern', 'Bea', 'Nib'], avatar: 'preset:bot-easy' },
  medium: { names: ['Otto', 'Ivy', 'Juno', 'Hugo', 'Mabel'], avatar: 'preset:bot-medium' },
  hard: { names: ['Wren', 'Rook', 'Sloane', 'Vesper', 'Knox'], avatar: 'preset:bot-hard' },
}
/** A computer player of this level. `taken` are names already at the table; the first free one of the level is used. */
export function botSeat(level: BotLevel, seat: number, taken: string[] = []): SeatInfo {
  const { names, avatar } = BOT_LOOK[level]
  const lower = taken.map(t => t.toLowerCase())
  const name = names.find(n => !lower.includes(n.toLowerCase())) ?? `${names[0]} ${seat + 1}`
  return { id: `bot-${level}-${seat}`, name, avatar, kind: 'bot', botLevel: level }
}
/** Every computer player at once, in bot order. Bot k is seat k + 1, and its name does not change when others come or go. */
export function botCast(levels: BotLevel[], taken: string[] = []): SeatInfo[] {
  const names = [...taken]
  return levels.map((level, k) => {
    const bot = botSeat(level, k + 1, names)
    names.push(bot.name)
    return bot
  })
}

/**
 * The game for these people (pairing order, one phone). `mySeats` are game seats: the person at table position i
 * plays seat i % players, so two people can share a seat (five in pairs). Every human here, `meId` first, once each.
 */
export function buildTable(setup: Setup, people: SeatInfo[], meId: string): { table: Table; mySeats: number[] } {
  const table = seatTable(setup, people)
  const seatOf = (id: string) => {
    const at = table.order.findIndex(o => people[o].id === id)
    return at < 0 ? -1 : at % table.config.players
  }
  const mine = new Set<number>()
  const first = seatOf(meId)
  if (first >= 0) mine.add(first)
  table.order.forEach((o, i) => { if (people[o].kind === 'human') mine.add(i % table.config.players) })
  return { table, mySeats: [...mine] }
}

/** Where partners sit and so how turns go, in one line. */
export function turnLine(count: number): string {
  if (count === 5) return 'Each pair plays one hand, so turns go pair 1, pair 2, then the player on their own.'
  const sides = count / 2
  const turns = Array.from({ length: count }, (_, i) => `pair ${(i % sides) + 1}`).join(', ')
  return `Partners sit opposite, so turns go ${turns}.`
}

/** Side of each seat in turn order, for the little strip of coloured dots. Null for the player on their own. */
export function turnSides(count: number): { side: number; alone: boolean }[] {
  const seats = count === 5 ? 3 : count
  const sides = count === 5 ? 3 : count / 2
  return Array.from({ length: seats }, (_, i) => ({ side: i % sides, alone: count === 5 && i === 2 }))
}

/** What pairs means at this size, as the line under the switch. */
export function pairsHint(count: number): string {
  if (count === 5) return 'Two pairs and one player on their own. Each pair shares one hand and one score.'
  if (count === 6) return 'Three pairs. Partners sit opposite and share a score.'
  return 'Two pairs. Partners sit opposite and share a score.'
}

/** The detail under the switch: how the deal goes at this size, with or without pairs. Empty when there is nothing to say. */
export function dealNote(count: number, pairs: boolean): string {
  if (pairs) {
    if (count === 4) return 'Each partner plays their own hand. Nobody takes muggins from their partner.'
    if (count === 5) return 'Either partner can play the shared hand. It is dealt like a three-player game.'
    if (count === 6) return 'Each partner plays their own hand. The dealer and the dealer\'s partner are dealt four cards and throw none.'
    return ''
  }
  if (count === 5) return 'The dealer is dealt four cards and throws none.'
  if (count === 6) return 'The dealer and the player on their right are dealt four cards and throw none.'
  return ''
}

/** The places in a room that hold somebody, in order. Pairs are made from these, skipping open ones. */
export const takenPlaces = (seats: readonly unknown[]): number[] => seats.flatMap((s, i) => (s ? [i] : []))

/**
 * The pairs a room will make, as places: the same grouping the host makes at the start. Null when nobody is paired
 * (pairs off, or fewer than four people here).
 */
export function lobbyGroups(seats: readonly unknown[], pairs: boolean): { label: string; places: number[]; alone: boolean }[] | null {
  const taken = takenPlaces(seats)
  const groups = groupsOf(taken.length, pairs)
  return groups && groups.map(g => ({ label: g.label, places: g.members.map(m => taken[m]), alone: g.alone }))
}

/**
 * Swaps of places (never place 0, the host's) that mix everybody else, for "Mix the pairs". Applied in order with
 * the host's swap, they leave the people in the order `mixed` chose.
 */
export function mixSwaps(places: number[], rand: () => number = Math.random): [number, number][] {
  const target = mixed(places, 1, rand)
  const now = [...places]
  const out: [number, number][] = []
  for (let p = 1; p < places.length; p++) {
    const q = now.indexOf(target[p])
    if (q === p) continue
    out.push([places[p], places[q]])
    ;[now[p], now[q]] = [now[q], now[p]]
  }
  return out
}

/** Plain words for what pairs make with this many people. Empty below four. */
export function pairsOutcome(count: number): string {
  if (count === 4) return 'Two pairs'
  if (count === 5) return 'Two pairs and one on their own'
  if (count === 6) return 'Three pairs'
  return ''
}

/** What a row says under the name. Pure, so it can be tested. */
export function rowNote(o: { i: number; n: number; pairs: boolean; kind: 'local' | 'bot'; meAt: number; names: string[] }): string | undefined {
  const { i, n, pairs, kind, meAt, names } = o
  const mine = i === meAt
  if (!pairs) return kind === 'bot' ? (mine ? 'You' : 'Computer') : `Seat ${i + 1}${mine ? ', you' : ''}`
  // Five in pairs: the second of a pair has no hand of its own.
  const sharer = n === 5 && i < 4 && i % 2 === 1
  if (sharer) {
    const main = i - 1
    if (main === meAt) return kind === 'bot' ? 'Shares your hand. You play it.' : 'Shares your hand. Either of you can play it.'
    return mine ? `You share ${names[main]}'s hand` : `Shares ${names[main]}'s hand`
  }
  if (mine) return 'You'
  if (meAt >= 0 && i === (meAt ^ 1) && i < n) return 'Your partner'
  return kind === 'bot' ? 'Computer' : undefined
}
