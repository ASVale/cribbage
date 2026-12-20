import { useCallback, useEffect, useRef, useState, type CSSProperties } from 'react'
import type { PlayerProfile } from '../../engine/types'
import { play, type Sound } from '../feedback'
import { Avatar } from '../kit'
import { headwear, pegs, personIn } from '../kit/festive'
import { skunk } from '../kit/skunks'
import { CANOPY, CLOUD, COUNTER, KEY, ROOM, SLATE, stink, WEDGE } from './art'
import { lineTime, type Ask, type Beat, type Cue, type Say } from './script'
import './skunk.css'

/** The stage is drawn 340 wide and at least this tall, then scaled to the screen. */
const WIDE = 340, TALL = 680
function measure() {
  const w = window.innerWidth, h = window.innerHeight
  const s = Math.min(w / WIDE, h / TALL, 1.6)
  return { s, w: w / s, h: h / s }
}

/** A noise for some of the marks as they go on. */
const NOISE: Partial<Record<string, Sound>> = { pegged: 'pop', off: 'pop', slam: 'bad', given: 'score', hatted: 'score', cheesy: 'win', reek: 'skunk' }

const nameOf = (c: Cue) => (typeof c === 'string' ? c : c[0])
function put(marks: ReadonlySet<string>, m: string): ReadonlySet<string> {
  const next = new Set(marks)
  if (m[0] === '-') next.delete(m.slice(1))
  else next.add(m)
  return next
}
const said = (beats: Beat[]): Say[] => beats.flatMap(b => ('ask' in b ? b.ask[0][1] : [b]))
/** The marks left on the stage once everything has been said. */
export const marksAfter = (beats: Beat[], marks: readonly string[]): ReadonlySet<string> =>
  said(beats).flatMap(([, , ...cues]) => cues.map(nameOf)).reduce(put, new Set(marks) as ReadonlySet<string>)

export interface Choice { text: string; small?: string; kind?: 'stinky' | 'plain'; go: () => void }
interface StageProps {
  me: PlayerProfile
  /** What the slate says, if it comes out. */
  score?: number
  beats: Beat[]
  /** What is already on the stage as the scene opens. */
  marks: readonly string[]
  /** What can be done once everything is said. The first one is the main one. */
  choices: Choice[]
  /** The line that stays up when there is nothing else to say. */
  line?: Say
  /** Says who is now theirs to play, over the end of the scene. */
  prize?: boolean
  /** Rolls a green cloud off the stage as it opens. */
  fog?: boolean
  onBack?: () => void
}

const VIEW = '-33 -31 54 70'
const faces = (who: 'cam' | 'bert') => [['shut', skunk(who)], ['gasp', skunk(who, 'shock')], ['talk', skunk(who, 'talk')]] as const
const FACES = { cam: faces('cam'), bert: faces('bert') }
const art = (html: string) => ({ dangerouslySetInnerHTML: { __html: html } })
const REEK = art(stink(52, 70, 1.1, 0) + stink(82, 50, 1.2, 1) + stink(118, 50, 1.2, 2) + stink(148, 70, 1.1, 3))
const RAIN = Array.from({ length: 18 }, (_, i) => ({ left: `${(i * 37) % 97}%`, width: 20 + (i % 3) * 7, animationDelay: `${((i * 13) % 17) / 10}s`, animationDuration: `${2.2 + (i % 5) * .3}s` }))
const SPEAKER = { cam: 'Cam: ', bert: 'Bert: ', you: 'You: ' }

function Mate({ who }: { who: 'cam' | 'bert' }) {
  return (
    <div className={`shop-mate is-${who}`}>
      <div className="shop-mate-in">{FACES[who].map(([k, html]) => <svg key={k} className={k} viewBox={VIEW} {...art(html)} />)}</div>
    </div>
  )
}

/** The player at the counter: their own picture, with whatever Cam and Bert put on it or take off it. */
function Me({ me, marks }: { me: PlayerProfile; marks: ReadonlySet<string> }) {
  return (
    <div className="shop-me">
      <Avatar profile={me} size={112} mood={marks.has('sick') ? 'ouch' : undefined} shop={marks.has('worn') ? 'boater' : 'bare'} />
      <i className="shop-green" />
      {!marks.has('worn') && <svg className="shop-hat" viewBox="0 0 64 64">{headwear('boater', personIn(me.avatar))}</svg>}
      <svg className="shop-peg" viewBox="0 0 64 64" {...art(pegs(me.avatar))} />
    </div>
  )
}

const PUFFS = [[-10, 0], [35, 6], [-18, 21], [44, 26], [-3, 42], [38, 50], [-20, 65], [32, 72]]
/** A green cloud that covers the screen, or leaves it. */
export function Fog({ leaving = false }: { leaving?: boolean }) {
  const [moved, setMoved] = useState(false)
  useEffect(() => {
    const t = setTimeout(() => setMoved(true), 60)
    return () => clearTimeout(t)
  }, [])
  return (
    <div className={`shop-fog ${leaving ? 'is-leaving' : 'is-coming'}${moved ? ' is-moved' : ''}`} aria-hidden>
      <i />
      {PUFFS.map(([x, y], i) => <svg key={i} viewBox="0 0 88 48" style={{ left: `${x}%`, top: `${y}%`, transitionDelay: `${i * 50}ms` }} {...art(CLOUD)} />)}
    </div>
  )
}

/** `n` counts the steps, so the same line twice running is still a new step. The line stays up while a reply is chosen. */
interface At { n: number; left: Beat[]; line: Say | null; ask: Ask['ask'] | null; done: boolean }
const step = (a: At): At => {
  const [now, ...left] = a.left
  if (!now) return { ...a, ask: null, done: true }
  return 'ask' in now ? { ...a, n: a.n + 1, left, ask: now.ask } : { n: a.n + 1, left, line: now, ask: null, done: false }
}

/** Cam and Bert's shop, and whatever is being said in it. Lines move on by themselves, or sooner with a tap. */
export function Stage({ me, score, beats, marks: open, choices, line: resting, prize, fog, onBack }: StageProps) {
  const [box, setBox] = useState(measure)
  useEffect(() => {
    const f = () => setBox(measure())
    window.addEventListener('resize', f)
    return () => window.removeEventListener('resize', f)
  }, [])

  const [marks, setMarks] = useState<ReadonlySet<string>>(() => new Set(open))
  const [at, setAt] = useState<At>(() => ({ n: 0, left: beats, line: resting ?? null, ask: null, done: beats.length === 0 }))
  const next = useCallback(() => setAt(step), [])

  // What a line sets off goes on even if the player has already tapped on to the next one, and stops with the scene.
  const cues = useRef<number[]>([])
  const stop = () => { cues.current.forEach(t => clearTimeout(t)); cues.current = [] }
  useEffect(() => stop, [])

  useEffect(() => {
    if (at.done || at.ask) return
    if (!at.line) {
      const t = setTimeout(next, fog ? 1500 : 600)
      return () => clearTimeout(t)
    }
    const [, text, ...list] = at.line
    for (const c of list) {
      const m = nameOf(c)
      cues.current.push(window.setTimeout(() => {
        setMarks(x => put(x, m))
        const noise = NOISE[m]
        if (noise) play(noise)
      }, typeof c === 'string' ? 0 : c[1]))
    }
    const t = setTimeout(next, lineTime(text))
    return () => clearTimeout(t)
  }, [at, next, fog])

  const skip = () => {
    stop()
    setMarks(marksAfter(beats, open))
    setAt(a => ({ n: a.n + 1, left: [], line: said(beats).at(-1) ?? null, ask: null, done: true }))
  }
  const answer = (reply: string, then: Say[]) => {
    play('tap')
    setAt(a => ({ n: a.n + 1, left: [...then, ...a.left], line: ['you', reply], ask: null, done: false }))
  }

  const { line, ask, done } = at
  const cls = ['shop', box.s < .85 && box.w > 520 && 'is-small', ...marks, line && !done && !ask && `say-${line[0]}`, done && 'is-done', (done || ask) && 'is-up', prize && done && 'is-prize'].filter(Boolean).join(' ')
  return (
    <div className={cls} role="dialog" aria-modal="true" aria-label="Cam and Bert's shop" onClick={() => { if (line && !done && !ask) next() }}>
      <div className="shop-set" style={{ width: box.w, height: box.h, transform: `scale(${box.s})`, '--s': box.s, '--n': line ? Math.max(2, Math.round(line[1].length / 8)) : 4 } as CSSProperties}>
        <div className="shop-mid" aria-hidden>
          <svg className="shop-room" viewBox="0 0 340 430" {...art(ROOM)} />
          <Mate who="cam" /><Mate who="bert" />
          <svg className="shop-counter" viewBox="0 0 340 290" {...art(COUNTER)} />
          <svg className="shop-canopy" viewBox="0 0 340 110" {...art(CANOPY)} />
          {score !== undefined && <div className="shop-slate"><svg viewBox="0 0 86 96" {...art(SLATE)} /><div><span>You got</span><b>{score}</b><span>Under 61</span></div></div>}
          <svg className="shop-key" viewBox="0 0 70 110" {...art(KEY)} />
          <div className="shop-stand">
            <svg className="shop-reek" viewBox="0 0 200 120" {...REEK} />
            <Me me={me} marks={marks} />
            <div className="shop-name">{me.name}</div>
          </div>
        </div>
        {marks.has('cheesy') && <div className="shop-rain" aria-hidden>{RAIN.map((s, i) => <svg key={i} viewBox="0 0 24 18" style={s} {...art(WEDGE)} />)}</div>}
        <div className="shop-mid shop-words">
          <div aria-live="polite">
            {line && <p key={at.n - (ask ? 1 : 0)} className={`shop-bubble is-${line[0]}`}><span className="visually-hidden">{SPEAKER[line[0]]}</span>{line[1]}</p>}
          </div>
          {prize && done && (
            <div className="shop-prize">
              <Avatar profile={{ name: 'Cam and Bert', avatar: 'preset:camandbert' }} size={84} />
              <div><b>Cam and Bert are yours</b><span>Play them in Play the family, or be them from Profile.</span></div>
            </div>
          )}
          {ask && (
            <div className="shop-choices">
              {ask.map(([reply, then]) => <button key={reply} type="button" className="is-reply" onClick={e => { e.stopPropagation(); answer(reply, then) }}>{reply}</button>)}
            </div>
          )}
          {done && (
            <div className="shop-choices">
              {choices.map(c => (
                <button key={c.text} type="button" className={c.kind && `is-${c.kind}`} onClick={e => { e.stopPropagation(); play('tap'); c.go() }}>
                  {c.text}{c.small && <small>{c.small}</small>}
                </button>
              ))}
            </div>
          )}
          {line && !done && !ask && <p className="shop-tap" aria-hidden>Tap to carry on</p>}
        </div>
        {!done && <button type="button" className="shop-skip" onClick={e => { e.stopPropagation(); skip() }}>Skip</button>}
        {done && onBack && <button type="button" className="shop-skip" onClick={e => { e.stopPropagation(); onBack() }}>Back</button>}
      </div>
      {fog && <Fog leaving />}
    </div>
  )
}
