import { useFestive } from '../festive'
import { Cracker } from './Cracker'
import { useEffect, useMemo, useState } from 'react'
import { rankThrows, throwLoss } from '../../ai/discard'
import { BOSS_ID, LADDER, OPPONENTS } from '../../ai/family'
import { whyShort } from '../../daily/explain'
import { skunkLevel } from '../../engine/game'
import type { DealRecord, GameView, PlayerProfile } from '../../engine/types'
import type { SessionSnapshot } from '../../net/types'
import { BADGES, unlockedBy } from '../../store/badges'
import { bossUnlocked, nextRung, useAppData } from '../../store/store'
import { Board } from '../board/Board'
import { Avatar } from '../kit'
import { play } from '../feedback'
import { Medal } from '../kit/Medal'
import { BestHand } from './BestHand'
import { Quip, SkunkWalk, spoken, useSpoken, type SpokenLine } from './Moments'
import { CardRow } from './parts'
import { closingLines } from './voices'

interface GameOverProps {
  view: GameView
  me: number
  snap: SessionSnapshot
  /** The winning hand is still being celebrated over this screen: hold the skunk and the last words. */
  wait: boolean
  onRematch: () => void
  onExit: () => void
  onAddFriend?: (p: PlayerProfile) => void
}

const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null)
const fmt = (x: number | null) => (x === null ? '-' : x.toFixed(1))

function seatStats(history: DealRecord[], seat: number) {
  const deals = history.filter(d => d.dealt[seat]?.length)
  const hands = deals.map(d => d.hands[seat]).filter((h): h is { available: number; taken: number } => !!h)
  const cribs = deals.filter(d => d.dealer === seat && d.crib).map(d => d.crib!)
  const missed = hands.reduce((n, h) => n + h.available - h.taken, 0) + cribs.reduce((n, c) => n + c.available - c.taken, 0)
    + deals.reduce((n, d) => n + (d.pegMissed[seat] ?? 0), 0)
  return {
    hand: avg(hands.map(h => h.taken)),
    crib: avg(cribs.map(c => c.taken)),
    peg: avg(deals.map(d => d.pegged[seat] ?? 0)),
    missed,
    muggins: deals.reduce((n, d) => n + (d.muggins[seat] ?? 0), 0),
  }
}

function verdict(loss: number) {
  if (loss < 0.05) return { text: 'Best throw', cls: 'v-best' }
  if (loss < 0.6) return { text: 'Good', cls: 'v-good' }
  if (loss < 1.5) return { text: 'Inaccuracy', cls: 'v-inacc' }
  return { text: 'Mistake', cls: 'v-mistake' }
}

function LastWords({ lines }: { lines: SpokenLine[] }) {
  useSpoken(lines, [1200, 3200])
  return <div className="last-words">{lines.map(l => <Quip key={l.seat} line={l} />)}</div>
}

/** What this game won beyond the game itself: badges, and the steps of Play the family. All of it is already saved. */
function News({ at }: { at: number }) {
  const { badges, family } = useAppData()
  const fresh = BADGES.filter(b => badges[b.id] === at)
  const times = LADDER.map(id => family.beaten[id] ?? 0)
  const bossOut = bossUnlocked(family) && family.boss === null && Math.max(...times) === at
  const bossWon = family.boss === at
  // A step up the ladder: whoever was beaten for the first time in this game opens the next one.
  const up = nextRung(family)
  const stepUp = !bossOut && up !== null && up !== BOSS_ID && times.includes(at) ? up : null
  if (!fresh.length && !bossOut && !bossWon && !stepUp) return null
  const boss = { name: OPPONENTS[BOSS_ID].name, avatar: `preset:${BOSS_ID}` }
  return (
    <section className="over-new" aria-label="New for you">
      {bossOut && (
        <div className="over-new-row" data-news="boss-out">
          <Avatar profile={boss} size={44} ring="var(--amber)" />
          <span><b>You beat the whole family</b>Somebody new has turned up. Find him in Play the family.</span>
        </div>
      )}
      {stepUp && (
        <div className="over-new-row" data-news="step-up">
          <Avatar profile={{ name: OPPONENTS[stepUp].name, avatar: `preset:${stepUp}` }} size={44} />
          <span><b>Next: {OPPONENTS[stepUp].name}</b>A step harder. Find them in Play the family.</span>
        </div>
      )}
      {bossWon && (
        <div className="over-new-row" data-news="boss-won">
          <Avatar profile={boss} size={44} ring="var(--amber)" />
          <span><b>You beat the Muggins</b>His picture is yours to wear. Pick it under Profile, Edit.</span>
        </div>
      )}
      {fresh.map(b => {
        const opens = unlockedBy(b.id)
        return (
          <div key={b.id} className="over-new-row" data-news={b.id}>
            <Medal earned size={40} />
            <span><b>New badge: {b.title}</b>{b.how}{opens ? ` You unlocked ${opens}.` : ''}</span>
          </div>
        )
      })}
    </section>
  )
}

/** Result, final board, game statistics, rematch, and a deal-by-deal review. */
export function GameOver({ view, me, snap, wait, onRematch, onExit, onAddFriend }: GameOverProps) {
  const { settings, friends } = useAppData()
  const festive = useFestive()
  const winner = view.winner ?? 0
  const history = view.history ?? snap.record?.history ?? []
  const target = view.config.target
  const loserSkunk = Math.max(0, ...view.scores.map((s, i) => (i === winner ? 0 : skunkLevel(s, target))))
  const iWon = winner === me
  const skunked = view.seats.map((_, i) => i).filter(i => i !== winner && skunkLevel(view.scores[i], target) > 0)
  const words = closingLines(view.seats, winner, skunked, view.id).map(l => spoken(l, view.seats, snap.mySeats))
  const stats = useMemo(() => view.seats.map((_, i) => seatStats(history, i)), [history, view.seats])
  const wantsRematch = snap.rematch[me]
  const othersWaiting = view.seats.map((s, i) => ({ s, i })).filter(x => x.i !== me && x.s.kind === 'human' && !snap.mySeats.includes(x.i) && !snap.rematch[x.i])
  const canAdd = snap.mode === 'online' && onAddFriend
    ? view.seats.filter((s, i) => i !== me && s.kind === 'human' && !snap.mySeats.includes(i) && !friends.some(f => f.id === s.id))
    : []
  const [added, setAdded] = useState<string[]>([])
  useEffect(() => {
    if (!loserSkunk || wait) return
    const t = window.setTimeout(() => play('skunk'), 1100)
    return () => clearTimeout(t)
  }, [loserSkunk, wait])

  return (
    <div className="over">
      <section className={`over-hero${iWon ? ' is-win' : ''}`}>
        <Avatar profile={view.seats[winner]} size={88} ring={`var(--peg-${winner})`} mood="gg" />
        <h1>{iWon ? (snap.mySeats.length > 1 ? `${view.seats[winner].name} wins` : 'You win') : `${view.seats[winner].name} wins`}</h1>
        <p className="over-scores num">
          {view.seats.map((s, i) => (
            <span key={i} className="over-score">
              <span className="peg-dot" style={{ background: `var(--peg-${i})` }} aria-hidden />
              {i === me && snap.mySeats.length === 1 ? 'You' : s.name} {view.scores[i]}
            </span>
          ))}
        </p>
        {loserSkunk > 0 && <span className="skunk-badge">{loserSkunk === 2 ? 'Double skunk' : 'Skunk'}</span>}
        {words.length > 0 && !wait && <LastWords key={view.id} lines={words} />}
      </section>

      <div className="over-board">
        <Board scores={view.scores} prevScores={view.prevScores} seats={view.seats} target={target} theme={settings.board} />
        {loserSkunk > 0 && !wait && <SkunkWalk count={loserSkunk} />}
      </div>

      <div className="over-actions">
        <button type="button" className="btn primary big wide" onClick={onRematch} disabled={wantsRematch}>
          {wantsRematch ? 'Rematch asked' : 'Rematch'}
        </button>
        {wantsRematch && othersWaiting.length > 0 && <p className="dim small center">Waiting for {othersWaiting.map(x => x.s.name).join(' and ')}</p>}
        {canAdd.map(s => (
          <button key={s.id} type="button" className="btn wide" disabled={added.includes(s.id)}
            onClick={() => { onAddFriend!({ id: s.id, name: s.name, avatar: s.avatar }); setAdded(a => [...a, s.id]) }}>
            {added.includes(s.id) ? `${s.name} added` : `Add ${s.name} as a friend`}
          </button>
        ))}
        <button type="button" className="btn wide" onClick={onExit}>Home</button>
      </div>

      {snap.record && <News at={snap.record.endedAt} />}

      {festive && !wait && <Cracker key={view.id} gameId={view.id} startedAt={view.startedAt} seats={view.seats} />}

      <BestHand history={history} seats={view.seats} me={snap.mySeats.length === 1 ? me : -1} />

      <section className="panel over-stats">
        <h2>This game</h2>
        <table className="stats-table">
          <thead>
            <tr><th scope="col"><span className="sr-only">Statistic</span></th>{view.seats.map((s, i) => <th key={i} scope="col">
              <span className="peg-dot" style={{ background: `var(--peg-${i})` }} aria-hidden />{i === me && snap.mySeats.length === 1 ? 'You' : s.name}</th>)}</tr>
          </thead>
          <tbody>
            <tr><th scope="row">Hand average</th>{stats.map((x, i) => <td key={i} className="num">{fmt(x.hand)}</td>)}</tr>
            <tr><th scope="row">Crib average</th>{stats.map((x, i) => <td key={i} className="num">{fmt(x.crib)}</td>)}</tr>
            <tr><th scope="row">Pegging average</th>{stats.map((x, i) => <td key={i} className="num">{fmt(x.peg)}</td>)}</tr>
            <tr><th scope="row">Points missed</th>{stats.map((x, i) => <td key={i} className="num">{x.missed}</td>)}</tr>
            {view.config.scoring === 'muggins' && <tr><th scope="row">Muggins taken</th>{stats.map((x, i) => <td key={i} className="num">{x.muggins}</td>)}</tr>}
          </tbody>
        </table>
      </section>

      <section className="over-review">
        <h2>Review</h2>
        <p className="dim small">Each deal: the cards dealt, what was thrown, the best throw and why it was better, and points missed.</p>
        <ol className="review-list">
          {history.filter(d => d.dealt.some(x => x.length)).map((d, i) => <ReviewDeal key={i} deal={d} no={i + 1} view={view} me={me} single={snap.mySeats.length === 1} />)}
        </ol>
      </section>
    </div>
  )
}

function ReviewDeal({ deal, no, view, me, single }: { deal: DealRecord; no: number; view: GameView; me: number; single: boolean }) {
  const [open, setOpen] = useState(no === 1)
  const players = view.config.players
  const name = (s: number) => (s === me && single ? 'You' : view.seats[s].name)
  const myLoss = deal.thrown[me]?.length ? throwLoss(deal, me, players) : null
  const handMiss = (s: number) => { const h = deal.hands[s]; return h ? h.available - h.taken : 0 }
  return (
    <li className={`review-deal${open ? ' is-open' : ''}`}>
      <button type="button" className="review-head" onClick={() => setOpen(o => !o)} aria-expanded={open}>
        <span className="review-no num">{no}</span>
        <span className="review-title">{name(deal.dealer)} dealt</span>
        {myLoss !== null && <span className={`verdict ${verdict(myLoss).cls}`}>{verdict(myLoss).text}</span>}
        <span className="review-chev" aria-hidden>{open ? '−' : '+'}</span>
      </button>
      {open && (
        <div className="review-body">
          {deal.starter !== null && <p className="review-starter small dim">Starter <CardRow cards={[deal.starter]} width={24} /></p>}
          {view.seats.map((_, s) => <ReviewSeat key={s} deal={deal} seat={s} players={players} name={name(s)} dealerName={name(deal.dealer)} handMiss={handMiss(s)} />)}
          {deal.crib && <p className="small">Crib ({name(deal.dealer)}): {deal.crib.taken} of {deal.crib.available}{deal.crib.available > deal.crib.taken ? `, missed ${deal.crib.available - deal.crib.taken}` : ''}</p>}
        </div>
      )}
    </li>
  )
}

function ReviewSeat({ deal, seat, players, name, dealerName, handMiss }: { deal: DealRecord; seat: number; players: 2 | 3; name: string; dealerName: string; handMiss: number }) {
  const dealt = deal.dealt[seat] ?? []
  const thrown = deal.thrown[seat] ?? []
  const isDealer = deal.dealer === seat
  const ranked = useMemo(() => (dealt.length ? rankThrows(dealt, isDealer, players) : []), [dealt, isDealer, players])
  const best = ranked[0] ?? null
  const made = useMemo(() => ranked.find(t => t.thrown.length === thrown.length && t.thrown.every(c => thrown.includes(c))) ?? null, [ranked, thrown])
  const loss = thrown.length && best && made ? Math.max(0, best.total - made.total) : thrown.length ? 0 : null
  const isBest = loss !== null && loss < 0.05
  // Why the other throw was better, in a sentence or two. Worked out only for a row that is open and was not the best.
  const why = useMemo(() => {
    if (!best || !made || isBest) return null
    const crib = isDealer ? (name === 'You' ? 'your crib' : 'their own crib') : dealerName === 'You' ? 'your crib' : `${dealerName}'s crib`
    return whyShort(dealt, isDealer, best, made, crib).join(' ')
  }, [dealt, isDealer, best, made, isBest, name, dealerName])
  if (!dealt.length) return null
  const h = deal.hands[seat]
  return (
    <div className="review-seat">
      <div className="review-seat-head">
        <span className="peg-dot" style={{ background: `var(--peg-${seat})` }} aria-hidden />
        <b>{name}</b>
        {loss !== null && <span className={`verdict ${verdict(loss).cls}`}>{verdict(loss).text}{!isBest && ` (−${loss.toFixed(1)})`}</span>}
      </div>
      <div className="review-cards">
        <CardRow cards={dealt} width={30} highlight={thrown} />
      </div>
      <p className="small dim">
        Threw {thrown.length ? <CardRow cards={thrown} width={22} /> : 'nothing'}
        {best && !isBest && <> Best <CardRow cards={best.thrown} width={22} /></>}
      </p>
      {why && <p className="small review-why">{why}</p>}
      <p className="small">
        {h ? `Hand ${h.taken} of ${h.available}` : 'Hand not counted'}
        {handMiss > 0 ? `, missed ${handMiss}` : ''}
        {` · Pegged ${deal.pegged[seat] ?? 0}`}
        {deal.pegMissed[seat] ? `, missed ${deal.pegMissed[seat]}` : ''}
      </p>
    </div>
  )
}
