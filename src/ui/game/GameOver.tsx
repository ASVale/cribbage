import { useFestive } from '../festive'
import { Cracker } from './Cracker'
import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react'
import { rankThrows, throwLoss } from '../../ai/discard'
import { BOSS_ID, LADDER, OPPONENTS } from '../../ai/family'
import { whyShort } from '../../daily/explain'
import { skunkLevel } from '../../engine/game'
import { sameSide, sideOf } from '../../engine/sides'
import type { DealRecord, GameConfig, GameView, PlayerProfile } from '../../engine/types'
import type { SessionSnapshot } from '../../net/types'
import { BADGES, unlockedBy } from '../../store/badges'
import { bossUnlocked, nextRung, useAppData } from '../../store/store'
import { Board } from '../board/Board'
import { Avatar } from '../kit'
import { play } from '../feedback'
import { Medal } from '../kit/Medal'
import { useCribName } from '../cribName'
import { BestHand } from './BestHand'
import { fewNames, headline, seatName, sideColour, sideResults } from './model'
import { Quip, SkunkWalk, useSpoken, type SpokenLine } from './Moments'
import { CardRow, Faces } from './parts'
import { lastWords } from './talk'
import { beanHatOn } from '../kit/decor'

/** Cam and Bert's shop, and the cloud that takes a twice skunked player there. Fetched only when somebody is on their way. */
const shop = () => import('../skunk/SkunkGate')
const Fog = lazy(() => import('../skunk/Stage').then(m => ({ default: m.Fog })))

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
  useSpoken(lines, [1200, 3200, 5200])
  return <div className="last-words">{lines.map(l => <Quip key={l.seat} line={l} />)}</div>
}

/** What this game won beyond the game itself: badges, and the steps of Play the family. All of it is already saved. */
function News({ at }: { at: number }) {
  const { badges, family } = useAppData()
  const cn = useCribName()
  // A hidden badge is a surprise: it is left for its owner to find.
  const fresh = BADGES.filter(b => badges[b.id] === at && !b.hidden)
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
            <span><b>New badge: {cn(b.title)}</b>{cn(b.how)}{opens ? ` You unlocked ${opens}.` : ''}</span>
          </div>
        )
      })}
    </section>
  )
}

/** Result, final board, game statistics, rematch, and a deal-by-deal review. */
export function GameOver({ view, me, snap, wait, onRematch, onExit, onAddFriend }: GameOverProps) {
  const { settings, friends, skunks: { scene } } = useAppData()
  const t = useCribName()
  const festive = useFestive()
  const winner = view.winner ?? 0
  const history = view.history ?? snap.record?.history ?? []
  const target = view.config.target
  const single = snap.mySeats.length === 1
  // One entry per side: a pair shares a score, and neither partner of the winner is ever skunked.
  const results = sideResults(view, single ? me : -1, s => skunkLevel(s, target))
  const loserSkunk = Math.max(0, ...results.map(r => r.skunk))
  const iWon = sameSide(view.config, winner, me)
  const skunks = view.seats.map((_, i) => (sameSide(view.config, i, winner) ? 0 : skunkLevel(view.scores[i], target)))
  // Nobody mentions beans while Alex's picture wears another hat.
  const words = lastWords(view, winner, skunks, snap.mySeats, beanHatOn(view.seats.flatMap(s => (s.mate ? [s, s.mate] : [s]))))
  const stats = useMemo(() => view.seats.map((_, i) => seatStats(history, i)), [history, view.seats])
  const wantsRematch = snap.rematch[me]
  const othersWaiting = view.seats.map((s, i) => ({ s, i })).filter(x => x.i !== me && x.s.kind === 'human' && !snap.mySeats.includes(x.i) && !snap.rematch[x.i])
  const top = results[0]
  // The winners' faces head the screen: both of a pair.
  const winFaces = top.seats.map(x => view.seats[x])
  const canAdd = snap.mode === 'online' && onAddFriend
    ? view.seats.filter((s, i) => i !== me && s.kind === 'human' && !snap.mySeats.includes(i) && !friends.some(f => f.id === s.id))
    : []
  const [added, setAdded] = useState<string[]>([])
  // Somebody is waiting in the shop: go there by itself once the last words are said, but not under the player's finger.
  const called = scene !== null && !!snap.record
  const cloudy = called && (scene === 'first' || scene === 'again')
  const [rolling, setRolling] = useState(false)
  const leave = useRef(onExit)
  useEffect(() => { leave.current = onExit })
  useEffect(() => {
    if (!called || wait) return
    void shop()
    let due = Date.now() + 7500
    const busy = () => { due = Math.max(due, Date.now() + 5000) }
    const t = window.setInterval(() => {
      if (Date.now() < due) return
      clearInterval(t)
      if (cloudy) setRolling(true)
      else leave.current()
    }, 250)
    window.addEventListener('pointerdown', busy)
    window.addEventListener('scroll', busy, { capture: true, passive: true })
    return () => { clearInterval(t); window.removeEventListener('pointerdown', busy); window.removeEventListener('scroll', busy, { capture: true }) }
  }, [called, cloudy, wait])
  useEffect(() => {
    if (!rolling) return
    play('skunk')
    const t = window.setTimeout(() => leave.current(), 1500)
    return () => clearTimeout(t)
  }, [rolling])
  useEffect(() => {
    if (!loserSkunk || wait) return
    const t = window.setTimeout(() => play('skunk'), 1100)
    return () => clearTimeout(t)
  }, [loserSkunk, wait])

  return (
    <div className="over">
      {/* Two halves. On a phone they are one column; on a wide screen the result stays on the left beside the rest. */}
      <div className="over-main">
      <section className={`over-hero${iWon ? ' is-win' : ''}`}>
        <span className="over-faces">
          {winFaces.map((s, i) => <Faces key={i} seat={s} size={winFaces.length > 1 || s.mate ? 72 : 88} ring={`var(--peg-${top.side})`} mood="gg" />)}
        </span>
        <h1>{headline(top)}</h1>
        <p className={`over-scores num${results.length > 3 || results.some(r => r.names.length > 1) ? ' is-list' : ''}`}>
          {results.map(r => (
            <span key={r.side} className={`over-score${r.won ? ' is-won' : ''}`} data-side={r.side}>
              <span className="peg-dot" style={{ background: `var(--peg-${r.side})` }} aria-hidden />
              <span className="over-names">{r.names.join(' and ')}</span> <span className="over-pts">{r.score}</span>
              {r.skunk > 0 && results.length > 2 && <span className="skunk-tag">{r.skunk === 2 ? 'Double skunk' : 'Skunk'}</span>}
            </span>
          ))}
        </p>
        {loserSkunk > 0 && <span className="skunk-badge">{loserSkunk === 2 ? 'Double skunk' : 'Skunk'}</span>}
        {words.length > 0 && !wait && <LastWords key={view.id} lines={words} />}
      </section>

      <div className="over-board">
        <Board scores={view.scores} prevScores={view.prevScores} seats={view.seats} target={target} theme={settings.board} pairs={view.config.pairs} />
        {loserSkunk > 0 && !wait && <SkunkWalk count={loserSkunk} />}
      </div>

      <div className="over-actions">
        {!called && (
          <button type="button" className="btn primary big wide" onClick={onRematch} disabled={wantsRematch}>
            {wantsRematch ? 'Rematch asked' : 'Rematch'}
          </button>
        )}
        {wantsRematch && othersWaiting.length > 0 && <p className="dim small center">Waiting for {fewNames(othersWaiting.map(x => x.s.name))}</p>}
        {canAdd.map(s => (
          <button key={s.id} type="button" className="btn wide" disabled={added.includes(s.id)}
            onClick={() => { onAddFriend!({ id: s.id, name: s.name, avatar: s.avatar }); setAdded(a => [...a, s.id]) }}>
            {added.includes(s.id) ? `${s.name} added` : `Add ${s.name} as a friend`}
          </button>
        ))}
        {called && !cloudy
          ? <button type="button" className="btn primary big wide" onClick={onExit}>Carry on</button>
          : <button type="button" className="btn wide" onClick={cloudy ? () => setRolling(true) : onExit}>Home</button>}
      </div>
      {rolling && <Suspense fallback={null}><Fog /></Suspense>}

      {snap.record && <News at={snap.record.endedAt} />}

      {festive && !wait && <Cracker key={view.id} gameId={view.id} startedAt={view.startedAt} seats={view.seats} />}
      </div>

      <div className="over-more">
      <BestHand history={history} seats={view.seats} me={snap.mySeats.length === 1 ? me : -1} config={view.config} />

      <section className="panel over-stats">
        <h2>This game</h2>
        {view.seats.length > 3
          ? <StatsBySeat view={view} me={single ? me : -1} stats={stats} />
          : <table className="stats-table">
          <thead>
            <tr><th scope="col"><span className="sr-only">Statistic</span></th>{view.seats.map((s, i) => <th key={i} scope="col">
              <span className="peg-dot" style={{ background: `var(--peg-${i})` }} aria-hidden />{i === me && snap.mySeats.length === 1 ? 'You' : s.name}</th>)}</tr>
          </thead>
          <tbody>
            <tr><th scope="row">Hand average</th>{stats.map((x, i) => <td key={i} className="num">{fmt(x.hand)}</td>)}</tr>
            <tr><th scope="row">{t('Crib average')}</th>{stats.map((x, i) => <td key={i} className="num">{fmt(x.crib)}</td>)}</tr>
            <tr><th scope="row">Pegging average</th>{stats.map((x, i) => <td key={i} className="num">{fmt(x.peg)}</td>)}</tr>
            <tr><th scope="row">Points missed</th>{stats.map((x, i) => <td key={i} className="num">{x.missed}</td>)}</tr>
            {view.config.scoring === 'muggins' && <tr><th scope="row">Muggins taken</th>{stats.map((x, i) => <td key={i} className="num">{x.muggins}</td>)}</tr>}
          </tbody>
        </table>}
      </section>

      <section className="over-review">
        <h2>Review</h2>
        <p className="dim small">Each deal: the cards dealt, what was thrown, the best throw and why it was better, and points missed.</p>
        <ol className="review-list">
          {history.filter(d => d.dealt.some(x => x.length)).map((d, i) => <ReviewDeal key={i} deal={d} no={i + 1} view={view} me={me} single={single} />)}
        </ol>
      </section>
      </div>
    </div>
  )
}

type Stats = ReturnType<typeof seatStats>

/**
 * Four to six seats: one row a player and one column a figure, so six fit a 320 px phone. Partners sit together, and
 * the score they share is shown once across both their rows.
 */
function StatsBySeat({ view, me, stats }: { view: GameView; me: number; stats: Stats[] }) {
  const t = useCribName()
  const muggins = view.config.scoring === 'muggins'
  const order = view.seats.map((_, i) => i).sort((a, b) => sideOf(view.config, a) - sideOf(view.config, b) || a - b)
  return (
    <table className="stats-table is-by-seat">
      <thead>
        <tr>
          <th scope="col"><span className="sr-only">Player</span></th>
          <th scope="col"><abbr title="Score">Pts</abbr></th>
          <th scope="col"><abbr title="Hand average">Hand</abbr></th>
          <th scope="col"><abbr title={t('Crib average')}>{t('Crib')}</abbr></th>
          <th scope="col"><abbr title="Pegging average">Peg</abbr></th>
          <th scope="col"><abbr title="Points missed">Miss</abbr></th>
          {muggins && <th scope="col"><abbr title="Muggins taken">Taken</abbr></th>}
        </tr>
      </thead>
      <tbody>
        {order.map((i, k) => {
          const first = k === 0 || sideOf(view.config, order[k - 1]) !== sideOf(view.config, i)
          const span = order.filter(x => sideOf(view.config, x) === sideOf(view.config, i)).length
          const x = stats[i]
          return (
            <tr key={i} className={first && k > 0 ? 'is-side' : undefined}>
              <th scope="row"><span className="stats-who"><span className="peg-dot" style={{ background: sideColour(view, i) }} aria-hidden />
                <span>{i === me ? 'You' : seatName(view, i)}</span></span></th>
              {first && <td className="num stats-score" rowSpan={span}>{view.scores[i]}</td>}
              <td className="num">{fmt(x.hand)}</td>
              <td className="num">{fmt(x.crib)}</td>
              <td className="num">{fmt(x.peg)}</td>
              <td className="num">{x.missed}</td>
              {muggins && <td className="num">{x.muggins}</td>}
            </tr>
          )
        })}
      </tbody>
    </table>
  )
}

function ReviewDeal({ deal, no, view, me, single }: { deal: DealRecord; no: number; view: GameView; me: number; single: boolean }) {
  const t = useCribName()
  const [open, setOpen] = useState(no === 1)
  const name = (s: number) => (s === me && single ? 'You' : seatName(view, s))
  const myLoss = deal.thrown[me]?.length ? throwLoss(deal, me, view.config.players, view.config.pairs) : null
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
          {view.seats.map((_, s) => <ReviewSeat key={s} deal={deal} seat={s} config={view.config} name={name(s)} dealerName={name(deal.dealer)} handMiss={handMiss(s)} />)}
          {deal.crib && <p className="small">{t('Crib')} ({name(deal.dealer)}): {deal.crib.taken} of {deal.crib.available}{deal.crib.available > deal.crib.taken ? `, missed ${deal.crib.available - deal.crib.taken}` : ''}</p>}
        </div>
      )}
    </li>
  )
}

function ReviewSeat({ deal, seat, config, name, dealerName, handMiss }: { deal: DealRecord; seat: number; config: GameConfig; name: string; dealerName: string; handMiss: number }) {
  const t = useCribName()
  const dealt = deal.dealt[seat] ?? []
  const thrown = deal.thrown[seat] ?? []
  const players = config.players
  // The crib is on this seat's side when they or their partner dealt.
  const isDealer = sameSide(config, deal.dealer, seat)
  const ranked = useMemo(() => (dealt.length > 4 ? rankThrows(dealt, isDealer, players) : []), [dealt, isDealer, players])
  const best = ranked[0] ?? null
  const made = useMemo(() => ranked.find(t => t.thrown.length === thrown.length && t.thrown.every(c => thrown.includes(c))) ?? null, [ranked, thrown])
  const loss = thrown.length && best && made ? Math.max(0, best.total - made.total) : thrown.length ? 0 : null
  const isBest = loss !== null && loss < 0.05
  // Why the other throw was better, in a sentence or two. Worked out only for a row that is open and was not the best.
  const why = useMemo(() => {
    if (!best || !made || isBest) return null
    const crib = deal.dealer === seat ? (name === 'You' ? 'your crib' : 'their own crib')
      : isDealer ? (name === 'You' ? `your side's crib` : `their side's crib`)
      : dealerName === 'You' ? 'your crib' : `${dealerName}'s crib`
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
        {dealt.length === 4 ? 'Dealt four. Nothing to throw.' : <>Threw {thrown.length ? <CardRow cards={thrown} width={22} /> : 'nothing'}</>}
        {best && !isBest && <> Best <CardRow cards={best.thrown} width={22} /></>}
      </p>
      {why && <p className="small review-why">{t(why)}</p>}
      <p className="small">
        {h ? `Hand ${h.taken} of ${h.available}` : 'Hand not counted'}
        {handMiss > 0 ? `, missed ${handMiss}` : ''}
        {` · Pegged ${deal.pegged[seat] ?? 0}`}
        {deal.pegMissed[seat] ? `, missed ${deal.pegMissed[seat]}` : ''}
      </p>
    </div>
  )
}
