import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { cardName, sumPoints } from '../../engine/score'
import type { Card, Combo, GameView } from '../../engine/types'
import { PlayingCard } from '../cards/PlayingCard'
import { Avatar } from '../kit'
import { useCribName } from '../cribName'
import { sameSide } from '../../engine/sides'
import { countAt, countSteps, missedCombos, possessive, seatName, seatShort, sideColour } from './model'
import { TallyList } from './parts'
import { tallyPhrase, tallyRows } from './speech'

interface CountPanelProps {
  view: GameView
  me: number
  width: number
  height: number
  selected: Card[]
  onPick: (c: Card) => void
  message: string | null
  /** Done was pressed with nothing scored: say so before it is thrown away. */
  unscored?: boolean
  /** How much larger than on a phone the cards may be: more than 1 on a wide screen. */
  big?: number
}

/** How long a combination somebody else scored stays held up, if they do not score another first. */
export const HELD_UP_MS = 1700

/**
 * The cards of the combination somebody else has just scored. They are lifted the way your own taps lift them, so the
 * count can be followed card by card, and stay up until the next one is scored or a moment has passed.
 */
function useJustScored(key: string, claimed: Combo[], on: boolean): Card[] {
  // What has been shown already. A count joined part way through (a reload) starts from where it is.
  const seen = useRef({ key, n: claimed.length })
  const [lit, setLit] = useState<{ key: string; from: number } | null>(null)
  const n = claimed.length
  useEffect(() => {
    const s = seen.current
    if (s.key !== key) { seen.current = { key, n: 0 }; setLit(null) }
    const from = seen.current.n
    seen.current.n = n
    if (n <= from || !on) return
    setLit({ key, from })
    const t = window.setTimeout(() => setLit(null), HELD_UP_MS)
    return () => clearTimeout(t)
  }, [key, n, on])
  if (!lit || lit.key !== key || !on) return []
  return [...new Set(claimed.slice(lit.from).flatMap(c => c.cards))]
}

/**
 * Below this height of the table (a small phone, or a browser with its bars showing) the count is laid out to leave
 * room for the list of what has been scored: the spoken line keeps only its last part, and the cards are a little smaller.
 */
const TIGHT = 440
/** In that layout: everything in the panel but the cards, with room for two rows of the list. */
const TIGHT_REST = 263
/** The height of one row of the list with its gap. */
const ROW = 48
/** The same three on a wide screen, where the text of the panel is larger (`.wide .count-panel` in game.css). */
const WIDE_TIGHT = 560
const WIDE_TIGHT_REST = 304
const WIDE_ROW = 54

/**
 * The list of what has been scored, when it is longer than the room for it: it scrolls, a newly scored row is brought
 * into view, and the edge fades where there is more to see (`data-more`). When everything fits, none of this shows.
 * `key` changes when the list is another one (the next hand, or the count shown again with what was missed): that one
 * starts at the top.
 */
function useScrollingList(key: string, rows: number) {
  const ref = useRef<HTMLDivElement | null>(null)
  const seen = useRef({ key, rows })
  const mark = useCallback(() => {
    const el = ref.current
    if (!el) return
    const up = el.scrollTop > 2
    const down = el.scrollHeight - el.clientHeight - el.scrollTop > 2
    const more = up && down ? 'both' : up ? 'up' : down ? 'down' : ''
    if (el.dataset.more !== more) el.dataset.more = more
  }, [])
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    const was = seen.current
    seen.current = { key, rows }
    if (was.key !== key) el.scrollTop = 0
    else if (rows > was.rows && typeof el.scrollTo === 'function') el.scrollTo({ top: el.scrollHeight })
    mark()
  })
  useEffect(() => {
    const el = ref.current
    if (!el || typeof ResizeObserver === 'undefined') return
    const watch = new ResizeObserver(mark)
    watch.observe(el)
    return () => watch.disconnect()
  }, [mark])
  return { ref, onScroll: mark }
}

/**
 * Counting a hand or the crib: the five cards large, the claims as the traditional spoken tally.
 * A crib must never be taken for the hand before it, so it sits in a tray of its own colour, is announced as it
 * arrives, and the strip along the top shows where in the count the table is.
 */
export function CountPanel({ view, me, width, height, selected, onPick, message, unscored = false, big = 1 }: CountPanelProps) {
  const t = useCribName()
  const c = view.claim!
  const owner = c.seat
  const cards = (c.item === 'crib' ? view.crib : view.shownHands[owner]) ?? []
  const starter = view.starter
  const mine = owner === me
  const picking = (view.phase === 'count' && mine) || (view.phase === 'muggins' && c.pending.includes(me))
  const tight = height > 0 && height < (big > 1 ? WIDE_TIGHT : TIGHT)
  const rest = big > 1 ? WIDE_TIGHT_REST : TIGHT_REST
  const row = big > 1 ? WIDE_ROW : ROW
  // On a wide screen the panel keeps to the middle of the felt (`.wide .count-panel`), with wider margins.
  const roomW = big > 1 ? Math.min(width, 860) - 28 : width
  const roomy = Math.round(Math.max(48, Math.min((height > 480 ? 112 : 96) * big, (roomW - 52) / 5.3, (height * 0.4) / 1.4)))
  const cw = tight ? Math.min(roomy, Math.max(46, Math.floor((height - rest) / 1.4))) : roomy
  const steps = countSteps(view)
  const at = countAt(view)
  const crib = c.item === 'crib'
  const held = useJustScored(`${view.id}:${view.dealNo}:${owner}:${c.item}`, c.claimed, view.phase === 'count' && !mine)
  const up = (x: Card) => selected.includes(x) || held.includes(x)
  const rows = tallyRows(c.claimed)
  const title = t(`${possessive(view, owner, me)} ${c.item}`)
  // My partner's hand or crib: what they score is ours.
  const ours = !mine && sameSide(view.config, owner, me)
  const who = seatName(view, owner)
  // Six hands and the crib do not fit along the strip by name: then only the step now being counted is named.
  const faces = steps.length > 5
  const phrase = tallyPhrase(rows)
  // On a short screen a long count would push the list out of sight. The list has every row, so the spoken line keeps
  // only where the count has got to.
  const tail = tight && phrase.length > 36 ? tallyPhrase(rows.slice(-1)) : ''
  const said = tail ? `\u2026 ${tail[0].toLowerCase()}${tail.slice(1)}` : phrase
  const total = sumPoints(c.claimed)
  const missed = view.phase === 'reveal' ? missedCombos(view) : []
  const stolen = c.taken.map((t, seat) => ({ seat, rows: tallyRows(t) })).filter(x => x.rows.length)
  const taken = stolen.reduce((n, s) => n + s.rows.length, 0)
  const list = useScrollingList(`${view.id}:${view.dealNo}:${owner}:${c.item}:${view.phase === 'reveal'}`, rows.length + taken)
  // The list keeps room for two of its rows (or for what it holds, if that is fewer). When even that cannot be had,
  // because the hint above it has wrapped on a short screen, it gives way as far as one row before the panel scrolls.
  const listRows = Math.min(2, rows.length + taken + missed.length)
  const listRoom = { flexBasis: listRows * row, minHeight: Math.min(1, listRows) * row }

  // Nineteen is the one small score no hand can make, so players say it for a hand worth nothing.
  const nineteen = view.phase === 'reveal' && !c.available?.length

  let hint: string
  if (view.phase === 'count') {
    if (mine && unscored) hint = c.warned ? `There are points in ${title} and you have scored none. Tap the cards, then Score.` : `Nothing scored for ${title} yet. Tap the cards, then Score. Or tap Score nothing.`
    else if (mine) hint = c.warned ? 'There is more to find. Keep looking, or finish.' : rows.length ? 'Keep going, or tap Done.' : 'Tap the cards of a combination, then Score.'
    else hint = ours ? `${who} is counting for you both` : `${who} ${view.seats[owner].mate ? 'are' : 'is'} counting`
  } else if (view.phase === 'muggins') {
    hint = c.pending.includes(me)
      ? `Missed points? Tap any combination ${mine ? 'you' : who} missed, then Score.`
      : mine ? 'Others are looking for points you missed.' : ours ? `Others are looking for points ${who} missed.` : 'Looking for missed points'
  } else if (nineteen) {
    hint = 'The only way to score nineteen in cribbage is to score nothing.'
  } else {
    const avail = sumPoints(c.available ?? [])
    hint = missed.length || stolen.length
      ? `${mine ? 'You' : who} pegged ${total} of ${avail}${ours ? ' for you both' : ''}.`
      : `${mine ? 'You' : who} found everything: ${total}${ours ? ' for you both' : ''}.`
  }

  return (
    <section className={`count-panel is-${c.item}${tight ? ' is-tight' : ''}`} aria-label={title} data-count={c.item}>
      <ol className={`count-steps${faces ? ' is-faces' : ''}`} aria-label="Order of the count">
        {steps.map((s, i) => {
          const name = s.item === 'crib' ? t('Crib') : s.seat === me ? 'You' : seatShort(view, s.seat)
          const named = !faces || i === at || s.item === 'crib'
          return (
            <li key={i} className={`count-step is-${s.item}${i === at ? ' is-now' : i < at ? ' is-done' : ''}${named ? '' : ' is-face'}`}
              aria-current={i === at ? 'step' : undefined} aria-label={named ? undefined : name}>
              {s.item === 'hand' && <Avatar profile={view.seats[s.seat]} size={18} ring={faces ? sideColour(view, s.seat) : undefined} />}
              {named && <span>{name}</span>}
            </li>
          )
        })}
      </ol>
      <header className="count-head">
        <h2 className="count-title">
          <span className="peg-dot" style={{ background: sideColour(view, owner) }} aria-hidden />
          <span className="count-title-text">{title[0].toUpperCase() + title.slice(1)}</span>
          {ours && <span className="seat-tag" style={{ ['--c' as string]: sideColour(view, owner) }}>Partner</span>}
        </h2>
        <span className="count-total num" aria-label={`${total} points`}>{total}</span>
      </header>
      <div className="count-tray" key={`${view.dealNo}:${owner}:${c.item}`}>
      {crib && <span className="count-tray-cap" aria-hidden>{t('Crib')}</span>}
      <div className="count-cards">
        {cards.map(x => (
          <PlayingCard key={x} card={x} width={cw} selected={up(x)} onTap={picking ? onPick : undefined} />
        ))}
        {starter !== null && (
          <span className="count-starter">
            <PlayingCard card={starter} width={cw} selected={up(starter)} onTap={picking ? onPick : undefined}
              label={`Starter, ${cardName(starter)}`} />
            <span className="count-starter-cap">starter</span>
          </span>
        )}
      </div>
      {crib && <span className="count-flag" aria-hidden>Now {title}</span>}
      </div>
      <p className={`count-phrase${said.length > 70 ? ' is-long' : ''}`} aria-live="polite" aria-label={tail ? phrase : undefined}>{said || (nineteen ? 'Nineteen!' : ' ')}</p>
      <p className={`count-hint${(c.warned || unscored) && view.phase === 'count' ? ' is-warn' : ''}`}>{message ?? hint}</p>
      <div className="count-lists" ref={list.ref} onScroll={list.onScroll} style={listRoom}>
        {missed.length > 0 && (
          <div>
            <h3 className="count-sub">Missed</h3>
            <TallyList rows={tallyRows(missed)} tone="missed" />
          </div>
        )}
        <TallyList rows={rows} fresh={held.length > 0} />
        {stolen.map(s => (
          <div key={s.seat}>
            <h3 className="count-sub">Taken by {s.seat === me ? 'you' : seatName(view, s.seat)}</h3>
            <TallyList rows={s.rows} tone="stolen" />
          </div>
        ))}
      </div>
    </section>
  )
}
