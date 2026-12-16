import type { SeatInfo } from '../../engine/types'
import { isLive, savedStage, type Saved } from '../../net/saved'
import type { SessionSnapshot } from '../../net/types'

/** What starting a new game would cost: the game or room this device is in now. */
export interface StartRisk {
  stage: 'lobby' | 'game'
  players: string[]
  /** Empty in a room. */
  scores: number[]
  code: string | null
  isHost: boolean
  /** This device hosts other people, so leaving ends the game (or closes the room) for them too. */
  endsForOthers: boolean
}

const humanBesides = (seats: (SeatInfo | null)[], me: number) => seats.some((s, i) => i !== me && s?.kind === 'human')

/** A live session that has not finished. A room nobody else has joined, or one still connecting, costs nothing. */
export function riskOfSession(s: SessionSnapshot): StartRisk | null {
  if (s.status === 'finished' || s.status === 'failed') return null
  const view = s.views[s.mySeats[0]]
  if (view) {
    if (view.phase === 'gameOver') return null
    return {
      stage: 'game', players: view.seats.map(x => x.name), scores: [...view.scores], code: s.code, isHost: s.isHost,
      endsForOthers: s.isHost && humanBesides(view.seats, view.seat),
    }
  }
  if (!s.lobby) return null
  const others = humanBesides(s.lobby.seats, s.mySeats[0] ?? 0)
  if (!others) return null
  return {
    stage: 'lobby', players: s.lobby.seats.flatMap(x => (x ? [x.name] : [])), scores: [], code: s.code, isHost: s.isHost,
    endsForOthers: s.isHost,
  }
}

/** The game in this device's one save slot, if it is still worth continuing. Finished games cost nothing. */
export function riskOfSaved(s: Saved | null, now = Date.now()): StartRisk | null {
  if (!s || !isLive(s, now)) return null
  const stage = savedStage(s)
  if (stage === 'over') return null
  if (s.kind === 'local') {
    return { stage, players: s.state.seats.map(x => x.name), scores: [...s.state.scores], code: null, isHost: false, endsForOthers: false }
  }
  if (s.kind === 'guest') return { stage, players: [...s.players], scores: stage === 'game' ? [...s.scores] : [], code: s.code, isHost: false, endsForOthers: false }
  const seats = s.state ? s.state.seats : s.lobby.seats
  const others = humanBesides(seats, 0)
  if (stage === 'lobby' && !others) return null
  return {
    stage, players: seats.flatMap(x => (x ? [x.name] : [])), scores: s.state ? [...s.state.scores] : [], code: s.code, isHost: true,
    endsForOthers: others,
  }
}

export function startRisk(active: SessionSnapshot | null, saved: Saved | null, now = Date.now()): StartRisk | null {
  return (active && riskOfSession(active)) ?? riskOfSaved(saved, now)
}

/** Joining a room this device is already in, live or saved, continues it instead of starting again. */
export function sameRoom(active: SessionSnapshot | null, saved: Saved | null, code: string, now = Date.now()): 'active' | 'saved' | null {
  if (active && active.code === code && active.status !== 'failed') return 'active'
  if (saved && saved.kind !== 'local' && saved.code === code && isLive(saved, now) && savedStage(saved) !== 'over') return 'saved'
  return null
}

/** Screen for a live session: the room until the game has started, else the game. */
export function routeOfSession(s: SessionSnapshot): '#/lobby' | '#/game' {
  return s.mode === 'online' && s.status !== 'finished' && !Object.keys(s.views).length ? '#/lobby' : '#/game'
}

/** Screen for a save about to be resumed. A guest in a game that has moved back to the room is sent on by GameRoute. */
export const routeOfSaved = (s: Saved): '#/lobby' | '#/game' => (savedStage(s) === 'lobby' ? '#/lobby' : '#/game')
