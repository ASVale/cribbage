import { forwardRef, useCallback, useRef, type CSSProperties } from 'react'
import { cardName } from '../../engine/score'
import type { GameView } from '../../engine/types'
import { PlayingCard } from '../cards/PlayingCard'
import { CutSpread } from './CutSpread'
import { useCribName } from '../cribName'
import { sameSide } from '../../engine/sides'
import { Avatar } from '../kit'
import { possessive, seatName, seatShort, seriesCards, sideColour } from './model'

interface TableProps {
  view: GameView
  me: number
  /** Card width for the table. */
  tw: number
  width: number
  canCut: boolean
  onCut: (index: number) => void
  canHeels: boolean
  onHeels: () => void
  setDeck: (el: HTMLElement | null) => void
  setCrib: (el: HTMLElement | null) => void
  prompt: string | null
}

/** How the crib's cards lie, slightly askew. Kept here so they stay the same objects and are not drawn again. */
const CRIB: CSSProperties[] = [0, 1, 2, 3].map(i => ({ position: 'absolute', transform: `translate(${i * 1.5}px, ${-i * 1.5}px) rotate(${(i - 1.5) * 3}deg)` }))

/** Felt table: deck with the starter, the pegging pile with its running count, the crib beside its owner. */
export const Table = forwardRef<HTMLDivElement, TableProps>(function Table(p, ref) {
  const { view, me, tw } = p
  const t = useCribName()
  const cribOwner = view.dealer
  // The crib sits on the dealer's side of the table: by me when it is mine or my partner's.
  const cribMine = sameSide(view.config, cribOwner, me)
  const pile = seriesCards(view, view.series)
  const earlier = view.played.filter(x => x.series !== view.series).length
  const showCount = view.phase === 'play'
  const pileW = Math.max(tw, p.width - (tw + 22) * 2 - 8)
  // A long series (more likely with more players) lays its cards a little smaller, so each one's corner can still be read.
  const pw = pile.length > 4 ? Math.round(Math.max(tw * 0.78, Math.min(tw, pileW / (1 + (pile.length - 1) * 0.36)))) : tw
  const step = pile.length > 1 ? Math.min(pw * 0.55, (pileW - pw) / (pile.length - 1)) : 0
  // With four or more at the table, who laid the last card is said under the pile, with their face.
  const many = view.config.players > 3 || view.seats.some(s => !!s.mate)
  const last = showCount && pile.length ? view.played[view.played.length - 1] : null
  const cribN = view.cribCount
  // Where the deck goes back to after a cut.
  const deckPlace = useRef<HTMLElement | null>(null)
  const { setDeck } = p
  const placeDeck = useCallback((el: HTMLElement | null) => { deckPlace.current = el; setDeck(el) }, [setDeck])
  const deckHome = useCallback(() => deckPlace.current?.getBoundingClientRect(), [])

  return (
    <div className="table" ref={ref}>
      <div className="table-deck">
        {p.canCut
          ? <span className="deck-gone" ref={placeDeck} style={{ width: tw, height: tw * 1.4 }} />
          : (
            <div className="deck" ref={p.setDeck} aria-label={view.starter !== null ? `Deck. Starter: ${cardName(view.starter)}` : 'Deck'} role="group">
              {view.deckCount > 0 && <>
                <PlayingCard card={null} width={tw} className="deck-under" label="" />
                <PlayingCard card={null} width={tw} className="deck-under2" label="" />
              </>}
              {view.starter !== null
                ? (
                  <span className="starter" data-starter>
                    <PlayingCard card={view.starter} width={tw} onTap={p.canHeels ? p.onHeels : undefined}
                      label={p.canHeels ? `Starter, ${cardName(view.starter)}. Tap for his heels` : `Starter, ${cardName(view.starter)}`}
                      className={p.canHeels ? 'pulse' : undefined} />
                  </span>
                )
                : view.deckCount > 0 && <PlayingCard card={null} width={tw} label="" />}
            </div>
          )}
        <span className="table-label">{view.starter !== null ? 'Starter' : p.canCut ? '' : 'Deck'}</span>
      </div>

      <div className="table-pile" style={{ ['--tw' as string]: `${tw}px` }}>
        {p.prompt && <p className="table-prompt">{p.prompt}</p>}
        {showCount && <div className="pile-row">
          <button type="button" className="count-badge" disabled aria-label={`Count ${view.count}`}>
            <span className="count-num num">{view.count}</span>
            <span className="count-cap">count</span>
          </button>
          {earlier > 0 && (
            <span className="pile-earlier" aria-label={`${earlier} cards played earlier`} role="img">
              <PlayingCard card={null} width={16} label="" />
              <span className="num">{earlier}</span>
            </span>
          )}
        </div>}
        {p.canCut && <CutSpread n={view.deckCount} tw={tw} onCut={p.onCut} wide home={deckHome} />}
        {!p.canCut && <div className="pile" style={{ width: pile.length ? pw + step * (pile.length - 1) : pw, height: pw * 1.4 }}>
          {pile.map((c, i) => {
            const who = view.played.find(x => x.card === c)?.seat ?? 0
            return (
              <span key={c} className="pile-card" data-pile-card={c} style={{ transform: `translateX(${i * step}px)` }}>
                <PlayingCard card={c} width={pw}
                  label={`${cardName(c)}, played by ${who === me ? 'you' : seatName(view, who)}`} />
                <span className="pile-who" style={{ background: sideColour(view, who) }} aria-hidden />
              </span>
            )
          })}
        </div>}
        {many && last && (
          <span key={last.card} className="pile-last" aria-hidden>
            <Avatar profile={view.seats[last.seat]} size={18} ring={sideColour(view, last.seat)} />
            {last.seat === me ? 'You' : seatShort(view, last.seat)}
          </span>
        )}
      </div>

      <div className={`table-crib ${cribMine ? 'is-mine' : 'is-theirs'}`}>
        {view.phase !== 'cutForDeal' && (
          <>
            <div className="crib" ref={p.setCrib} role="img" aria-label={t(`${possessive(view, cribOwner, me)} crib, ${cribN} cards`)}
              style={{ width: tw * 0.8, height: tw * 0.8 * 1.4 }}>
              {cribN === 0 && <span className="crib-empty" />}
              {Array.from({ length: Math.min(cribN, 4) }, (_, i) => (
                <PlayingCard key={i} card={null} width={tw * 0.8} label="" style={CRIB[i]} />
              ))}
            </div>
            <span className="table-label">
              <span className="peg-dot" style={{ background: sideColour(view, cribOwner) }} aria-hidden />
              {t(cribOwner === me ? 'Your crib' : `${seatShort(view, cribOwner)}'s crib`)}
            </span>
          </>
        )}
      </div>
    </div>
  )
})
