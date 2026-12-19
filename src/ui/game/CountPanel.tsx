import { useEffect, useRef, useState } from 'react'
import { cardName, sumPoints } from '../../engine/score'
import type { Card, Combo, GameView } from '../../engine/types'
import { PlayingCard } from '../cards/PlayingCard'
import { Avatar } from '../kit'
import { countAt, countSteps, missedCombos, possessive } from './model'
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
 * Counting a hand or the crib: the five cards large, the claims as the traditional spoken tally.
 * A crib must never be taken for the hand before it, so it sits in a tray of its own colour, is announced as it
 * arrives, and the strip along the top shows where in the count the table is.
 */
export function CountPanel({ view, me, width, height, selected, onPick, message, unscored = false }: CountPanelProps) {
  const c = view.claim!
  const owner = c.seat
  const cards = (c.item === 'crib' ? view.crib : view.shownHands[owner]) ?? []
  const starter = view.starter
  const mine = owner === me
  const picking = (view.phase === 'count' && mine) || (view.phase === 'muggins' && c.pending.includes(me))
  const cw = Math.round(Math.max(48, Math.min(height > 480 ? 112 : 96, (width - 52) / 5.3, (height * 0.4) / 1.4)))
  const steps = countSteps(view)
  const at = countAt(view)
  const crib = c.item === 'crib'
  const held = useJustScored(`${view.id}:${view.dealNo}:${owner}:${c.item}`, c.claimed, view.phase === 'count' && !mine)
  const up = (x: Card) => selected.includes(x) || held.includes(x)
  const rows = tallyRows(c.claimed)
  const title = `${possessive(view, owner, me)} ${c.item}`
  const phrase = tallyPhrase(rows)
  const total = sumPoints(c.claimed)
  const missed = view.phase === 'reveal' ? missedCombos(view) : []
  const stolen = c.taken.map((t, seat) => ({ seat, rows: tallyRows(t) })).filter(x => x.rows.length)

  // Nineteen is the one small score no hand can make, so players say it for a hand worth nothing.
  const nineteen = view.phase === 'reveal' && !c.available?.length

  let hint: string
  if (view.phase === 'count') {
    if (mine && unscored) hint = c.warned ? `There are points in ${title} and you have scored none. Tap the cards, then Score.` : `Nothing scored for ${title} yet. Tap the cards, then Score. Or tap Score nothing.`
    else if (mine) hint = c.warned ? 'There is more to find. Keep looking, or finish.' : rows.length ? 'Keep going, or tap Done.' : 'Tap the cards of a combination, then Score.'
    else hint = `${view.seats[owner].name} is counting`
  } else if (view.phase === 'muggins') {
    hint = c.pending.includes(me)
      ? `Missed points? Tap any combination ${mine ? 'you' : view.seats[owner].name} missed, then Score.`
      : mine ? 'Others are looking for points you missed.' : 'Looking for missed points'
  } else if (nineteen) {
    hint = 'The only way to score nineteen in cribbage is to score nothing.'
  } else {
    const avail = sumPoints(c.available ?? [])
    hint = missed.length || stolen.length
      ? `${mine ? 'You' : view.seats[owner].name} pegged ${total} of ${avail}.`
      : `${mine ? 'You' : view.seats[owner].name} found everything: ${total}.`
  }

  return (
    <section className={`count-panel is-${c.item}`} aria-label={title} data-count={c.item}>
      <ol className="count-steps" aria-label="Order of the count">
        {steps.map((s, i) => (
          <li key={i} className={`count-step is-${s.item}${i === at ? ' is-now' : i < at ? ' is-done' : ''}`} aria-current={i === at ? 'step' : undefined}>
            {s.item === 'hand' && <Avatar profile={view.seats[s.seat]} size={18} />}
            <span>{s.item === 'crib' ? 'Crib' : s.seat === me ? 'You' : view.seats[s.seat].name}</span>
          </li>
        ))}
      </ol>
      <header className="count-head">
        <h2 className="count-title">
          <span className="peg-dot" style={{ background: `var(--peg-${owner})` }} aria-hidden />
          {title[0].toUpperCase() + title.slice(1)}
        </h2>
        <span className="count-total num" aria-label={`${total} points`}>{total}</span>
      </header>
      <div className="count-tray" key={`${view.dealNo}:${owner}:${c.item}`}>
      {crib && <span className="count-tray-cap" aria-hidden>Crib</span>}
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
      <p className={`count-phrase${phrase.length > 70 ? ' is-long' : ''}`} aria-live="polite">{phrase || (nineteen ? 'Nineteen!' : ' ')}</p>
      <p className={`count-hint${(c.warned || unscored) && view.phase === 'count' ? ' is-warn' : ''}`}>{message ?? hint}</p>
      <div className="count-lists">
        {missed.length > 0 && (
          <div>
            <h3 className="count-sub">Missed</h3>
            <TallyList rows={tallyRows(missed)} tone="missed" />
          </div>
        )}
        <TallyList rows={rows} fresh={held.length > 0} />
        {stolen.map(s => (
          <div key={s.seat}>
            <h3 className="count-sub">Taken by {s.seat === me ? 'you' : view.seats[s.seat].name}</h3>
            <TallyList rows={s.rows} tone="stolen" />
          </div>
        ))}
      </div>
    </section>
  )
}
