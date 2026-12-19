import { throwLoss } from '../ai/discard'
import { sameSide } from '../engine/sides'
import { peopleCount } from '../engine/table'
import type { GameRecord } from '../engine/types'
import { iWon, marginOf, opponentsOf, otherSkunks } from './mine'
import type { DailyResult, Stats, StatsFilter } from './types'

const DAY = 86_400_000

/**
 * Expected points given up, for each deal of a game, by game id and seat. Costly to work out (every other throw with
 * every starter), and a saved deal never changes.
 */
const lossCache = new Map<string, (number | null)[]>()
const MAX_CACHED_GAMES = 8000

function lossesOf(r: GameRecord): (number | null)[] {
  const key = `${r.id}#${r.mySeat}`
  let list = lossCache.get(key)
  if (!list) {
    if (lossCache.size >= MAX_CACHED_GAMES) lossCache.clear()
    lossCache.set(key, list = [])
  }
  return list
}

function dealLoss(r: GameRecord, i: number, list: (number | null)[]): number | null {
  const known = list[i]
  if (known !== undefined) return known
  const deal = r.history[i]
  let loss: number | null = null
  if (deal.dealt[r.mySeat]?.length && deal.thrown[r.mySeat]?.length) {
    try {
      loss = throwLoss(deal, r.mySeat, r.config.players, r.config.pairs)
    } catch {
      loss = null
    }
  }
  list[i] = loss
  return loss
}

const isAnalysed = (r: GameRecord) => {
  const list = lossesOf(r)
  for (let i = 0; i < r.history.length; i++) if (list[i] === undefined) return false
  return true
}
/** True if computeStats can give the discard figures without working any out. */
export const throwsAnalysed = (records: GameRecord[]) => records.every(isAnalysed)

/** Most work done at once, in ms, so that taps still get an answer at once. */
const SLICE_MS = 6

/** Works out the discard figures of these games a little at a time, then calls `done`. Returns a cancel function. */
export function analyseThrows(records: GameRecord[], done: () => void): () => void {
  let at = 0, deal = 0
  let timer = setTimeout(run, 0)
  function run() {
    const end = performance.now() + SLICE_MS
    while (at < records.length) {
      const r = records[at]
      const list = lossesOf(r)
      for (; deal < r.history.length; deal++) {
        if (performance.now() > end) {
          timer = setTimeout(run, 0)
          return
        }
        dealLoss(r, deal, list)
      }
      at++
      deal = 0
    }
    done()
  }
  return () => clearTimeout(timer)
}

/** A running total that answers null when nothing was added. */
class Mean {
  sum = 0
  n = 0
  add(x: number) { this.sum += x; this.n++ }
  get value(): number | null { return this.n ? this.sum / this.n : null }
}

function included(r: GameRecord, f: StatsFilter, cutoff: number): boolean {
  // A daily position played out is not a whole game; the daily summary covers it.
  if (r.mode === 'daily' || r.mySeat < 0 || r.mySeat >= r.seats.length) return false
  if (r.endedAt < cutoff) return false
  const people = peopleCount(r.seats)
  if (f.players !== 'all' && (f.players === 4 ? people < 4 : people !== f.players)) return false
  const others = opponentsOf(r)
  if (f.mode === 'friends' && !others.every(s => s.kind === 'human')) return false
  if (f.mode === 'bots' && !others.some(s => s.kind === 'bot')) return false
  if (f.opponentId !== undefined && !others.some(s => s.id === f.opponentId)) return false
  return true
}

/**
 * 'me' is each record's mySeat. Points averages use points taken (what was pegged); bestHand, hands20Plus and
 * the histogram use points available. A daily-mode record is left out. Skunks and doubles count each opponent
 * skunked in games I won. mugginsWon is points gained, mugginsLost points opponents took from what I missed
 * (for older deals without mugginsFrom, an estimate never more than I actually missed that deal).
 * The discard figures are slow the first time: pass `throws` false to leave them null.
 */
export function computeStats(records: GameRecord[], filter: StatsFilter, now: number = Date.now(), throws = true): Stats {
  const cutoff = filter.days === 'all' ? -Infinity : now - filter.days * DAY
  const list = records.filter(r => included(r, filter, cutoff)).sort((a, b) => a.endedAt - b.endedAt || a.startedAt - b.startedAt)

  const s: Stats = {
    games: list.length, wins: 0, losses: 0, winRate: null, streak: 0, bestStreak: 0,
    skunksGiven: 0, doubleSkunksGiven: 0, skunksTaken: 0, doubleSkunksTaken: 0,
    avgMargin: null, biggestWin: null,
    avgHand: null, avgHandDealer: null, avgHandPone: null, avgCrib: null,
    avgPeg: null, avgPegDealer: null, avgPegPone: null,
    bestHand: null, bestCrib: null, hands20Plus: 0, heels: 0, deals: 0,
    pointsMissed: 0, countAccuracy: null, mugginsWon: 0, mugginsLost: 0,
    discardBest: null, discardLoss: null,
    handHistogram: new Array(30).fill(0), trend: [],
  }

  const margin = new Mean()
  const hand = new Mean(), handD = new Mean(), handP = new Mean(), crib = new Mean()
  const peg = new Mean(), pegD = new Mean(), pegP = new Mean()
  const loss = new Mean()
  let best = 0, availableTotal = 0, takenTotal = 0

  for (const r of list) {
    const me = r.mySeat
    const won = iWon(r)
    if (won) s.wins++
    else s.losses++
    s.streak = won ? (s.streak > 0 ? s.streak + 1 : 1) : (s.streak < 0 ? s.streak - 1 : -1)
    s.bestStreak = Math.max(s.bestStreak, s.streak)
    s.trend.push({ at: r.endedAt, winRate: s.wins / (s.wins + s.losses), won })

    // Sides, not seats: skunking a pair is one skunk.
    const skunked = r.skunks[me]
    if (skunked === 1) s.skunksTaken++
    else if (skunked === 2) s.doubleSkunksTaken++
    if (won) {
      for (const k of otherSkunks(r)) {
        if (k === 1) s.skunksGiven++
        else if (k === 2) s.doubleSkunksGiven++
      }
    }

    const m = marginOf(r)
    margin.add(m)
    if (won && (s.biggestWin === null || m > s.biggestWin)) s.biggestWin = m

    const losses = throws ? lossesOf(r) : null
    r.history.forEach((d, i) => {
      s.deals++
      const dealer = d.dealer === me
      const mine = d.hands[me]
      let missedHere = 0

      if (mine) {
        hand.add(mine.taken)
        ;(dealer ? handD : handP).add(mine.taken)
        availableTotal += mine.available
        takenTotal += mine.taken
        missedHere += mine.available - mine.taken
        if (s.bestHand === null || mine.available > s.bestHand) s.bestHand = mine.available
        if (mine.available >= 20) s.hands20Plus++
        s.handHistogram[Math.min(29, mine.available)]++
      }
      if (dealer && d.crib) {
        crib.add(d.crib.taken)
        availableTotal += d.crib.available
        takenTotal += d.crib.taken
        missedHere += d.crib.available - d.crib.taken
        if (s.bestCrib === null || d.crib.available > s.bestCrib) s.bestCrib = d.crib.available
      }

      const playHappened = d.starter !== null
        && (d.pegged.some(p => p > 0) || d.hands.some(h => h !== null) || d.crib !== null)
      if (playHappened) {
        peg.add(d.pegged[me])
        ;(dealer ? pegD : pegP).add(d.pegged[me])
      }

      if (dealer && d.heels) s.heels++
      s.mugginsWon += d.muggins[me] ?? 0
      if (d.mugginsFrom) s.mugginsLost += d.mugginsFrom[me] ?? 0
      else {
        // Older deals do not say whose misses were taken: estimate, never more than I missed.
        const taken = d.muggins.reduce((n, p, seat) => (sameSide(r.config, seat, me) ? n : n + p), 0)
        s.mugginsLost += Math.min(taken, missedHere + (d.pegMissed[me] ?? 0))
      }

      const l = losses && dealLoss(r, i, losses)
      if (l !== null) {
        loss.add(l)
        if (l < 0.005) best++
      }
    })
  }

  s.winRate = s.games ? s.wins / s.games : null
  s.avgMargin = margin.value
  s.avgHand = hand.value
  s.avgHandDealer = handD.value
  s.avgHandPone = handP.value
  s.avgCrib = crib.value
  s.avgPeg = peg.value
  s.avgPegDealer = pegD.value
  s.avgPegPone = pegP.value
  s.pointsMissed = availableTotal - takenTotal
  s.countAccuracy = availableTotal > 0 ? takenTotal / availableTotal : null
  s.discardLoss = loss.value
  s.discardBest = loss.n ? best / loss.n : null
  return s
}

/** Everything but the discard figures, which take far longer than all the rest. */
export const quickStats = (records: GameRecord[], filter: StatsFilter) => computeStats(records, filter, Date.now(), false)

const dayNumber = (key: string) => {
  const [y, m, d] = key.split('-').map(Number)
  return Math.round(Date.UTC(y, m - 1, d) / DAY)
}

/**
 * Daily streak: consecutive days ending today, or yesterday if today is not played yet. A day counts for the streak
 * only if it was played on its own date (results saved before playedOn existed count as before). Archive plays
 * still count for played, best throws and average loss.
 */
export function dailySummary(daily: Record<string, DailyResult>, today: string) {
  const entries = Object.entries(daily).filter(([k]) => /^\d{4}-\d{2}-\d{2}$/.test(k))
  const played = entries.length
  const days = new Set(entries.filter(([k, r]) => r.playedOn === undefined || r.playedOn === k).map(([k]) => dayNumber(k)))
  const t = dayNumber(today)

  let streak = 0
  for (let d = days.has(t) ? t : t - 1; days.has(d); d--) streak++

  let bestStreak = 0, run = 0, prev = NaN
  for (const d of [...days].sort((a, b) => a - b)) {
    run = d === prev + 1 ? run + 1 : 1
    prev = d
    bestStreak = Math.max(bestStreak, run)
  }

  const bestThrows = entries.filter(([, r]) => r.rank === 1).length
  const avgLoss = entries.length ? entries.reduce((n, [, r]) => n + r.loss, 0) / entries.length : null
  return { played, streak, bestStreak, bestThrows, avgLoss }
}
