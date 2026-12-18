import { useMemo, useState } from 'react'
import { Avatar, Icon } from '../kit'
import { champion, hasPeopleGames, leagueMonths, leagueTable, monthKey, trophyHolder, MIN_GAMES } from '../../store/league'
import type { LeagueRow } from '../../store/league'
import { useAppData } from './deps'
import { Empty, Page, Section, Segmented, TopBar } from './parts'
import { Trophy } from './Trophy'
import './league.css'

const monthName = (key: string) => {
  const [y, m] = key.split('-').map(Number)
  return new Date(y, m - 1, 1).toLocaleDateString(undefined, { month: 'long', year: 'numeric' })
}

type Who = 'people' | 'bots'

function Name({ row, champ }: { row: LeagueRow; champ: boolean }) {
  return (
    <>
      <span className="row-title">
        {row.name}{row.me ? ' (you)' : ''}
        {champ && <Trophy size={16} label="Trophy holder" />}
      </span>
      {row.kind === 'bot' && <span className="row-sub">Computer</span>}
    </>
  )
}

export function League() {
  const { records, profile } = useAppData()
  const myId = profile?.id ?? ''
  const thisMonth = monthKey(Date.now())
  const months = useMemo(() => {
    const list = new Set([...leagueMonths(records), thisMonth])
    return [...list].sort().reverse()
  }, [records, thisMonth])
  const [month, setMonth] = useState(thisMonth)
  const [who, setWho] = useState<Who | null>(null)

  const idx = months.indexOf(month)
  const people = hasPeopleGames(records, month)
  const mode: Who = who ?? (people ? 'people' : 'bots')
  const rows = useMemo(() => leagueTable(records, month, { bots: mode === 'bots', myId }), [records, month, mode, myId])
  const champ = champion(rows)
  const past = useMemo(() => months.filter(m => m < month).flatMap(m => {
    const c = champion(leagueTable(records, m, { bots: !hasPeopleGames(records, m), myId }))
    return c ? [{ month: m, row: c }] : []
  }), [months, month, records, myId])
  const hasAny = leagueMonths(records).length > 0

  if (!hasAny) {
    return (
      <Page>
        <TopBar title="Family trophy" back="#/friends" />
        <Empty icon="friends" title="No games to count yet" text="Play a game with someone on this phone and the monthly table starts here.">
          <a className="btn primary wide" href="#/new/local">Play on this phone</a>
        </Empty>
      </Page>
    )
  }

  const move = (d: number) => { setMonth(months[idx + d]); setWho(null) }

  return (
    <Page>
      <TopBar title="Family trophy" back="#/friends" />
      <div className="month-nav">
        <button className="icon-btn" aria-label="Earlier month" disabled={idx >= months.length - 1} onClick={() => move(1)}><Icon name="back" /></button>
        <h2 aria-live="polite">{monthName(month)}</h2>
        <button className="icon-btn" aria-label="Later month" disabled={idx <= 0} onClick={() => move(-1)}><Icon name="forward" /></button>
      </div>
      <Segmented<Who> label="Who counts" value={mode} onChange={setWho}
        options={[{ value: 'people', label: 'People' }, { value: 'bots', label: 'With computer' }]} />

      {rows.length === 0 ? (
        <p className="panel dim">No games counted this month.</p>
      ) : (
        <div className="league-wrap">
          <table className="league-table">
            <caption className="visually-hidden">{monthName(month)} table</caption>
            <thead>
              <tr>
                <th scope="col"><span className="visually-hidden">Position</span><span aria-hidden="true">#</span></th>
                <th scope="col" className="who">Player</th>
                <th scope="col" className="col">Played</th>
                <th scope="col" className="col">Won</th>
                <th scope="col" className="col">Points</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r, i) => (
                <tr key={r.key} className={r.me ? 'me' : undefined}>
                  <td className="num">{i + 1}</td>
                  <th scope="row" className="who">
                    <div className="league-person">
                      <Avatar profile={r} size={36} />
                      <span className="grow"><Name row={r} champ={champ?.key === r.key} /></span>
                    </div>
                  </th>
                  <td className="num col">{r.played}</td>
                  <td className="num col">{r.won}</td>
                  <td className="num col league-pts">{r.points}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <div className="league-note small dim">
        {rows.length > 0 && !champ && <p>The trophy needs {MIN_GAMES} games and a clear lead.</p>}
        <p>2 points for a win, 3 for a skunk, 4 for a double skunk.</p>
        <p>Counts games played on this phone or with it. Games your friends play elsewhere are not seen here.</p>
      </div>

      {past.length > 0 && (
        <Section title="Past winners">
          <div className="list">
            {past.map(p => (
              <div key={p.month} className="list-row past-row">
                <Avatar profile={p.row} size={36} />
                <span className="grow">
                  <span className="row-title">{p.row.name}{p.row.me ? ' (you)' : ''}<Trophy size={16} label="Trophy holder" /></span>
                  <span className="row-sub">{monthName(p.month)}</span>
                </span>
              </div>
            ))}
          </div>
        </Section>
      )}
    </Page>
  )
}

/** A link card for the Friends screen. */
export function TrophyCard() {
  const { records, profile } = useAppData()
  const holder = useMemo(() => trophyHolder(records, profile?.id ?? ''), [records, profile?.id])
  return (
    <a className="list-row" href="#/league" style={{ borderRadius: 'var(--r-lg)' }}>
      <span className="row-icon"><Trophy size={24} /></span>
      <span className="grow">
        <span className="row-title">Family trophy</span>
        <span className="row-sub">{holder ? (holder.me ? 'You hold the trophy' : `${holder.name} holds the trophy`) : 'Nobody holds it yet this month'}</span>
      </span>
      <Icon name="forward" size={20} />
    </a>
  )
}
