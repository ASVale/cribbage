import { Fragment } from 'react'
import { sideCount, sameSide, sideOf } from '../../engine/sides'
import { inPairs, peopleCount, sideName, sidePeople } from '../../engine/table'
import type { DealRecord, GameRecord } from '../../engine/types'
import { BestHand } from '../game/BestHand'
import { useCribName } from '../cribName'
import { Avatar, Icon } from '../kit'
import { addFriend, useAppData } from './deps'
import { MiniCard, MiniCards } from './MiniCard'
import { Empty, Page, Section, TopBar } from './parts'
import { margin, MODE_LABEL, won } from './records'
import { toast } from './toast'

const SKUNK = ['', 'Skunk', 'Double skunk']

export function History({ id }: { id: string }) {
  const data = useAppData()
  const r = data.records.find(x => x.id === id)
  if (!r) return (
    <Page><TopBar title="Game" back="#/stats" />
      <Empty icon="cards" title="Game not found" text="It may have been removed by a restore from backup." />
    </Page>
  )
  const w = won(r)
  // Sides by score, best first; partners stay together.
  const sides = sidePeople(r.config, r.seats)
  const order = r.seats.map((s, i) => ({ s, i })).sort((a, b) => r.scores[b.i] - r.scores[a.i] || sideOf(r.config, a.i) - sideOf(r.config, b.i) || a.i - b.i)
  const winners = sideName(sides[sideOf(r.config, r.winner)])
  const friendIds = new Set(data.friends.map(f => f.id))

  return (
    <Page>
      <TopBar title="Game review" back="#/stats" />
      <div className={`result-banner${w ? ' won' : ''}`}>
        <Icon name={w ? 'trophy' : 'flame'} size={36} />
        <div className="grow">
          <h2>{w ? 'You won' : `${winners} won`}{r.skunks.some(Boolean) ? ` · ${SKUNK[Math.max(...r.skunks)]}` : ''}</h2>
          <p className="dim small">{MODE_LABEL[r.mode]} · {peopleCount(r.seats)} players{inPairs(r.config, r.seats) ? ' in pairs' : ''} · {r.config.target} · {new Date(r.endedAt).toLocaleString(undefined, { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}</p>
          <p className="dim small">{w ? `By ${margin(r)} points` : `${-margin(r)} points short`} · {r.history.length} {r.history.length === 1 ? 'deal' : 'deals'}</p>
        </div>
      </div>

      <div className="list">
        {order.map(({ s, i }) => (
          <Fragment key={i}>
          <div className="list-row">
            <span className="peg-dot" style={{ width: 10, height: 10, borderRadius: '50%', background: `var(--peg-${sideOf(r.config, i)})`, flex: 'none' }} />
            <Avatar profile={s} size={40} />
            <span className="grow">
              <span className="row-title">{s.name}{i === r.mySeat ? ' (you)' : ''}</span>
              <span className="row-sub">{s.kind === 'bot' ? `Computer, ${s.botLevel}` : r.skunks[i] ? SKUNK[r.skunks[i]] : sameSide(r.config, i, r.winner) ? 'Winner' : ''}</span>
            </span>
            {r.mode === 'online' && s.kind === 'human' && i !== r.mySeat && !friendIds.has(s.id) && (
              <button className="btn" style={{ minHeight: 44 }} onClick={() => { addFriend(s); toast(`${s.name} added`) }}>
                <Icon name="user_plus" size={18} />Add
              </button>
            )}
            <strong className="num" style={{ fontSize: 22, minWidth: 40, textAlign: 'right' }}>{r.scores[i]}</strong>
          </div>
          {s.mate && (
            <div className="list-row">
              <span style={{ width: 10, flex: 'none' }} />
              <Avatar profile={s.mate} size={40} />
              <span className="grow">
                <span className="row-title">{s.mate.name}</span>
                <span className="row-sub">{s.mate.kind === 'bot' ? `Computer, ${s.mate.botLevel}` : `Shares ${s.name}'s hand`}</span>
              </span>
            </div>
          )}
          </Fragment>
        ))}
      </div>

      <BestHand history={r.history} seats={r.seats} me={r.mySeat} />

      <Section title="Deal by deal">
        <ol className="list" style={{ margin: 0, padding: 0, listStyle: 'none' }}>
          {r.history.map((d, n) => <DealRow key={n} r={r} d={d} n={n} />)}
        </ol>
      </Section>
    </Page>
  )
}

function DealRow({ r, d, n }: { r: GameRecord; d: DealRecord; n: number }) {
  const cn = useCribName()
  const me = r.mySeat
  const mySide = sideOf(r.config, me)
  const sides = sidePeople(r.config, r.seats)
  const kept = d.dealt[me]?.filter(c => !d.thrown[me]?.includes(c)) ?? []
  const hand = d.hands[me]
  const mine = d.dealer === me
  return (
    <li className="deal-row">
      <span className="throw-rank" style={{ width: 22 }}>{n + 1}</span>
      <span className="stack" style={{ gap: 6, minWidth: 0 }}>
        <span className="small dim">{cn(mine ? 'Your crib' : `${r.seats[d.dealer].name}'s crib`)}</span>
        <span className="throw-cards">
          <MiniCards cards={kept} label="Kept" />
          {d.thrown[me] && <MiniCards cards={d.thrown[me]} thrown label="Thrown" />}
          {d.starter !== null && <span className="small dim row" style={{ gap: 4 }}>cut <MiniCard card={d.starter} /></span>}
        </span>
        <span className="small dim">
          {hand ? `Hand ${hand.taken} of ${hand.available}` : 'Not counted'} · Pegged {d.pegged[me] ?? 0}
          {mine && d.crib ? ` · ${cn('Crib')} ${d.crib.taken} of ${d.crib.available}` : ''}
          {d.heels && mine ? ' · Heels 2' : ''}
        </span>
      </span>
      <span className="num" style={{ textAlign: 'right', fontWeight: 800 }}>
        {d.scoresAfter.slice(0, sideCount(r.config)).map((s, i) => (
          <span key={i} className="row" style={{ gap: 6, justifyContent: 'flex-end', color: i === mySide ? 'var(--text)' : 'var(--text-dim)', fontSize: i === mySide ? 16 : 13 }}
            aria-label={`${i === mySide ? 'You' : sideName(sides[i])} ${s}`}>
            <span style={{ width: 8, height: 8, borderRadius: '50%', background: `var(--peg-${i})` }} />{s}
          </span>
        ))}
      </span>
    </li>
  )
}
