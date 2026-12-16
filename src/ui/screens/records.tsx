import type { GameMode, GameRecord } from '../../engine/types'
import { Avatar } from '../kit'
import { ago } from './parts'

export const MODE_LABEL: Record<GameMode, string> = { online: 'Online', local: 'Same phone', bot: 'Computer', daily: 'Daily hand' }

export const won = (r: GameRecord) => r.winner === r.mySeat
export const opponents = (r: GameRecord) => r.seats.filter((_, i) => i !== r.mySeat)
export const margin = (r: GameRecord) => r.scores[r.mySeat] - Math.max(...r.scores.filter((_, i) => i !== r.mySeat))

export function RecordRow({ r }: { r: GameRecord }) {
  const opp = opponents(r)
  const w = won(r)
  const skunk = w ? Math.max(...r.skunks) : r.skunks[r.mySeat]
  return (
    <a className="list-row" href={`#/history/${encodeURIComponent(r.id)}`}>
      <span style={{ display: 'flex' }}>
        {opp.map((s, i) => <span key={s.id + i} style={{ marginLeft: i ? -14 : 0 }}><Avatar profile={s} size={40} ring="var(--surface)" /></span>)}
      </span>
      <span className="grow">
        <span className="row-title">{opp.map(s => s.name).join(', ')}</span>
        <span className="row-sub one-line">{MODE_LABEL[r.mode]}{r.config.target === 61 ? ' · 61' : ''} · {ago(r.endedAt)}</span>
      </span>
      <span className="row-end">
        <strong style={{ color: w ? 'var(--green-hi)' : 'var(--text)' }}>{w ? 'Won' : 'Lost'}</strong>
        <span className="num" style={{ display: 'block' }}>{r.scores[r.mySeat]} to {Math.max(...r.scores.filter((_, i) => i !== r.mySeat))}</span>
        {skunk > 0 && <span className="chip warn" style={{ display: 'table', margin: '2px 0 0 auto' }}>{skunk === 2 ? 'Double skunk' : 'Skunk'}</span>}
      </span>
    </a>
  )
}
