import { describe, expect, it } from 'vitest'
import { createGame, createPosition, reduce, skunkLevel, toRecord, upgradeState, viewFor, waitingFor } from './game'
import { handCombos, parseCard, parseCards, sumPoints } from './score'
import type { Action, Combo, GameEvent, GameState, ScoringMode, SeatInfo } from './types'

const seats = (n: number): SeatInfo[] =>
  Array.from({ length: n }, (_, i) => ({ id: `p${i}`, name: `P${i}`, avatar: 'preset:fox', kind: 'human' }))

/** A deal in the discard phase with chosen hands; the starter is cut with index 0. */
function rig(o: { players?: 2 | 3; scoring?: ScoringMode; target?: 121 | 61; dealer?: number; hands: string[]; starter: string; extra?: string; scores?: number[] }): GameState {
  const players = o.players ?? 2
  const hands = o.hands.map(parseCards)
  const s = createPosition({
    config: { players, target: o.target ?? 121, scoring: o.scoring ?? 'lost' }, seats: seats(players), seed: 7,
    dealer: o.dealer ?? 1, scores: o.scores ?? Array(players).fill(0), seat0Cards: hands[0], now: 0,
  })
  const starter = parseCard(o.starter)
  const extra = o.extra ? [parseCard(o.extra)] : []
  const used = [...hands.flat(), starter, ...extra]
  s.hands = hands
  s.crib = extra
  s.history[0].dealt = hands.map(h => [...h])
  s.history[0].cribExtra = extra[0] ?? null
  s.deck = [starter, ...Array.from({ length: 52 }, (_, i) => i).filter(c => !used.includes(c))]
  return s
}

function act(s: GameState, seat: number, a: Action): GameState {
  const r = reduce(s, seat, a)
  if (!r.ok) throw new Error(`${a.type} by ${seat}: ${r.error}`)
  return r.state
}
const claim = (s: GameState, seat: number, cards: string) => act(s, seat, { type: 'claim', cards: parseCards(cards) })
const finish = (s: GameState, seat: number) => act(s, seat, { type: 'finish' })
const play = (s: GameState, seat: number, card: string) => act(s, seat, { type: 'play', card: parseCard(card) })
const last = (s: GameState) => s.events[s.events.length - 1]
const ofType = <T extends GameEvent['type']>(s: GameState, type: T) =>
  s.events.filter((e): e is Extract<GameEvent, { type: T }> => e.type === type)

/** Discards (2 players: the given throws) and cuts the rigged starter. */
function toPlay(s: GameState, throws: string[]) {
  throws.forEach((t, seat) => { s = act(s, seat, { type: 'discard', cards: parseCards(t) }) })
  return act(s, (s.dealer + 1) % s.config.players, { type: 'cutStarter', index: 0 })
}

const go = (s: GameState, seat: number) => act(s, seat, { type: 'go' })
const done = (s: GameState, seat: number) => act(s, seat, { type: 'last' })

/** Plays out the pegging: the first playable card, Can't go or Done. */
function toCount(s: GameState) {
  while (s.phase === 'play') {
    const v = viewFor(s, s.turn)
    s = act(s, s.turn, v.pegAction === 'play' ? { type: 'play', card: v.playable[0] } : { type: v.pegAction! })
  }
  return s
}

const HANDS = ['7S 10S KS QS AH 2H', '8H 9H 9C 5D AC 2C']
const THROWS = ['AH 2H', 'AC 2C']

describe('cut for deal', () => {
  it('lowest card deals and the first deal passes left', () => {
    let s = createGame({ players: 2, target: 121, scoring: 'lost' }, seats(2), 42, { now: 0 })
    expect(s.phase).toBe('cutForDeal')
    expect(waitingFor(s)).toEqual([0, 1])
    let guard = 0
    while (s.phase === 'cutForDeal' && guard++ < 50) s = act(s, waitingFor(s)[0], { type: 'cutForDeal', index: 5 })
    expect(s.phase).toBe('discard')
    const cuts = s.cuts.map(c => c! % 13)
    expect(cuts[s.dealer]).toBeLessThan(cuts[1 - s.dealer])
    expect(s.hands.map(h => h.length)).toEqual([6, 6])
    expect(s.turn).toBe(1 - s.dealer)
  })
  it('never gives two seats the same cut card', () => {
    let s = createGame({ players: 3, target: 121, scoring: 'lost' }, seats(3), 3, { now: 0 })
    s = act(s, 0, { type: 'cutForDeal', index: 10 })
    s = act(s, 1, { type: 'cutForDeal', index: 10 })
    expect(s.cuts[0]).not.toBe(s.cuts[1])
  })
})

describe('3 players', () => {
  it('deals 5 each, throws 1 each and adds one card from the deck to the crib', () => {
    const s = createPosition({ config: { players: 3, target: 121, scoring: 'warn' }, seats: seats(3), seed: 1, dealer: 2, scores: [0, 0, 0], seat0Cards: parseCards('AS 2S 3S 4S 5S') })
    expect(s.hands.map(h => h.length)).toEqual([5, 5, 5])
    expect(s.hands[0]).toEqual(parseCards('AS 2S 3S 4S 5S'))
    expect(s.crib).toHaveLength(1)
    expect(s.history[0].cribExtra).toBe(s.crib[0])
    expect(viewFor(s, 0).crib).toBeNull()
    expect(JSON.stringify(viewFor(s, 0))).not.toContain('cribExtra')
    expect(reduce(s, 0, { type: 'discard', cards: parseCards('AS 2S') }).ok).toBe(false)
    const t = act(s, 0, { type: 'discard', cards: parseCards('AS') })
    expect(t.crib).toHaveLength(2)
  })
})

describe('a whole deal in lost mode', () => {
  it('pegs 15, go, last card and counts in order', () => {
    let s = toPlay(rig({ hands: HANDS, starter: '4D' }), THROWS)
    expect(s.starter).toBe(parseCard('4D'))
    expect(s.phase).toBe('play')
    expect(waitingFor(s)).toEqual([0])
    expect(viewFor(s, 0).pegAction).toBe('play')
    expect(viewFor(s, 1).pegAction).toBeNull()
    s = play(s, 0, '7S')
    expect(s.phase).toBe('play')
    expect(waitingFor(s)).toEqual([1])
    s = play(s, 1, '8H') // 15 scores at once
    expect(ofType(s, 'claimed').pop()).toMatchObject({ seat: 1, combos: [expect.objectContaining({ kind: 'fifteen' })] })
    expect(last(s)).toMatchObject({ type: 'points', seat: 1, points: 2, reason: 'peg' })
    expect(s.scores).toEqual([0, 2])
    expect(waitingFor(s)).toEqual([0])
    s = play(s, 0, '10S')
    expect(reduce(s, 1, { type: 'play', card: parseCard('9H') })).toEqual({ ok: false, error: 'Over 31' })
    expect(reduce(s, 1, { type: 'go' }).ok).toBe(false) // a card fits
    expect(reduce(s, 1, { type: 'last' }).ok).toBe(false)
    s = play(s, 1, '5D') // 30
    // Seat 0 holds KS QS: no card fits, so the only thing it can do is say go.
    expect(viewFor(s, 0).pegAction).toBe('go')
    expect(viewFor(s, 0).playable).toEqual([])
    expect(reduce(s, 0, { type: 'play', card: parseCard('KS') }).ok).toBe(false)
    expect(reduce(s, 0, { type: 'last' }).ok).toBe(false)
    expect(ofType(s, 'go')).toEqual([])
    s = go(s, 0)
    expect(ofType(s, 'go').map(e => e.seat)).toEqual([0])
    // Back to seat 1, who played last and holds two nines it cannot play: Done for 1.
    expect(waitingFor(s)).toEqual([1])
    expect(viewFor(s, 1).pegAction).toBe('last')
    expect(reduce(s, 1, { type: 'go' }).ok).toBe(false)
    expect(reduce(s, 1, { type: 'play', card: parseCard('9H') }).ok).toBe(false)
    s = done(s, 1)
    expect(ofType(s, 'claimed').pop()!.combos).toEqual([{ kind: 'go', cards: [parseCard('5D')], points: 1 }])
    expect(s.scores).toEqual([0, 3])
    expect(s.count).toBe(0)
    expect(s.series).toBe(1)
    expect(waitingFor(s)).toEqual([0])
    s = play(s, 0, 'KS')
    s = play(s, 1, '9H')
    s = play(s, 0, 'QS') // 29, seat 1 holds a 9
    expect(viewFor(s, 1).pegAction).toBe('go')
    s = go(s, 1)
    expect(ofType(s, 'go').map(e => e.seat)).toEqual([0, 1])
    // Seat 0 has no cards left but played last: Done for the go.
    expect(viewFor(s, 0).pegAction).toBe('last')
    s = done(s, 0)
    expect(ofType(s, 'claimed').pop()!.combos.map(c => c.kind)).toEqual(['go'])
    expect(waitingFor(s)).toEqual([1])
    s = play(s, 1, '9C')
    // Seat 0 has nothing to decide: the turn comes straight back for the last card.
    expect(waitingFor(s)).toEqual([1])
    expect(viewFor(s, 1).pegAction).toBe('last')
    s = done(s, 1)
    expect(ofType(s, 'claimed').pop()!.combos.map(c => c.kind)).toEqual(['last'])
    expect(s.scores).toEqual([1, 4])
    expect(s.history[0].pegged).toEqual([1, 4])
    expect(s.history[0].pegMissed).toEqual([0, 0])

    expect(s.phase).toBe('count')
    expect(s.claim).toMatchObject({ seat: 0, item: 'hand' })
    expect(viewFor(s, 1).shownHands).toEqual([parseCards('7S 10S KS QS'), null])
    expect(viewFor(s, 0).claim!.available).toBeNull()
    s = finish(s, 0)
    expect(s.phase).toBe('reveal')
    expect(viewFor(s, 1).claim!.available).not.toBeNull()
    s = act(act(s, 0, { type: 'ack' }), 1, { type: 'ack' })
    expect(s.claim).toMatchObject({ seat: 1, item: 'hand' })
    const h1 = sumPoints(handCombos(parseCards('8H 9H 9C 5D'), parseCard('4D'), false))
    s = claim(s, 1, '9H 9C')
    s = finish(s, 1)
    expect(s.history[0].hands[1]).toEqual({ available: h1, taken: 2 })
    s = act(act(s, 1, { type: 'ack' }), 0, { type: 'ack' })
    expect(s.claim).toMatchObject({ seat: 1, item: 'crib' })
    expect(viewFor(s, 0).crib).toEqual(parseCards('AH AC 2H 2C').sort((a, b) => a % 13 - b % 13 || a - b))
    s = finish(s, 1)
    s = act(act(s, 0, { type: 'ack' }), 1, { type: 'ack' })
    expect(s.phase).toBe('discard')
    expect(s.dealer).toBe(0)
    expect(s.dealNo).toBe(2)
    expect(s.history).toHaveLength(2)
    expect(s.history[0].scoresAfter).toEqual(s.scores)
  })

  it('rejects illegal actions without changing anything', () => {
    const s = toPlay(rig({ hands: HANDS, starter: '4D' }), THROWS)
    const bad: [number, unknown][] = [
      [1, { type: 'play', card: parseCard('8H') }], [0, { type: 'play', card: parseCard('8H') }],
      [0, { type: 'play', card: 99 }], [0, { type: 'play', card: '7S' }], [0, { type: 'finish' }], [0, { type: 'ack' }],
      [0, { type: 'claim', cards: [] }], [0, null], [0, 'play'], [0, {}], [7, { type: 'play', card: 6 }], [-1, { type: 'ack' }],
      [0, { type: 'discard', cards: { length: 2 } }], [0, { type: 'cutStarter', index: NaN }],
    ]
    for (const [seat, a] of bad) expect(reduce(s, seat, a as Action).ok).toBe(false)
    const d = rig({ hands: HANDS, starter: '4D' })
    for (const cards of [[0, 0], [parseCard('8H'), parseCard('9H')], [1], [parseCard('AH'), parseCard('2H'), parseCard('7S')], 'AH'])
      expect(reduce(d, 0, { type: 'discard', cards } as Action).ok).toBe(false)
  })
})

describe('warn mode', () => {
  it('warns once, then ends the claim', () => {
    let s = toCount(toPlay(rig({ scoring: 'warn', hands: ['7S 8D KS QH AH 2H', '8H 9H 9C 5D AC 2C'], starter: '4D' }), THROWS))
    expect(s.claim).toMatchObject({ seat: 0, warned: false })
    s = finish(s, 0)
    expect(s.phase).toBe('count')
    expect(s.claim!.warned).toBe(true)
    s = claim(s, 0, '7S 8D')
    s = finish(s, 0)
    expect(s.phase).toBe('reveal')
    expect(s.history[0].hands[0]).toEqual({ available: 2, taken: 2 })
  })
  it('ends at once when everything is claimed', () => {
    let s = toCount(toPlay(rig({ scoring: 'warn', hands: ['7S 8D KS QH AH 2H', '8H 9H 9C 5D AC 2C'], starter: '4D' }), THROWS))
    s = finish(claim(s, 0, '7S 8D'), 0)
    expect(s.phase).toBe('reveal')
  })
})

describe('muggins', () => {
  it('has nothing to take in pegging: every point scores itself', () => {
    let s = toPlay(rig({ scoring: 'muggins', hands: HANDS, starter: '4D' }), THROWS)
    s = play(s, 0, '7S')
    s = play(s, 1, '8H')
    expect(s.scores).toEqual([0, 2])
    expect(reduce(s, 0, { type: 'claim', cards: parseCards('7S 8H') }).ok).toBe(false)
    expect(s.history[0].muggins).toEqual([0, 0])
  })
  it('lets opponents take missed hand points, then reveals', () => {
    let s = toCount(toPlay(rig({ scoring: 'muggins', hands: ['7S 8D KS QH AH 2H', '8H 9H 9C 5D AC 2C'], starter: '4D' }), THROWS))
    s = finish(s, 0)
    expect(s.phase).toBe('muggins')
    expect(waitingFor(s)).toEqual([1])
    expect(viewFor(s, 1).claim!.available).toBeNull()
    expect(reduce(s, 0, { type: 'claim', cards: parseCards('7S 8D') }).ok).toBe(false)
    const before = s.scores
    s = claim(s, 1, '7S 8D')
    expect(s.claim!.taken[1]).toHaveLength(1)
    expect(s.scores).toEqual(before)
    s = finish(s, 1)
    expect(last(s)).toMatchObject({ type: 'points', seat: 1, points: 2, reason: 'muggins' })
    expect(s.history[0].mugginsFrom).toEqual([2, 0]) // seat 0 missed them
    expect(s.phase).toBe('reveal')
    expect(waitingFor(s)).toEqual([0, 1])
  })
  it('a deal saved before mugginsFrom existed still plays and is not given one', () => {
    let s = toCount(toPlay(rig({ scoring: 'muggins', hands: ['7S 8D KS QH AH 2H', '8H 9H 9C 5D AC 2C'], starter: '4D' }), THROWS))
    const { mugginsFrom: _, ...old } = s.history[0]
    s = { ...s, history: [old] }
    s = finish(claim(finish(s, 0), 1, '7S 8D'), 1)
    expect(s.history[0].muggins).toEqual([0, 2])
    expect(s.history[0].mugginsFrom).toBeUndefined()
  })
  it('always goes through muggins even with nothing missed', () => {
    let s = toCount(toPlay(rig({ scoring: 'muggins', hands: HANDS, starter: '4D' }), THROWS))
    s = finish(s, 0)
    expect(s.phase).toBe('muggins')
  })
})

describe('winning', () => {
  it('his heels can win the game', () => {
    // Given at the cut: the dealer does not have to tap the jack.
    const s = toPlay(rig({ hands: HANDS, starter: 'JD', scores: [100, 119] }), THROWS)
    expect(s.events.some(e => e.type === 'claimed' && e.seat === 1 && e.combos[0].kind === 'heels')).toBe(true)
    expect(s.phase).toBe('gameOver')
    expect(s.winner).toBe(1)
    expect(s.scores).toEqual([100, 121])
    expect(s.prevScores[1]).toBe(119)
    expect(s.history[0].heels).toBe(true)
    expect(waitingFor(s)).toEqual([])
    expect(toRecord(s, 'local', 0, 5)).toMatchObject({ winner: 1, skunks: [0, 0], endedAt: 5, mySeat: 0 })
  })
  it('heels without winning moves on to play', () => {
    const s = toPlay(rig({ hands: HANDS, starter: 'JD' }), THROWS)
    expect(s.phase).toBe('play')
    expect(s.scores).toEqual([0, 2])
    expect(s.history[0].heels).toBe(true)
  })
  it('a game saved while waiting for his heels still takes the dealer\'s tap', () => {
    const cut = toPlay(rig({ hands: HANDS, starter: 'JD' }), THROWS)
    let s: typeof cut = { ...cut, phase: 'heels', scores: [0, 0], turn: 1 }
    expect(waitingFor(s)).toEqual([1])
    expect(reduce(s, 1, { type: 'finish' }).ok).toBe(false)
    expect(reduce(s, 0, { type: 'claim', cards: [parseCard('JD')] }).ok).toBe(false)
    s = claim(s, 1, 'JD')
    expect(s.phase).toBe('play')
    expect(s.scores).toEqual([0, 2])
  })
  it('a hand can win mid-count, capped at the target', () => {
    let s = toCount(toPlay(rig({ target: 61, hands: ['7S 8S 8D QS AH 2H', '8H 9H 9C 5D AC 2C'], starter: '4D' }), THROWS))
    s = { ...s, scores: [59, 20] }
    s = claim(s, 0, '7S 8S')
    s = claim(s, 0, '7S 8D')
    s = claim(s, 0, '8S 8D')
    s = finish(s, 0)
    expect(s.phase).toBe('gameOver')
    expect(s.scores).toEqual([61, 20])
    expect(ofType(s, 'points').pop()).toMatchObject({ from: 59, to: 61, points: 6 })
    expect(s.history[0].hands).toEqual([{ available: 6, taken: 6 }, null])
    expect(s.history[0].crib).toBeNull()
    const v = viewFor(s, 1)
    expect(v.history).toHaveLength(1)
    expect(toRecord(s, 'bot', 1, 9).skunks).toEqual([0, 1])
  })
  it('skunk levels', () => {
    expect([121, 91, 90, 61, 60, 0].map(x => skunkLevel(x, 121))).toEqual([0, 0, 1, 1, 2, 2])
    expect([61, 31, 30, 0].map(x => skunkLevel(x, 61))).toEqual([0, 0, 1, 1])
  })
})

describe('pegging', () => {
  it('31 by the last card of the deal scores 2 and goes straight to the count', () => {
    let s = toPlay(rig({ hands: ['KS QS 5S 6S 2D 3D', 'KH AH 10H 10D 4D 7D'], starter: '8C' }), ['2D 3D', '4D 7D'])
    s = play(s, 0, 'KS')
    s = play(s, 1, 'KH') // pair
    s = play(s, 0, 'QS') // 30
    expect(viewFor(s, 1).pegAction).toBe('play')
    expect(viewFor(s, 1).playable).toEqual([parseCard('AH')])
    s = play(s, 1, 'AH') // 31: 2, and a new series at once with no go point
    expect(ofType(s, 'claimed').pop()!.combos.map(c => c.kind)).toEqual(['thirtyone'])
    expect(s.scores).toEqual([0, 4])
    expect(s).toMatchObject({ phase: 'play', series: 1, count: 0, turn: 0 })
    s = play(s, 0, '5S')
    s = play(s, 1, '10H') // 15
    s = play(s, 0, '6S')
    s = play(s, 1, '10D') // 31 with the last card
    expect(s.scores).toEqual([0, 8])
    expect(s.phase).toBe('count')
    expect(ofType(s, 'claimed').flatMap(e => e.combos).map(c => c.kind)).not.toContain('last')
    expect(s.history[0].pegged).toEqual([0, 8])
  })
  it('3 players: go passes on, the last player plays on, seats with no cards are skipped', () => {
    let s = toPlay(rig({
      players: 3, dealer: 2, extra: '7D', starter: '8S',
      hands: ['10S KS 2S 3S AD', 'KH QH JH 9H AH', 'QC 5C AC 4C 6D'],
    }), ['AD', 'AH', '6D'])
    expect(waitingFor(s)).toEqual([0])
    s = play(s, 0, '10S')
    s = play(s, 1, 'KH')
    s = play(s, 2, 'QC') // 30
    expect(viewFor(s, 0).pegAction).toBe('go')
    s = go(s, 0)
    expect(viewFor(s, 1).pegAction).toBe('go')
    s = go(s, 1)
    // Back to seat 2, who played last and can still play: plays on for 31.
    expect(viewFor(s, 2).pegAction).toBe('play')
    expect(reduce(s, 2, { type: 'last' }).ok).toBe(false)
    s = play(s, 2, 'AC')
    expect(s.scores).toEqual([0, 0, 2])
    expect(s).toMatchObject({ series: 1, count: 0, turn: 0 })
    expect(s.gone).toEqual([false, false, false])
    s = play(s, 0, 'KS')
    s = play(s, 1, 'QH')
    s = play(s, 2, '5C') // 25
    s = play(s, 0, '2S') // 27
    // The second seat cannot go on, the third still can.
    expect(viewFor(s, 1).pegAction).toBe('go')
    s = go(s, 1)
    expect(waitingFor(s)).toEqual([2])
    expect(viewFor(s, 2).pegAction).toBe('play')
    s = play(s, 2, '4C') // 31
    expect(s.scores).toEqual([0, 0, 4])
    expect(s).toMatchObject({ series: 2, turn: 0 }) // seat 2 is out of cards; seat 0 leads
    s = play(s, 0, '3S')
    s = play(s, 1, 'JH')
    // Seats 2 and 0 have no cards: skipped without a word.
    expect(waitingFor(s)).toEqual([1])
    expect(viewFor(s, 1).pegAction).toBe('play')
    s = play(s, 1, '9H')
    expect(viewFor(s, 1).pegAction).toBe('last')
    const goes = ofType(s, 'go').length
    s = done(s, 1)
    expect(ofType(s, 'go').length).toBe(goes)
    expect(s.scores).toEqual([0, 1, 4])
    expect(s.history[0].pegged).toEqual([0, 1, 4])
    expect(s.phase).toBe('count')
    expect(s.claim).toMatchObject({ seat: 0, item: 'hand' })
  })
  it('pegging can win the game', () => {
    let s = toPlay(rig({ hands: HANDS, starter: '4D', scores: [100, 120] }), THROWS)
    s = play(s, 0, '7S')
    s = play(s, 1, '8H')
    expect(s.phase).toBe('gameOver')
    expect(s.scores).toEqual([100, 121])
  })
})

describe('games saved before pegging scored itself', () => {
  type Old = Omit<GameState, 'gone'> & { gone?: boolean[]; pegMiss: null }
  /** The old shape: a pegClaim step after `card` by `seat`, nothing pegged for it yet. */
  function oldClaim(s: GameState, seat: number, card: string, available: Combo[]): GameState {
    const c = parseCard(card)
    const { gone: _, ...rest } = s
    const old: Old = {
      ...rest, phase: 'pegClaim', pegMiss: null, played: [...s.played, { card: c, seat, series: s.series }],
      count: s.count + Math.min(c % 13 + 1, 10),
      claim: { seat, item: 'peg', claimed: [], warned: false, taken: s.seats.map(() => []), pending: [], available },
    }
    return old as unknown as GameState
  }
  it('scores the claim in full and plays on', () => {
    let s = toPlay(rig({ hands: HANDS, starter: '4D' }), THROWS)
    s = play(s, 0, '7S')
    const old = oldClaim(s, 1, '8H', [{ kind: 'fifteen', cards: parseCards('7S 8H'), points: 2 }])
    expect(waitingFor(old)).toEqual([0])
    expect(viewFor(old, 0)).toMatchObject({ phase: 'play', pegAction: 'play', scores: [0, 2] })
    const up = upgradeState(old)
    expect(up).toMatchObject({ phase: 'play', turn: 0, claim: null, scores: [0, 2], gone: [false, false] })
    expect(up.history[0].pegged).toEqual([0, 2])
    expect('pegMiss' in up).toBe(false)
    expect(upgradeState(up)).toBe(up)
    s = toCount(play(old, 0, '10S'))
    expect(s.phase).toBe('count')
  })
  it('a claim that ended the series gives its go and starts the next', () => {
    let s = toPlay(rig({ hands: HANDS, starter: '4D' }), THROWS)
    s = play(play(play(s, 0, '7S'), 1, '8H'), 0, '10S')
    const old = oldClaim(s, 1, '5D', [{ kind: 'go', cards: parseCards('5D'), points: 1 }])
    const up = upgradeState(old)
    expect(up).toMatchObject({ phase: 'play', series: 1, count: 0, turn: 0, scores: [0, 3] })
    expect(toCount(up).phase).toBe('count')
  })
  it('an old game in play works out who said go', () => {
    let s = toPlay(rig({ hands: HANDS, starter: '4D' }), THROWS)
    s = go(play(play(play(play(s, 0, '7S'), 1, '8H'), 0, '10S'), 1, '5D'), 0)
    const { gone: _, ...rest } = s
    const old = { ...rest, pegMiss: null } as unknown as GameState
    expect(upgradeState(old).gone).toEqual([true, false])
    expect(viewFor(old, 1).pegAction).toBe('last')
    expect(toCount(old).phase).toBe('count')
  })
})
