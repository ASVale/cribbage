import { today } from '../../store/season'
import { TWELVE, twelveView } from '../../store/twelve'
import { useCribName } from '../cribName'
import { useAppData } from './deps'
import { Page, TopBar } from './parts'
import './twelve.css'

const date = (d: Date) => d.toLocaleDateString(undefined, { day: 'numeric', month: 'long' })

/** Where each of the twelve decorations hangs, in the 200 by 220 drawing. */
const SPOTS: [number, number][] = [
  [100, 58], [84, 80], [118, 78], [76, 112], [104, 108], [130, 118],
  [66, 152], [90, 144], [116, 148], [134, 152], [72, 176], [128, 178],
]
const BAUBLES = ['#e5534b', '#f0b23e', '#4f9cf0']

function Decoration({ i, x, y }: { i: number; x: number; y: number }) {
  const kind = i % 5
  let art
  if (kind === 3) {
    art = (
      <>
        <path d="M-4 7 V-3 a4 4 0 0 1 8 0" fill="none" stroke="#e5534b" strokeWidth="3.4" strokeLinecap="round" />
        <path d="M-4 7 V-3 a4 4 0 0 1 8 0" fill="none" stroke="#fffdf8" strokeWidth="3.4" strokeDasharray="2.2 4" />
      </>
    )
  } else if (kind === 4) {
    art = (
      <>
        <rect x="-6" y="-5" width="12" height="11" rx="1.5" fill="#5fa843" />
        <rect x="-1.2" y="-5" width="2.4" height="11" fill="#fffdf8" />
        <rect x="-6" y="-0.8" width="12" height="2.4" fill="#fffdf8" />
      </>
    )
  } else {
    art = (
      <>
        <rect x="-1.5" y="-9" width="3" height="3" fill="#b9b1a6" />
        <circle cx="0" cy="0" r="6.5" fill={BAUBLES[kind]} />
        <circle cx="-2.2" cy="-2.2" r="1.7" fill="#fffdf8" opacity=".55" />
      </>
    )
  }
  return <g className="tw-deco" transform={`translate(${x} ${y})`}><g className="tw-pop">{art}</g></g>
}

/** The tree, with one decoration hung for each day done and a star on top when all twelve are. */
function Tree({ done }: { done: ReadonlySet<number> }) {
  const all = done.size >= 12
  return (
    <svg className="tw-tree" viewBox="0 0 200 220" role="img" aria-label={`Christmas tree with ${done.size} of 12 decorations`}>
      <rect x="92" y="188" width="16" height="22" rx="2" fill="#7a5436" />
      <polygon points="100,100 22,190 178,190" fill="#40762c" />
      <polygon points="100,64 50,140 150,140" fill="#5fa843" />
      <polygon points="100,26 62,90 138,90" fill="#74c155" />
      {all && <polygon className="tw-star" points="100,6 104,17 116,17 106,24 110,36 100,29 90,36 94,24 84,17 96,17" fill="#f0b23e" />}
      {SPOTS.map(([x, y], i) => done.has(i + 1)
        ? <Decoration key={i} i={i} x={x} y={y} />
        : <circle key={i} cx={x} cy={y} r="6" fill="none" stroke="#fffdf8" strokeOpacity=".28" strokeWidth="1.5" strokeDasharray="2 2.5" />)}
    </svg>
  )
}

function Head({ done, children }: { done: ReadonlySet<number>; children?: string }) {
  return (
    <div className="panel tw-head">
      <Tree done={done} />
      <p className="tw-count"><b className="num">{done.size}</b> of <span className="num">12</span> done</p>
      {children && <p className="dim small">{children}</p>}
    </div>
  )
}

/** The twelve days of cribbage: one small challenge a day from Christmas Day, hung on a tree. */
export function Twelve() {
  const { twelve } = useAppData()
  const cn = useCribName()
  const now = today()
  const view = twelveView(twelve, now)
  const doneDays = (year: number) => new Set(TWELVE.filter(t => twelve[`${year}-${t.day}`] !== undefined).map(t => t.day))

  if (view.today === 0) {
    const before = now.getMonth() === 11
    if (before) {
      const togo = Math.round((new Date(now.getFullYear(), 11, 25).getTime() - new Date(now.getFullYear(), 11, now.getDate()).getTime()) / 86_400_000)
      return (
        <Page>
          <TopBar title="Twelve days of cribbage" back="#/" />
          <Head done={new Set()}>{`Starts on Christmas Day, ${togo === 1 ? '1 day' : `${togo} days`} to go. One small challenge a day, done by a finished game.`}</Head>
          <ul className="list tw-list">
            {view.days.map(d => (
              <li key={d.day} className="tw-row locked">
                <span className="tw-num num">{d.day}</span>
                <span className="grow"><span className="row-title">{d.title}</span><span className="row-sub">Opens {date(d.opens)}</span></span>
              </li>
            ))}
          </ul>
        </Page>
      )
    }
    const years = Array.from(new Set(Object.keys(twelve).map(k => Number(k.split('-')[0])))).filter(y => !Number.isNaN(y))
    const last = years.length ? Math.max(...years) : null
    return (
      <Page>
        <TopBar title="Twelve days of cribbage" back="#/" />
        <Head done={last === null ? new Set() : doneDays(last)} />
        <div className="panel">
          <p className="row-title">Back next Christmas</p>
          <p className="dim small">The twelve days run from 25 December to 5 January.{last !== null ? ` This is the tree from ${last}.` : ''}</p>
        </div>
      </Page>
    )
  }

  return (
    <Page>
      <TopBar title="Twelve days of cribbage" back="#/" />
      <Head done={doneDays(view.year)}>A missed day can be caught up until 5 January. Any game counts, against people or the computer.</Head>
      <ul className="list tw-list">
        {view.days.map(d => (
          <li key={d.day} className={`tw-row ${d.state}${d.day === view.today ? ' now' : ''}`} aria-current={d.day === view.today ? 'date' : undefined}>
            <span className="tw-num num">{d.state === 'done' ? '\u2713' : d.day}</span>
            <span className="grow">
              <span className="row-title">{d.title}</span>
              <span className="row-sub">{cn(d.how)}</span>
            </span>
            <span className="tw-end small">
              {d.state === 'done' && d.at !== null ? date(new Date(d.at)) : d.state === 'open' ? 'Open' : `Opens ${date(d.opens)}`}
            </span>
          </li>
        ))}
      </ul>
    </Page>
  )
}
