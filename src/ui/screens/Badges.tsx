import { useMemo } from 'react'
import { evaluateBadges, shownBadges, unlockedBy, type BadgeDef } from '../../store/badges'
import { useCribName } from '../cribName'
import { Medal } from '../kit/Medal'
import { useAppData } from './deps'
import { Page, Section, TopBar } from './parts'
import './extras.css'

const day = (t: number) => new Date(t).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })

function BadgeRow({ b, at, progress }: { b: BadgeDef; at: number | undefined; progress?: [number, number] }) {
  const cn = useCribName()
  const earned = at !== undefined
  const hidden = b.secret && !earned
  const opens = unlockedBy(b.id)
  return (
    <li className={`badge-row${earned ? ' earned' : ''}`}>
      <Medal earned={earned} />
      <span className="grow">
        <span className="row-title">{hidden ? 'A secret' : cn(b.title)}</span>
        <span className="badge-how">{hidden ? 'Keep winning to find out.' : cn(b.how)}</span>
        {opens && !hidden && <span className="badge-how">{earned ? 'Unlocked' : 'Unlocks'} {opens}.</span>}
        {!earned && progress && progress[0] > 0 && (
          <span className="badge-bar" role="img" aria-label={`${Math.min(progress[0], progress[1])} of ${progress[1]}`}>
            <span style={{ transform: `scaleX(${Math.min(1, progress[0] / progress[1])})` }} />
          </span>
        )}
      </span>
      <span className="row-end">{earned ? day(at) : progress ? <span className="num">{Math.min(progress[0], progress[1])} of {progress[1]}</span> : null}</span>
    </li>
  )
}

/** Every badge: the ones earned, newest first, then the ones still to earn. */
export function Badges() {
  const data = useAppData()
  const { progress } = useMemo(() => evaluateBadges(data.records, data.daily, data.family), [data.records, data.daily, data.family])
  const shown = shownBadges(data.badges)
  const earned = shown.filter(b => data.badges[b.id] !== undefined).sort((a, b) => data.badges[b.id] - data.badges[a.id])
  const rest = shown.filter(b => data.badges[b.id] === undefined)
  return (
    <Page>
      <TopBar title="Badges" back="#/stats" />
      <div className="panel badge-count">
        <Medal earned size={48} />
        <p><b className="num">{earned.length}</b> of <span className="num">{shown.length}</span> earned</p>
      </div>
      {earned.length > 0 && (
        <Section title="Earned">
          <ul className="badge-list">{earned.map(b => <BadgeRow key={b.id} b={b} at={data.badges[b.id]} />)}</ul>
        </Section>
      )}
      {rest.length > 0 && (
        <Section title="Still to earn">
          <ul className="badge-list">{rest.map(b => <BadgeRow key={b.id} b={b} at={undefined} progress={progress[b.id]} />)}</ul>
        </Section>
      )}
    </Page>
  )
}

/** A link to the badges, with how many are earned. For the stats and profile screens. */
export function BadgesLink() {
  const { badges } = useAppData()
  const shown = shownBadges(badges)
  const n = shown.filter(b => badges[b.id] !== undefined).length
  return (
    <a className="list-row" href="#/badges">
      <Medal earned={n > 0} size={36} />
      <span className="grow"><span className="row-title">Badges</span><span className="row-sub">{n} of {shown.length} earned</span></span>
    </a>
  )
}
