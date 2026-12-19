import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createGame } from '../engine/game'
import { sameSide } from '../engine/sides'
import type { SeatInfo } from '../engine/types'
import { memoryNet, type MemoryNet } from './memory'
import { writeSaved } from './saved'
import { joinSession, resumeSaved } from './session'
import {
  autoplay, checkNoLeaks, checkViewsValid, CONFIG3, CONFIG6, everyoneReady, finished, helloFrom, phone, roomOf, tick, until, view,
} from './testkit'
import { PROTOCOL, type GameSession, type WireMessage } from './types'

// Rooms of up to six, pairs, and five in pairs: two phones on one seat. Checks on the new fields are in security.test.ts.

let net: MemoryNet
beforeEach(() => {
  vi.useFakeTimers()
  net = memoryNet()
})
afterEach(() => {
  vi.useRealTimers()
})

const ids = (s: GameSession) => s.getSnapshot().lobby!.seats.map(x => x?.id ?? null)
const playing = (...s: GameSession[]) => () => s.every(x => x.getSnapshot().status === 'playing')
const all = (people: (GameSession | null)[]) => people.filter((p): p is GameSession => p !== null)
/** Each guest's transport id, mapped to the game seat it plays. */
const seatsOfPeers = (people: (GameSession | null)[]) => {
  const m = new Map<string, number>()
  people.forEach((p, i) => {
    if (i > 0 && p) m.set(helloFrom(net, i + 1), view(p).seat)
  })
  return m
}

describe('rooms of four, five and six without pairs', () => {
  for (const layout of [['g', 'b', 'g'], ['g', 'g', 'b', 'g'], ['b', 'g', 'g', 'b', 'g']] as ('g' | 'b')[][]) {
    const n = layout.length + 1
    it(`${n} people play a whole game, every phone in step`, async () => {
      const { host, people, phones } = await roomOf(net, layout)
      host.start()
      await until(playing(...all(people)))
      expect(view(host).config).toMatchObject({ players: n })
      expect(view(host).config.pairs).toBeUndefined()
      // Nobody moves: the person in place i plays seat i.
      people.forEach((p, i) => p && expect(p.getSnapshot().mySeats).toEqual([i]))
      const p = autoplay(all(people))
      await until(finished(...all(people)), 600_000)
      p.stop()
      expect(p.errors).toEqual([])
      for (const g of all(people)) expect(view(g).scores).toEqual(view(host).scores)
      expect(phones.map(x => x.records.length)).toEqual(phones.map(() => 1))
      checkViewsValid(net)
      checkNoLeaks(net, seatsOfPeers(people), phones[0].records[0])
    })
  }
})

describe('pairs with four and six', () => {
  it('four: the first pairs with the second, partners sit opposite and end level', async () => {
    const { host, people, phones } = await roomOf(net, ['g', 'g', 'g'])
    host.setConfig({ ...CONFIG6, pairs: true })
    await until(() => people[1]!.getSnapshot().lobby?.config.pairs === true)
    host.start()
    await until(playing(...all(people)))
    // Places A B C D sit as A C B D.
    expect(view(host).seats.map(s => s.id)).toEqual(['player1', 'player3', 'player2', 'player4'])
    expect(view(host).config).toMatchObject({ players: 4, pairs: true })
    expect(people.map(p => p!.getSnapshot().mySeats[0])).toEqual([0, 2, 1, 3])
    // The room now lists the people in table order, and each guest was told its place.
    expect(ids(host)).toEqual(['player1', 'player3', 'player2', 'player4'])
    await until(() => people[2]!.getSnapshot().lobby!.seats[1]?.id === 'player3')
    const p = autoplay(all(people))
    await until(finished(...all(people)), 600_000)
    p.stop()
    expect(p.errors).toEqual([])
    const v = view(host)
    expect(v.scores[0]).toBe(v.scores[2])
    expect(v.scores[1]).toBe(v.scores[3])
    // Partners won or lost together.
    const won = phones.map(ph => {
      const r = ph.records[0]
      return sameSide(r.config, r.mySeat, r.winner)
    })
    expect(phones.map(ph => ph.records[0].mySeat)).toEqual([0, 2, 1, 3])
    expect(won[0]).toBe(won[1])
    expect(won[2]).toBe(won[3])
    expect(won[0]).not.toBe(won[2])
    checkViewsValid(net)
  })

  it('six with computer players: three pairs in place order', async () => {
    const { host, people } = await roomOf(net, ['b', 'g', 'g', 'b', 'g'])
    host.setConfig({ ...CONFIG6, pairs: true })
    host.start()
    await until(playing(...all(people)))
    const v = view(host)
    expect(v.config).toMatchObject({ players: 6, pairs: true })
    // A B C D E F sit as A C E B D F: host with the first bot, players 3 and 4, the second bot with player 6.
    expect(v.seats.map(s => s.id.startsWith('bot') ? 'bot' : s.id)).toEqual(['player1', 'player3', 'bot', 'bot', 'player4', 'player6'])
    expect([people[2], people[3], people[5]].map(p => p!.getSnapshot().mySeats[0])).toEqual([1, 4, 5])
    const p = autoplay(all(people))
    await until(finished(...all(people)), 600_000)
    p.stop()
    expect(p.errors).toEqual([])
    const s = view(host).scores
    expect([s[0], s[1], s[2]]).toEqual([s[3], s[4], s[5]])
    for (const g of all(people)) expect(view(g).scores).toEqual(s)
  })

  it('pairs chosen but only two or three people: a game for each of them', async () => {
    const { host, people } = await roomOf(net, ['g', 'b'])
    host.setConfig({ ...CONFIG6, pairs: true })
    host.start()
    await until(playing(...all(people)))
    expect(view(host).config).toEqual({ ...CONFIG6, players: 3 })
    expect(view(host).seats.some(s => s.mate)).toBe(false)
    // The choice is kept for the room.
    expect(host.getSnapshot().lobby!.config.pairs).toBe(true)
    const p = autoplay(all(people))
    await until(finished(...all(people)), 400_000)
    p.stop()
    expect(p.errors).toEqual([])
  })
})

describe('choosing partners', () => {
  it('swapping places changes who pairs with whom, and guests keep their ready mark and learn their place', async () => {
    const { host, people } = await roomOf(net, ['g', 'g', 'g'])
    const [, g1, g2, g3] = people as GameSession[]
    host.setConfig({ ...CONFIG6, pairs: true })
    host.swapSeats(1, 2)
    await until(() => g1.getSnapshot().mySeats[0] === 2 && g2.getSnapshot().mySeats[0] === 1)
    expect(ids(host).slice(0, 4)).toEqual(['player1', 'player3', 'player2', 'player4'])
    expect(host.getSnapshot().lobby!.ready.slice(0, 4)).toEqual([true, true, true, true])
    // Into an open place and back, and with a computer player.
    host.swapSeats(3, 5)
    await until(() => g3.getSnapshot().mySeats[0] === 5)
    expect(ids(host)[3]).toBeNull()
    host.addBot(3, 'easy')
    host.swapSeats(5, 3)
    await until(() => g3.getSnapshot().mySeats[0] === 3)
    expect(ids(host)[5]).toMatch(/^bot-/)
    host.removeSeat(5)
    // Refused: the host's place, places out of range, and from a guest.
    const before = ids(host)
    host.swapSeats(0, 1)
    host.swapSeats(1, 6)
    host.swapSeats(1.5, 2)
    g1.swapSeats(1, 2)
    await tick(200)
    expect(ids(host)).toEqual(before)
    // A guest's ready mark is still its own after moving.
    g1.setReady(false)
    await until(() => host.getSnapshot().lobby!.ready[2] === false)
    expect(host.getSnapshot().lobby!.ready[1]).toBe(true)
    g1.setReady(true)
    await until(() => everyoneReady(host))
    host.start()
    await until(playing(host, g1, g2, g3))
    // Places host, player3, player2, player4: host pairs with player 3.
    expect(view(host).seats.map(s => s.id)).toEqual(['player1', 'player2', 'player3', 'player4'])
    expect(sameSide(view(host).config, 0, g2.getSnapshot().mySeats[0])).toBe(true)
    // Not once the game is on.
    host.swapSeats(1, 2)
    await tick(100)
    expect(view(host).seats.map(s => s.id)).toEqual(['player1', 'player2', 'player3', 'player4'])
  })
})

describe('five in pairs: two phones, one hand', () => {
  /** Host and players 2 to 5: the host shares seat 0 with player 2, players 3 and 4 share seat 1, player 5 plays alone. */
  async function five() {
    const room = await roomOf(net, ['g', 'g', 'g', 'g'])
    room.host.setConfig({ ...CONFIG6, pairs: true })
    room.host.start()
    await until(playing(...room.guests))
    const [host, g2, g3, g4, g5] = room.people as GameSession[]
    return { ...room, host, g2, g3, g4, g5 }
  }
  const who = (s: GameSession, seat: number) => {
    const x = view(s).seats[seat]
    return `${x.id}+${x.mate?.id ?? ''}`
  }

  it('three seats; partners see the same hand, each as the main player with the partner as mate', async () => {
    const { host, g2, g3, g4, g5 } = await five()
    expect(view(host).config).toEqual({ ...CONFIG6, players: 3 })
    expect([host, g2, g3, g4, g5].map(s => s.getSnapshot().mySeats[0])).toEqual([0, 0, 1, 1, 2])
    // Places in table order: host, player 3, player 5, player 2, player 4.
    expect(ids(host)).toEqual(['player1', 'player3', 'player5', 'player2', 'player4'])
    expect(who(host, 0)).toBe('player1+player2')
    expect(who(g2, 0)).toBe('player2+player1')
    expect(who(g3, 1)).toBe('player3+player4')
    expect(who(g4, 1)).toBe('player4+player3')
    // Everyone else sees them as seated.
    expect(who(g5, 0)).toBe('player1+player2')
    expect(who(g2, 1)).toBe('player3+player4')
    expect(who(g4, 2)).toBe('player5+')
    // Per seat, so the game screen can line them up with the view's seats.
    for (const s of [host, g2, g5]) {
      expect(s.getSnapshot().links).toHaveLength(3)
      expect(s.getSnapshot().emotes).toHaveLength(3)
      expect(s.getSnapshot().rematch).toHaveLength(3)
    }
    const p = autoplay([host, g3, g5], v => v.phase !== 'cutForDeal')
    await until(() => view(host).phase === 'discard')
    p.stop()
    await until(() => view(g2).phase === 'discard' && view(g4).phase === 'discard')
    expect(view(g2).hand).toEqual(view(host).hand)
    expect(view(g4).hand).toEqual(view(g3).hand)
    expect(view(g5).hand).not.toEqual(view(host).hand)
  })

  it('either partner may throw, play and count, and the lone player is unaffected', async () => {
    const { host, g2, g3, g4, g5, phones, people } = await five()
    // First the second person on each shared seat plays every move.
    const p = autoplay([g2, g4, g5])
    await until(() => view(host).dealNo >= 2, 300_000)
    p.stop()
    expect(p.errors).toEqual([])
    // Then the other one.
    const q = autoplay([host, g3, g5])
    const deal = view(host).dealNo
    await until(() => view(host).dealNo >= deal + 1 || view(host).phase === 'gameOver', 300_000)
    q.stop()
    expect(q.errors).toEqual([])
    // Then all of them at once, racing each other, to the end.
    const r = autoplay([host, g2, g3, g4, g5])
    await until(finished(host, g2, g3, g4, g5), 600_000)
    r.stop()
    expect(r.errors).toEqual([])
    for (const g of [g2, g3, g4, g5]) expect(view(g).scores).toEqual(view(host).scores)
    expect(phones.map(x => x.records.length)).toEqual([1, 1, 1, 1, 1])
    // Each phone's record has its own person as the seat's main player.
    expect(phones[1].records[0].seats[0].id).toBe('player2')
    expect(phones[1].records[0].mySeat).toBe(0)
    expect(phones[3].records[0].seats[1].id).toBe('player4')
    checkViewsValid(net)
    checkNoLeaks(net, seatsOfPeers(people), phones[0].records[0])
  })

  it('the partner who moves second is told so and carries on', async () => {
    const { host, g3, g4, g5 } = await five()
    const p = autoplay([host, g3, g5], v => v.phase === 'discard')
    await until(() => view(host).phase === 'discard')
    p.stop()
    await until(() => view(g3).phase === 'discard' && view(g4).phase === 'discard')
    const rev = view(host).rev
    // Both throw from the same view, a different card each.
    expect(g3.act(1, { type: 'discard', cards: [view(g3).hand[0]] })).toBeNull()
    expect(g4.act(1, { type: 'discard', cards: [view(g4).hand[1]] })).toBeNull()
    await until(() => g3.getSnapshot().notice !== null || g4.getSnapshot().notice !== null)
    await tick(500)
    expect(view(host).rev).toBe(rev + 1)
    expect(view(host).discarded[1]).toBe(true)
    const notices = [g3, g4].map(g => g.getSnapshot().notice)
    expect(notices.filter(Boolean)).toHaveLength(1)
    expect(notices.find(Boolean)!.error).toBe('Your partner moved first')
    expect(view(g3).hand).toEqual(view(g4).hand)
    expect(view(g3).hand).toHaveLength(4)
    // Nothing is left pending on either phone: both carry on.
    await tick(8_000)
    expect(view(host).rev).toBe(rev + 1)
    const q = autoplay([host, g3, g4, g5])
    await until(() => view(host).rev > rev + 15)
    q.stop()
    expect(q.errors).toEqual([])
  })

  it('one partner dropping brings no computer in; both dropping does; then both are back', async () => {
    const { host, g2, g3, g4, g5, phones } = await five()
    const p = autoplay([host, g2, g3, g5])
    await until(() => view(host).rev > 10)
    p.stop()
    // Player 4 goes: player 3 still plays seat 1, which is not lost.
    phones[3].offline(true)
    await tick(LOST)
    expect(host.getSnapshot().links).toEqual(['ok', 'ok', 'ok'])
    const p2 = autoplay([host, g2, g3, g5])
    const rev = view(host).rev
    await until(() => view(host).rev > rev + 10)
    p2.stop()
    // Player 3 stops playing: seat 1 waits for them, and the host cannot hand it to the computer.
    const q = autoplay([host, g2, g5])
    await until(() => view(host).waitingFor.includes(1) && !view(host).waitingFor.some(s => s !== 1), 60_000)
    let stuck = view(host).rev
    host.substituteBot(1)
    await tick(3_000)
    expect(view(host).rev).toBe(stuck)
    // Player 3 goes too: now seat 1 is lost, and a computer may cover.
    phones[2].offline(true)
    await until(() => host.getSnapshot().links[1] === 'lost', 20_000)
    await until(() => g5.getSnapshot().links[1] === 'lost', 5_000)
    expect(host.getSnapshot().links[2]).toBe('ok')
    expect(g5.getSnapshot().status).toBe('playing')
    stuck = view(host).rev
    host.substituteBot(1)
    await until(() => view(host).rev > stuck + 3 || view(host).phase === 'gameOver', 60_000)
    // One of them comes back: the seat is theirs again.
    phones[2].offline(false)
    phones[3].offline(false)
    await until(() => host.getSnapshot().links[1] === 'ok', 90_000)
    await until(() => g3.getSnapshot().status !== 'reconnecting' && g4.getSnapshot().status !== 'reconnecting', 90_000)
    q.stop()
    const r = autoplay([host, g2, g3, g4, g5])
    await until(finished(host, g2, g3, g4, g5), 600_000)
    r.stop()
    expect(r.errors).toEqual([])
    expect(view(g4).scores).toEqual(view(host).scores)
  })

  it('emotes and rematch wishes from either partner show on their seat; a rematch keeps the pairs', async () => {
    const { host, g2, g3, g4, g5 } = await five()
    g4.emote(1, 'gg')
    await until(() => g5.getSnapshot().emotes[1]?.emote === 'gg' && g3.getSnapshot().emotes[1]?.emote === 'gg')
    expect(host.getSnapshot().emotes[1]).toEqual({ emote: 'gg', n: 1 })
    // An emote for a seat that is not theirs is ignored.
    g4.emote(0, 'laugh')
    await tick(800)
    expect(host.getSnapshot().emotes[0]).toBeNull()
    const p = autoplay([host, g2, g3, g4, g5])
    await until(finished(host, g2, g3, g4, g5), 600_000)
    p.stop()
    const id = view(host).id
    host.requestRematch()
    g4.requestRematch()
    await until(() => g5.getSnapshot().rematch[1] && g5.getSnapshot().rematch[0])
    expect(host.getSnapshot().status).toBe('finished')
    g5.requestRematch()
    await until(() => [host, g2, g3, g4, g5].every(s => s.getSnapshot().status === 'playing' && view(s).id !== id))
    expect(who(g2, 0)).toBe('player2+player1')
    expect(who(g4, 1)).toBe('player4+player3')
    expect(view(g5).config.players).toBe(3)
  })

  it('the host can reload and a guest can rejoin, mid-game', async () => {
    const { host, g2, g3, g4, g5, phones } = await five()
    const p = autoplay([host, g2, g3, g4, g5])
    await until(() => view(host).rev > 20)
    p.stop()
    await tick(300)
    const rev = view(host).rev
    const resumed = resumeSaved(phones[0].reload())!
    await tick(10)
    expect(view(resumed).rev).toBe(rev)
    expect(who(resumed, 0)).toBe('player1+player2')
    await until(() => resumed.getSnapshot().links.every(l => l === 'ok') && [g2, g3, g4, g5].every(g => g.getSnapshot().status === 'playing'), 90_000)
    // The second person on seat 1 reloads too.
    const back = resumeSaved(phones[3].reload())!
    await until(() => back.getSnapshot().status === 'playing')
    expect(back.getSnapshot().mySeats).toEqual([1])
    expect(who(back, 1)).toBe('player4+player3')
    const q = autoplay([resumed, g2, g3, back, g5])
    await until(finished(resumed, g2, g3, back, g5), 600_000)
    q.stop()
    expect(q.errors).toEqual([])
    expect(phones.map(x => x.records.length)).toEqual([1, 1, 1, 1, 1])
  })
})

/** Long enough for the host to treat a silent phone as gone. */
const LOST = 14_000

describe('versions and old saves', () => {
  it('a phone on the previous version is refused politely, both ways', async () => {
    expect(PROTOCOL).toBe(5)
    const { code } = await roomOf(net, [])
    // An old guest says protocol 4 to a new host.
    const t = net.connect(`game:${code}`, null)
    const replies: WireMessage[] = []
    t.onMessage(m => m.t === 'refuse' && replies.push(m))
    t.onPeerJoin(p => t.send({ t: 'hello', protocol: 4, profile: { id: 'old1', name: 'Old', avatar: '' } }, p))
    await until(() => replies.length > 0)
    expect(replies[0]).toEqual({ t: 'refuse', error: 'version' })
    // A new guest meets an old host, which refuses anything but its own protocol.
    const old = net.device('oldhost')('game:QRTVW', null)
    old.onMessage((m, from) => m.t === 'hello' && m.protocol !== 4 && old.send({ t: 'refuse', error: 'version' }, from))
    const g = joinSession(phone(net, 7).deps, 'QRTVW')
    await until(() => g.getSnapshot().status === 'failed')
    expect(g.getSnapshot().error).toBe('version')
  })

  it('a hosted three-player game saved by the previous version resumes and finishes', async () => {
    const [a, b] = [phone(net, 1), phone(net, 2)]
    const seats: SeatInfo[] = [
      { id: 'player1', name: 'Player 1', avatar: 'preset:fox', kind: 'human' },
      { id: 'player2', name: 'Player 2', avatar: 'preset:fox', kind: 'human' },
      { id: 'bot-x', name: 'Easy bot', avatar: 'preset:bot-easy', kind: 'bot', botLevel: 'easy' },
    ]
    const state = createGame(CONFIG3, seats, 3, { id: 'oldgame', now: 1 })
    writeSaved(a.kv, {
      v: 1, kind: 'host', at: Date.now(), code: 'KTRBW', profileId: 'player1',
      lobby: { code: 'KTRBW', config: CONFIG3, seats, ready: [true, true, true] },
      state, subs: [], lastActRev: [-1, -1, -1], endedAt: null, users: { player2: b.user },
    })
    const host = resumeSaved(a.deps)!
    await tick(10)
    expect(view(host).id).toBe('oldgame')
    const guest = joinSession(b.deps, 'KTRBW')
    await until(() => guest.getSnapshot().status === 'playing')
    expect(guest.getSnapshot().mySeats).toEqual([1])
    const p = autoplay([host, guest])
    await until(finished(host, guest), 400_000)
    p.stop()
    expect(p.errors).toEqual([])
    expect(b.records[0].mySeat).toBe(1)
  })
})
