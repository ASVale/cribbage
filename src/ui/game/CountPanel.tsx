import { cardName, sumPoints } from '../../engine/score'
import type { Card, GameView } from '../../engine/types'
import { PlayingCard } from '../cards/PlayingCard'
import { missedCombos, possessive } from './model'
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
}

/** Counting a hand or the crib: the five cards large, the claims as the traditional spoken tally. */
export function CountPanel({ view, me, width, height, selected, onPick, message }: CountPanelProps) {
  const c = view.claim!
  const owner = c.seat
  const cards = (c.item === 'crib' ? view.crib : view.shownHands[owner]) ?? []
  const starter = view.starter
  const mine = owner === me
  const picking = (view.phase === 'count' && mine) || (view.phase === 'muggins' && c.pending.includes(me))
  const cw = Math.round(Math.max(48, Math.min(height > 480 ? 112 : 96, (width - 40) / 5.3, (height * 0.42) / 1.4)))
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
    if (mine) hint = c.warned ? 'There is more to find. Keep looking, or finish.' : rows.length ? 'Keep going, or tap Done.' : 'Tap the cards of a combination, then Score.'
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
    <section className="count-panel" aria-label={title}>
      <header className="count-head">
        <h2 className="count-title">
          <span className="peg-dot" style={{ background: `var(--peg-${owner})` }} aria-hidden />
          {title[0].toUpperCase() + title.slice(1)}
        </h2>
        <span className="count-total num" aria-label={`${total} points`}>{total}</span>
      </header>
      <div className="count-cards">
        {cards.map(x => (
          <PlayingCard key={x} card={x} width={cw} selected={selected.includes(x)} onTap={picking ? () => onPick(x) : undefined} />
        ))}
        {starter !== null && (
          <span className="count-starter">
            <PlayingCard card={starter} width={cw} selected={selected.includes(starter)} onTap={picking ? () => onPick(starter) : undefined}
              label={`Starter, ${cardName(starter)}`} />
            <span className="count-starter-cap">starter</span>
          </span>
        )}
      </div>
      <p className={`count-phrase${phrase.length > 70 ? ' is-long' : ''}`} aria-live="polite">{phrase || (nineteen ? 'Nineteen!' : ' ')}</p>
      <p className={`count-hint${c.warned && view.phase === 'count' ? ' is-warn' : ''}`}>{message ?? hint}</p>
      <div className="count-lists">
        {missed.length > 0 && (
          <div>
            <h3 className="count-sub">Missed</h3>
            <TallyList rows={tallyRows(missed)} tone="missed" />
          </div>
        )}
        <TallyList rows={rows} />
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
