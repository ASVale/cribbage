import { present, snowflake, sprout } from '../kit/festive'
import { Fragment, useEffect, useRef, type CSSProperties, type ReactNode } from 'react'
import { sameSide, sideOf } from '../../engine/sides'
import type { GameEvent, GameView, PlayerProfile, SeatInfo } from '../../engine/types'
import { hush, speak } from '../feedback'
import { Avatar } from '../kit'
import { bean } from '../kit/people'
import { useCribName } from '../cribName'
import { possessive } from './model'
import { bigHandLine, VOICE_STYLE, type Line } from './voices'
import './moments.css'

/** A line with its speaker's picture. `aloud` is set on the phone that should read it out. `side` colours it (else the seat). */
export interface SpokenLine extends Line { profile: PlayerProfile; aloud: boolean; side?: number }

/** One side at a table of four or more: one person, or the two of a pair. */
export interface VsSide { side: number; people: { profile: PlayerProfile; seat: number }[] }

/** A short scene over the game. The versus screen and the perfect hand take taps: one tap closes them. */
export type Moment =
  /** `sides`: a table of four or more, or pairs. Everybody is shown by side, and `lines` holds only those who speak. */
  | { kind: 'versus'; lines: SpokenLine[]; sides?: VsSide[] }
  | { kind: 'hand'; seat: number; side?: number; profile: PlayerProfile; points: number; whose: string; quip: SpokenLine | null }
  | { kind: 'perfect'; seat: number; side?: number; profile: PlayerProfile; whose: string; quip: SpokenLine | null; beans?: boolean; fall?: Fall }
  /** Something falls down the screen at the end of a game. Beans win over everything else. */
  | { kind: 'win'; beans?: boolean; fall?: Fall }

/** What falls at Christmas: snow and presents on the winner, sprouts on the loser. Without it, confetti. */
export type Fall = 'snow' | 'sprouts'

/**
 * Baked beans are Alex's: they fall only when Alex is at the table, by face or by name, and only while his picture
 * wears the bean hat (`hatOn` in `momentsIn`, from `beanHatOn`). Everyone else gets confetti, or snow at Christmas.
 */
export const alexPlays = (seats: { name: string; avatar?: string }[]) =>
  seats.some(s => s.avatar === 'preset:alex' || s.name.trim().toLowerCase() === 'alex')

export const BIG_HAND = 20
export const PERFECT_HAND = 29

/**
 * A phone reads out the other players' lines, never its owner's, so two phones in one room do not talk over each other.
 * One phone shared by everybody reads them all.
 */
export const spoken = (l: Line, seats: SeatInfo[], mySeats: number[]): SpokenLine =>
  ({ ...l, profile: seats[l.seat], aloud: mySeats.length > 1 || !mySeats.includes(l.seat) })

/** Reads lines out one after another, each after its delay. Stops when the scene goes away. */
export function useSpoken(lines: SpokenLine[], delays: number[]) {
  const said = useRef(lines)
  const t = useCribName()
  useEffect(() => {
    const timers = said.current.map((l, i) => (l.aloud && l.text ? window.setTimeout(() => speak(t(l.text), VOICE_STYLE[l.id]), delays[i]) : 0))
    return () => timers.forEach(t => clearTimeout(t))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
}

/** The side a seat is on, only where that is not simply the seat, so two and three player games are unchanged. */
const side = (view: GameView, seat: number) => (sideOf(view.config, seat) === seat ? {} : { side: sideOf(view.config, seat) })

/** What is worth celebrating in these events, in order. */
export function momentsIn(events: GameEvent[], view: GameView, mySeats: number[], festive = false, hatOn = true): Moment[] {
  const out: Moment[] = []
  const beans = hatOn && alexPlays(view.seats)
  for (const e of events) {
    if (e.type === 'points' && (e.reason === 'hand' || e.reason === 'crib') && e.points >= BIG_HAND) {
      const whose = `${possessive(view, e.seat, mySeats.length === 1 ? mySeats[0] : -1)} ${e.reason}`
      const line = bigHandLine(view.seats, e.seat)
      // A partner's hand is their own side's: the word on it comes from the other side, or nobody.
      const quip = line && !sameSide(view.config, line.seat, e.seat) ? { ...spoken(line, view.seats, mySeats), ...side(view, line.seat) } : null
      const base = { seat: e.seat, ...side(view, e.seat), profile: view.seats[e.seat], whose: whose[0].toUpperCase() + whose.slice(1), quip }
      out.push(e.points === PERFECT_HAND ? { kind: 'perfect', ...base, beans, ...(festive ? { fall: 'snow' as const } : {}) } : { kind: 'hand', points: e.points, ...base })
    }
    // Nothing rains on the player who just lost.
    if (e.type === 'gameOver') {
      if (mySeats.some(s => sameSide(view.config, e.winner, s))) out.push({ kind: 'win', beans, ...(festive ? { fall: 'snow' as const } : {}) })
      // At Christmas the phone that lost gets sprouts. The rest of the year nothing rains on it.
      else if (festive && mySeats.length > 0) out.push({ kind: 'win', fall: 'sprouts' })
    }
  }
  return out
}

/** A versus screen stays for its last line to be read: three lines take longer than two. */
const momentMs = (m: Moment) => (m.kind === 'versus' ? (m.sides && !m.lines.length ? 3600 : m.lines.filter(l => l.text).length > 2 ? 7800 : 5600) : m.kind === 'hand' ? (m.quip ? 3600 : 2600) : m.kind === 'perfect' ? 7000 : 5200)

const praise = (points: number) => (points >= 28 ? 'One point off perfect!' : points >= 24 ? 'Monster hand!' : 'Big hand!')

/** Same scatter every time, so a redraw never moves a piece that is already falling. */
const spread = (i: number, salt: number) => {
  const x = Math.sin(i * 127.1 + salt * 311.7) * 43758.5453
  return x - Math.floor(x)
}

const CONFETTI = ['#e5534b', '#4f9cf0', '#f0b23e', '#5fb85a', '#fff8e6']

const PRESENTS = [present('#d42b2b', '#ffe9a8'), present('#2c774c', '#fff8e6'), present('#f0b23e', '#d42b2b')]

function Rain({ count, beans, fall }: { count: number; beans?: boolean; fall?: Fall }) {
  const what = beans ? 'beans' : fall ?? 'confetti'
  return (
    <div className="rain" data-rain={what}>
      {Array.from({ length: count }, (_, i) => {
        const size = 20 + spread(i, 1) * 18
        const style = {
          left: `${spread(i, 2) * 100}%`, width: size, height: size,
          animationDelay: `${spread(i, 3) * 2.2}s`, animationDuration: `${1.9 + spread(i, 4) * 1.2}s`,
          '--turn': `${(spread(i, 5) - .5) * 900}deg`, '--drift': `${(spread(i, 6) - .5) * 90}px`,
        } as CSSProperties
        const colour = CONFETTI[i % CONFETTI.length]
        return (
          <svg key={i} className="rain-bean" viewBox="-4 -4 8 8" style={style}>
            {what === 'beans' ? bean : what === 'sprouts' ? sprout : what === 'snow' ? (i % 4 ? snowflake : PRESENTS[i % 3]) : i % 3 ? <rect x="-3" y="-1.5" width="6" height="3" rx=".7" fill={colour} /> : <circle r="2" fill={colour} />}
          </svg>
        )
      })}
    </div>
  )
}

function Burst({ count }: { count: number }) {
  return (
    <span className="burst">
      {Array.from({ length: count }, (_, i) => (
        <i key={i} style={{
          '--a': `${(360 / count) * i + spread(i, 7) * 12}deg`, '--r': `${96 + spread(i, 8) * 70}px`,
          background: ['#f0b23e', '#74c155', '#4f9cf0', '#e5534b', '#fffdf8'][i % 5], animationDelay: `${spread(i, 9) * .15}s`,
        } as CSSProperties} />
      ))}
    </span>
  )
}

/** Speech bubble with a small face, for a line under something else. */
export function Quip({ line }: { line: SpokenLine }) {
  const t = useCribName()
  return (
    <span className="quip" data-quip={line.id}>
      <Avatar profile={line.profile} size={34} ring={`var(--peg-${line.side ?? line.seat})`} />
      <span className="quip-text">{t(line.text)}</span>
    </span>
  )
}

/** When each line is said. */
const VERSUS_AT = [500, 2500, 4500]

/** Everybody at the table, one under the other, with a VS between each two. Three faces are drawn smaller so they all fit. */
function Versus({ lines }: { lines: SpokenLine[] }) {
  useSpoken(lines, VERSUS_AT)
  const t = useCribName()
  const three = lines.length > 2
  return (
    <div className={`versus${three ? ' is-three' : ''}`} data-faces={lines.length}>
      {lines.map((l, i) => (
        <Fragment key={l.seat}>
          {i > 0 && <b className="vs-mark" style={{ '--pop': `${260 + (i - 1) * 140}ms` } as CSSProperties}>VS</b>}
          <div className={`vs-side vs-${i}`} data-seat={l.seat} style={{ '--c': `var(--peg-${l.seat})`, '--at': `${VERSUS_AT[i]}ms` } as CSSProperties}>
            <Avatar profile={l.profile} size={three ? 100 : 132} ring={`var(--peg-${l.seat})`} mood="lucky" />
            <div className="vs-words">
              <b className="vs-name">{l.profile.name}</b>
              {l.text && <span className="vs-line">{t(l.text)}</span>}
            </div>
          </div>
        </Fragment>
      ))}
    </div>
  )
}

/**
 * A table of four or more, or pairs. Pairs and threes of sides stand one under the other with a VS between, a pair's two
 * faces side by side over both names. Four to six people each on their own sit round a VS like players round a table.
 * The two who speak, if any, say their lines underneath.
 */
function TableVersus({ sides, lines }: { sides: VsSide[]; lines: SpokenLine[] }) {
  useSpoken(lines, VERSUS_AT)
  const t = useCribName()
  const ring = sides.every(s => s.people.length === 1)
  const n = sides.reduce((k, s) => k + s.people.length, 0)
  const talk = lines.length > 0 && (
    <div className="vs-talk">
      {lines.map((l, i) => (
        <div key={i} className="vs-say" style={{ '--at': `${VERSUS_AT[i]}ms` } as CSSProperties} data-speaker={l.id}>
          <Avatar profile={l.profile} size={32} ring={`var(--peg-${l.side ?? l.seat})`} />
          <span className="vs-line">{t(l.text)}</span>
        </div>
      ))}
    </div>
  )
  if (ring) return (
    <div className={`versus is-ring${lines.length ? ' has-talk' : ''}`} data-faces={n}>
      <div className="vs-ring" style={{ '--n': n } as CSSProperties}>
        <b className="vs-mark">VS</b>
        {sides.map((s, i) => {
          const p = s.people[0]
          // Round the table from the top, clockwise, the way play goes.
          const a = (i / n) * Math.PI * 2 - Math.PI / 2
          return (
            <div key={i} className="vs-seat" data-seat={p.seat} style={{ '--x': Math.cos(a).toFixed(3), '--y': Math.sin(a).toFixed(3), '--d': `${120 + i * 90}ms`, '--c': `var(--peg-${s.side})` } as CSSProperties}>
              <Avatar profile={p.profile} size={n > 5 ? 56 : 64} ring={`var(--peg-${s.side})`} mood="lucky" />
              <b className="vs-name">{p.profile.name}</b>
            </div>
          )
        })}
      </div>
      {talk}
    </div>
  )
  const size = sides.length > 2 ? (lines.length ? 54 : 66) : lines.length ? 76 : 92
  return (
    <div className={`versus is-teams${lines.length ? ' has-talk' : ''}`} data-faces={n} data-sides={sides.length}>
      {sides.map((s, i) => (
        <Fragment key={i}>
          {i > 0 && <b className="vs-mark" style={{ '--pop': `${260 + (i - 1) * 140}ms` } as CSSProperties}>VS</b>}
          <div className={`vs-team vs-${i % 2}`} data-side={s.side} style={{ '--c': `var(--peg-${s.side})` } as CSSProperties}>
            <div className="vs-faces">
              {s.people.map(p => <Avatar key={`${p.seat}:${p.profile.id}`} profile={p.profile} size={size} ring={`var(--peg-${s.side})`} mood="lucky" />)}
            </div>
            <b className="vs-name">{s.people.map(p => p.profile.name).join(' and ')}</b>
          </div>
        </Fragment>
      ))}
      {talk}
    </div>
  )
}

function SaidQuip({ line }: { line: SpokenLine }) {
  useSpoken([line], [900])
  return <Quip line={line} />
}

/**
 * For the development gallery's tests: the scenes a tap closes (the versus screen, the perfect hand) stay until they
 * are tapped. They close by themselves after a few seconds, which a test on a busy computer can miss.
 */
let stayUp = false
export const keepMomentsUp = (on: boolean) => { stayUp = on }

export function MomentLayer({ moment, onDone }: { moment: Moment | null; onDone: () => void }) {
  const t = useCribName()
  useEffect(() => {
    if (!moment || (stayUp && (moment.kind === 'perfect' || moment.kind === 'versus'))) return
    const t = window.setTimeout(onDone, momentMs(moment))
    return () => clearTimeout(t)
  }, [moment, onDone])
  if (!moment) return null

  let body: ReactNode
  if (moment.kind === 'win') body = <Rain count={moment.fall === 'sprouts' ? 30 : 46} beans={moment.beans} fall={moment.fall} />
  else if (moment.kind === 'versus') body = moment.sides ? <TableVersus sides={moment.sides} lines={moment.lines} /> : <Versus lines={moment.lines} />
  else if (moment.kind === 'hand') body = (
    <div className="moment-card">
      <Burst count={18} />
      <Avatar profile={moment.profile} size={84} ring={`var(--peg-${moment.side ?? moment.seat})`} mood="gg" />
      <b className="moment-num num">{moment.points}</b>
      <span className="moment-title">{praise(moment.points)}</span>
      <span className="moment-sub">{t(moment.whose)}</span>
      {moment.quip && <SaidQuip line={moment.quip} />}
    </div>
  )
  else body = <>
    <Rain count={60} beans={moment.beans} fall={moment.fall} />
    <div className="moment-card is-perfect">
      <span className="rays" />
      <Burst count={30} />
      <Avatar profile={moment.profile} size={120} ring="#ffd27a" mood="gg" />
      <b className="moment-num num">29</b>
      <span className="moment-title">The perfect hand!</span>
      <span className="moment-sub">{t(moment.whose)}. Most players never see one.</span>
      {moment.quip && <SaidQuip line={moment.quip} />}
    </div>
  </>

  const closes = moment.kind === 'perfect' || moment.kind === 'versus'
  const close = () => { hush(); onDone() }
  return (
    <div className={`moment moment-${moment.kind}`} data-moment={moment.kind} onClick={closes ? close : undefined} aria-hidden
      style={{ '--ms': `${momentMs(moment)}ms` } as CSSProperties}>
      {body}
    </div>
  )
}

function Skunk() {
  return (
    <svg className="skunk" viewBox="0 0 96 60" width="96" height="60">
      <g className="skunk-puff" fill="#9ccf5a"><circle cx="8" cy="14" r="4.6" /><circle cx="3.6" cy="22" r="3.2" /><circle cx="14" cy="6" r="3" /></g>
      <g className="skunk-tail">
        <path d="M34 40 Q16 42 14 24 Q13 6 30 5 Q42 5 41 16 Q40 23 33 22 Q36 32 40 36 Z" fill="#1d1b19" />
        <path d="M33 37 Q21 36 20 24 Q20 11 30 10.4 Q36 10.6 35.6 16 Q28 17 29 25 Q30.4 32 36 35 Z" fill="#fffdf8" />
      </g>
      <g stroke="#1d1b19" strokeWidth="5.6" strokeLinecap="round">
        <path className="leg leg-a" d="M41 44 V54" /><path className="leg leg-b" d="M48 44 V54" />
        <path className="leg leg-b" d="M62 44 V54" /><path className="leg leg-a" d="M69 44 V54" />
      </g>
      <path d="M32 42 Q32 28 48 28 L64 28 Q74 28 75 38 Q75 48 62 48 L42 48 Q33 48 32 42 Z" fill="#1d1b19" />
      <path d="M34 35 Q40 26.6 52 27.4 L68 28 Q72 30 72 32 Q54 31 36 40 Z" fill="#fffdf8" />
      <circle cx="71" cy="20" r="4" fill="#1d1b19" />
      <path d="M62 30 Q62 18 74 18.6 Q84 19.4 91 31 Q92.4 34.6 88 35.6 Q74 41 66 37 Q62 35 62 30 Z" fill="#1d1b19" />
      <path d="M66 22 Q72 17 78 20.6 Q84 23.6 87.4 28.6 Q76 23.4 66 27 Z" fill="#fffdf8" />
      <circle cx="80" cy="28.4" r="2" fill="#fffdf8" /><circle cx="80.6" cy="28.4" r="1.1" fill="#1d1b19" />
      <circle cx="90.6" cy="31.8" r="2.4" fill="#e28aa0" />
    </svg>
  )
}

/** Walks across the final board: one skunk, or two for a double. */
export function SkunkWalk({ count }: { count: number }) {
  return (
    <div className="skunk-walk" data-skunks={count} aria-hidden>
      {Array.from({ length: count }, (_, i) => <span key={i} className="skunk-lane" style={{ animationDelay: `${.5 + i * 1.1}s` }}><Skunk /></span>)}
    </div>
  )
}
