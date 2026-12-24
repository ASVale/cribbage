import { useCallback, useMemo, useState } from 'react'
import { cardName } from '../../engine/score'
import type { Card } from '../../engine/types'
import type { Friend } from '../../store/types'
import { Avatar, Icon } from '../kit'
import { dailyGameId, recordGame, setActive } from './active'
import { useCribName } from '../cribName'
import { DailyWhy } from './DailyWhy'
import {
  createLocalSession, dailyHand, dailySummary, dateKey, FIRST_DAY, PlayingCard, rankThrows, saveDaily, useAppData,
  type ThrowEval,
} from './deps'
import { MiniCards, useWidth } from './MiniCard'
import { botSeat } from './NewGame'
import { fixed, go, longDate, Page, pct, Section, Tile, TopBar } from './parts'
import { guardStart } from './StartGuard'
import { shareOrCopy } from './toast'
import { isWide } from '../wide'

const sameSet = (a: Card[], b: Card[]) => a.length === b.length && a.every(c => b.includes(c))

export function Daily({ date }: { date?: string }) {
  const data = useAppData()
  const today = dateKey(new Date())
  const day = date && date >= FIRST_DAY && date <= today ? date : today
  const hand = useMemo(() => dailyHand(day), [day])
  const result = data.daily[day]
  const isToday = day === today

  return (
    <Page className="is-two">
      <TopBar title={isToday ? 'Daily hand' : 'Past hand'} back={isToday ? undefined : '#/daily'} />
      <p className="dim" style={{ textAlign: 'center', marginTop: -12 }}>{longDate(day)}</p>
      {/* On a wide screen: the hand on the left, your record and the other days on the right. */}
      <div className="cols">
        <div className="col">
          {result ? <Results day={day} hand={hand} thrown={result.thrown} /> : <Choose day={day} hand={hand} />}
        </div>
        <div className="col">
          <Summary today={today} />
          <Calendar today={today} current={day} />
        </div>
      </div>
    </Page>
  )
}

type Hand = ReturnType<typeof dailyHand>

function ScoreContext({ hand }: { hand: Hand }) {
  const cn = useCribName()
  return (
    <div className="felt-head">
      <div className="score-ctx">
        <span>You<b className="num">{hand.scores[0]}{hand.isDealer ? '*' : ''}</b></span>
        <span>Opponent<b className="num">{hand.scores[1]}{hand.isDealer ? '' : '*'}</b></span>
      </div>
      <span style={{ textAlign: 'right' }}>* dealer<br /><b style={{ color: '#fff' }}>{cn(hand.isDealer ? 'Your crib' : "Opponent's crib")}</b></span>
    </div>
  )
}

function Choose({ day, hand }: { day: string; hand: Hand }) {
  const cn = useCribName()
  const [picked, setPicked] = useState<Card[]>([])
  const [ref, width] = useWidth<HTMLDivElement>()
  // A wide screen has room for larger cards.
  const cardW = Math.max(36, Math.min(isWide() ? 92 : 64, Math.floor((width - 5 * 4) / 6)))

  const tap = useCallback((c: Card) => setPicked(p => p.includes(c) ? p.filter(x => x !== c) : p.length < 2 ? [...p, c] : [p[1], c]), [])
  const submit = () => {
    const ranked = rankThrows(hand.cards, hand.isDealer, 2)
    const i = ranked.findIndex(t => sameSet(t.thrown, picked))
    saveDaily({
      date: day, thrown: [picked[0], picked[1]], rank: i + 1, loss: Math.max(0, ranked[0].total - ranked[i].total), playedOut: null,
      playedOn: dateKey(new Date()),
    })
  }

  return (
    <div className="felt">
      <ScoreContext hand={hand} />
      <div className="hand6" ref={ref} role="group" aria-label="Your six cards. Choose two to throw.">
        {hand.cards.map(c => (
          <div key={c} className={picked.includes(c) ? 'lift' : ''}>
            {width > 0 && <PlayingCard card={c} width={cardW} selected={picked.includes(c)} onTap={tap}
              label={`${cardName(c)}${picked.includes(c) ? ', chosen' : ''}`} />}
          </div>
        ))}
      </div>
      <p style={{ textAlign: 'center', color: '#dcebe1', fontSize: 14, margin: 'var(--s2) 0 var(--s3)' }} aria-live="polite">
        {picked.length < 2 ? `Tap ${2 - picked.length === 2 ? 'two cards' : 'one more card'} to throw` : 'Ready to throw'}
      </p>
      <button className="btn primary big wide" disabled={picked.length !== 2} onClick={submit}>
        {cn(hand.isDealer ? 'To your crib' : "To opponent's crib")}
      </button>
    </div>
  )
}

function Results({ day, hand, thrown }: { day: string; hand: Hand; thrown: Card[] }) {
  const cn = useCribName()
  const data = useAppData()
  const ranked = useMemo(() => rankThrows(hand.cards, hand.isDealer, 2), [hand])
  const mine = ranked.findIndex(t => sameSet(t.thrown, thrown))
  const best = ranked[0]
  const lo = Math.min(...ranked.map(t => t.total)), hi = Math.max(...ranked.map(t => t.total))
  const picksByRow = (t: ThrowEval) => data.friends.filter(f => f.daily[day] && sameSet(f.daily[day], t.thrown))
  const res = data.daily[day]
  /** The throw being compared with the best one, or null while the explanation is closed. */
  const [versus, setVersus] = useState<number | null>(null)
  // Asking about the best throw itself compares it with yours, or with the runner-up if yours was the best.
  const explain = (i: number) => setVersus(v => { const to = i > 0 ? i : mine > 0 ? mine : 1; return v === to ? null : to })
  const summary = dailySummary(data.daily, dateKey(new Date()))

  const share = () => {
    const verdict = mine === 0 ? 'I found the best throw.' : `My throw ranked ${mine + 1} of 15.`
    const streak = summary.streak > 1 ? ` Streak: ${summary.streak} days.` : ''
    shareOrCopy({ title: 'Cribbage daily hand', text: `Cribbage daily hand, ${longDate(day)}. ${verdict}${streak} Your turn:`, url: location.href.split('#')[0] + '#/daily' })
  }
  const playOut = () => guardStart(() => {
    const me = { ...data.profile!, kind: 'human' as const }
    setActive(createLocalSession({
      mode: 'daily', config: { players: 2, target: 121, scoring: data.settings.lastConfig.scoring },
      seats: [me, botSeat('hard', 1)], mySeats: [0],
      position: { dealer: hand.isDealer ? 0 : 1, scores: [...hand.scores], seat0Cards: [...hand.cards] },
      id: dailyGameId(day), onRecord: recordGame,
    }))
    go('#/game')
  })

  return (
    <>
      <div className="felt stack">
        <ScoreContext hand={hand} />
        <div style={{ textAlign: 'center' }}>
          <h2 style={{ color: '#fff' }}>{mine === 0 ? 'You found the best throw' : `Your throw ranked ${mine + 1} of 15`}</h2>
          <p style={{ color: '#dcebe1', fontSize: 14 }}>
            {mine === 0 ? cn(`Expected ${fixed(best.total)} points from hand and crib.`) : `${fixed(best.total - ranked[mine].total, 2)} points behind the best, on average.`}
          </p>
        </div>
        <div className="row" style={{ justifyContent: 'center' }}>
          <button className="btn" onClick={() => explain(0)} aria-expanded={versus !== null}><Icon name="help" size={20} />Explain</button>
          <button className="btn" onClick={share}><Icon name="share" size={20} />Share</button>
          {res?.playedOut
            ? <span className="chip good" style={{ minHeight: 32 }}>Played out: {res.playedOut === 'won' ? 'won' : 'lost'}</span>
            : <button className="btn" onClick={playOut}><Icon name="bot" size={20} />Play it out</button>}
        </div>
      </div>

      {versus !== null && ranked[versus] && (
        <DailyWhy cards={hand.cards} isDealer={hand.isDealer} best={best} other={ranked[versus]}
          otherName={versus === mine ? 'Yours' : `Number ${versus + 1}`} onClose={() => setVersus(null)} />
      )}

      <Section title="All 15 throws">
        <p className="dim small" style={{ marginTop: -4 }}>{cn(`Expected points: hand average ${hand.isDealer ? 'plus' : 'minus'} crib average. Range is the hand's lowest and highest. Tap Why? on a throw to see why the best one beats it.`)}</p>
        <ol className="list" style={{ margin: 0, padding: 0, listStyle: 'none' }}>
          {ranked.map((t, i) => {
            const friends = picksByRow(t)
            return (
              <li key={i} className={`throw-row${i === 0 ? ' best' : ''}${i === mine ? ' mine' : ''}`}>
                <span className="throw-rank">{i + 1}</span>
                <span className="throw-cards">
                  <MiniCards cards={t.kept} label="Keep" />
                  <MiniCards cards={t.thrown} thrown label="Throw" />
                  <span className="throw-tags">
                    {i === 0 && <span className="chip good">Best</span>}
                    {i === mine && <span className="chip" style={{ background: '#22354d', color: '#a9cdf5' }}>You</span>}
                    {friends.length > 0 && <FriendPicks friends={friends} />}
                  </span>
                </span>
                <span className="throw-total">
                  <strong>{fixed(t.total, 2)}</strong>
                  <span>{t.handMin}–{t.handMax}</span>
                </span>
                <span className="throw-bar" style={{ gridColumn: '2 / -1' }}>
                  <span style={{ width: `${hi > lo ? 8 + 92 * (t.total - lo) / (hi - lo) : 100}%` }} />
                </span>
                <span className="small dim throw-foot" style={{ gridColumn: '2 / -1', marginTop: -4 }}>
                  <span>Hand {fixed(t.handAvg, 2)} · {cn('Crib')} {hand.isDealer ? '+' : '−'}{fixed(t.cribAvg, 2)}</span>
                  <button className="why-link" onClick={() => explain(i)} aria-label={i === 0 ? 'Why is this the best throw?' : `Why is the best throw better than number ${i + 1}?`}>Why?</button>
                </span>
              </li>
            )
          })}
        </ol>
      </Section>
    </>
  )
}

function FriendPicks({ friends }: { friends: Friend[] }) {
  return (
    <span className="friend-picks" role="img" aria-label={`Picked by ${friends.map(f => f.name).join(', ')}`}>
      {friends.slice(0, 4).map((f, i) => <span key={f.id} style={{ marginLeft: i ? -8 : 0 }}><Avatar profile={f} size={24} ring="var(--surface)" /></span>)}
      {friends.length > 4 && <span className="small dim" style={{ marginLeft: 4 }}>+{friends.length - 4}</span>}
    </span>
  )
}

function Summary({ today }: { today: string }) {
  const data = useAppData()
  const s = dailySummary(data.daily, today)
  if (!s.played) return null
  return (
    <Section title="Your record">
      <div className="tiles">
        <Tile label="Streak" value={s.streak} sub={`Best ${s.bestStreak}`} />
        <Tile label="Best throws" value={pct(s.played ? s.bestThrows / s.played : null)} sub={`${s.bestThrows} of ${s.played}`} />
        <Tile label="Avg. given up" value={fixed(s.avgLoss, 2)} sub="points a hand" />
      </div>
    </Section>
  )
}

const WEEKDAYS = ['M', 'T', 'W', 'T', 'F', 'S', 'S']
function Calendar({ today, current }: { today: string; current: string }) {
  const data = useAppData()
  const [month, setMonth] = useState(current.slice(0, 7))
  const [y, m] = month.split('-').map(Number)
  const first = new Date(y, m - 1, 1)
  const days = new Date(y, m, 0).getDate()
  const lead = (first.getDay() + 6) % 7
  const shift = (d: number) => {
    const t = new Date(y, m - 1 + d, 1)
    setMonth(`${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}`)
  }
  const canBack = month > FIRST_DAY.slice(0, 7)
  const canFwd = month < today.slice(0, 7)

  return (
    <Section title="Archive" action={
      <div className="row" style={{ gap: 0 }}>
        <button className="icon-btn" disabled={!canBack} onClick={() => shift(-1)} aria-label="Previous month" style={{ opacity: canBack ? 1 : .3 }}><Icon name="back" size={20} /></button>
        <span style={{ minWidth: 92, textAlign: 'center', fontWeight: 800 }}>{first.toLocaleDateString(undefined, { month: 'short', year: 'numeric' })}</span>
        <button className="icon-btn" disabled={!canFwd} onClick={() => shift(1)} aria-label="Next month" style={{ opacity: canFwd ? 1 : .3 }}><Icon name="forward" size={20} /></button>
      </div>}>
      <div className="cal" role="group" aria-label="Past daily hands">
        {WEEKDAYS.map((d, i) => <span key={i} className="cal-head" aria-hidden>{d}</span>)}
        {Array.from({ length: lead }, (_, i) => <span key={`x${i}`} />)}
        {Array.from({ length: days }, (_, i) => {
          const key = `${month}-${String(i + 1).padStart(2, '0')}`
          const r = data.daily[key]
          const off = key < FIRST_DAY || key > today
          const cls = `cal-day${r ? (r.rank === 1 ? ' best' : ' played') : ''}${key === today ? ' today' : ''}`
          const label = `${longDate(key)}${r ? (r.rank === 1 ? ', best throw' : `, ranked ${r.rank}`) : off ? '' : ', not played'}`
          return off
            ? <span key={key} className={cls} aria-disabled="true">{i + 1}</span>
            : <a key={key} className={cls} href={`#/daily/${key}`} aria-label={label} aria-current={key === current ? 'date' : undefined}>{i + 1}</a>
        })}
      </div>
      <p className="dim small row" style={{ gap: 'var(--s3)' }}>
        <span className="row" style={{ gap: 6 }}><span className="cal-day best" style={{ width: 14, minHeight: 14, height: 14 }} />Best throw</span>
        <span className="row" style={{ gap: 6 }}><span className="cal-day played" style={{ width: 14, minHeight: 14, height: 14 }} />Played</span>
      </p>
    </Section>
  )
}
