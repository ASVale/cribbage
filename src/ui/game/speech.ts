import { cardName, rankOf, sumPoints } from '../../engine/score'
import type { Card, ClaimError, Combo, GameEvent, GameView } from '../../engine/types'

const ONES = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve',
  'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen']
const TENS = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety']

export function numberWord(n: number): string {
  if (n < 20) return ONES[n] ?? String(n)
  if (n < 100) return TENS[Math.floor(n / 10)] + (n % 10 ? '-' + ONES[n % 10] : '')
  return String(n)
}

/** One line of a count: a combination (or a pair royal taken in one go) and the running total after it. */
export interface TallyRow {
  kind: Combo['kind']
  cards: Card[]
  points: number
  total: number
  label: string
}

const PAIR_NAMES: Record<number, string> = { 1: 'a pair', 3: 'pair royal', 6: 'double pair royal' }

/** Group claimed combos into rows. Pairs of one rank claimed together (three or four of a kind) become one row. */
export function tallyRows(combos: Combo[], start = 0): TallyRow[] {
  const rows: TallyRow[] = []
  let total = start
  for (let i = 0; i < combos.length; i++) {
    const c = combos[i]
    if (c.kind === 'pair') {
      let j = i
      const cards = new Set<Card>()
      while (j < combos.length && combos[j].kind === 'pair' && rankOf(combos[j].cards[0]) === rankOf(c.cards[0])) {
        combos[j].cards.forEach(x => cards.add(x))
        j++
      }
      const n = j - i
      const pairs = PAIR_NAMES[n] ? n : 1
      const take = combos.slice(i, i + pairs)
      const pts = sumPoints(take)
      total += pts
      const used = new Set(take.flatMap(x => x.cards))
      rows.push({ kind: 'pair', cards: [...cards].filter(x => used.has(x)), points: pts, total, label: PAIR_NAMES[pairs] })
      i += pairs - 1
      continue
    }
    total += c.points
    rows.push({ kind: c.kind, cards: c.cards, points: c.points, total, label: comboLabel(c) })
  }
  return rows
}

export function comboLabel(c: Combo): string {
  switch (c.kind) {
    case 'fifteen': return 'fifteen'
    case 'pair': return 'a pair'
    case 'run': return `a run of ${numberWord(c.cards.length)}`
    case 'flush': return `a flush of ${numberWord(c.cards.length)}`
    case 'nobs': return 'one for his nob'
    case 'heels': return 'his heels'
    case 'thirtyone': return 'thirty-one'
    case 'go': return 'the go'
    case 'last': return 'last card'
  }
}

/** The traditional spoken count: 'Fifteen two, fifteen four, and a pair is six'. */
export function tallyPhrase(rows: TallyRow[]): string {
  const parts = rows.map((r, i) => {
    const n = numberWord(r.total)
    let s: string
    if (r.kind === 'fifteen') s = `fifteen ${n}`
    else if (r.kind === 'nobs') s = `one for his nob${rows.length > 1 ? ` is ${n}` : ''}`
    else if (r.kind === 'heels') s = `two for his heels`
    else if (r.kind === 'go') s = `one for the go${rows.length > 1 ? ` is ${n}` : ''}`
    else if (r.kind === 'last') s = `one for last card${rows.length > 1 ? ` is ${n}` : ''}`
    else if (r.kind === 'thirtyone') s = `thirty-one for ${numberWord(r.points)}${rows.length > 1 ? `, ${n}` : ''}`
    else s = `${r.label} is ${n}`
    if (i === 0) return s
    // 'Fifteen two, fifteen four, and a pair is six': 'and' only before the last part.
    return (i === rows.length - 1 && r.kind !== 'fifteen' ? ', and ' : ', ') + s
  })
  const text = parts.join('')
  return text ? text[0].toUpperCase() + text.slice(1) : ''
}

export const BAD_CLAIM: Record<ClaimError, string> = {
  none: 'Those cards do not score together. Try another set.',
  already: 'You already scored that one.',
  longer: 'Close. That is part of a longer run or flush, so tap all of it.',
}

const who = (view: GameView, seat: number, mySeats: number[]) =>
  mySeats.length === 1 && seat === mySeats[0] ? 'You' : view.seats[seat]?.name ?? 'Someone'

/** Text for the screen reader live region. */
export function describeEvent(e: GameEvent, view: GameView, mySeats: number[]): string | null {
  const name = (s: number) => who(view, s, mySeats)
  switch (e.type) {
    case 'cutForDeal': return `${name(e.seat)} cut the ${cardName(e.card)}.`
    case 'recut': return `Tie. ${e.seats.map(name).join(' and ')} cut again.`
    case 'dealerChosen': return `${name(e.seat)} ${name(e.seat) === 'You' ? 'deal' : 'deals'} first.`
    case 'deal': return `New deal. ${name(e.dealer)} ${name(e.dealer) === 'You' ? 'deal' : 'deals'}.`
    case 'discarded': return null
    case 'starter': return `The starter is the ${cardName(e.card)}.`
    case 'played': return `${name(e.seat)} played the ${cardName(e.card)}. Count ${e.count}.`
    case 'go': return `${name(e.seat)} can't go.`
    case 'claimed': return `${name(e.seat)}: ${tallyPhrase(tallyRows(e.combos))}.`
    case 'points': return `${name(e.seat)} pegged ${e.points}, now ${e.to}.`
    case 'badClaim': return null
    case 'gameOver': return `${name(e.winner)} ${name(e.winner) === 'You' ? 'win' : 'wins'} the game.`
  }
}
