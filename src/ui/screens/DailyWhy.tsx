import { useEffect, useMemo, useRef } from 'react'
import type { ThrowEval } from '../../ai/discard'
import { explainThrow, type WhyRow } from '../../daily/explain'
import type { Card } from '../../engine/types'
import { useCribName } from '../cribName'
import { Icon } from '../kit'
import { MiniCards } from './MiniCard'
import { fixed, signed } from './parts'

/** Why the best throw beats another one: a few plain sentences, then the numbers behind them. */
export function DailyWhy({ cards, isDealer, best, other, otherName, onClose }: {
  cards: Card[]; isDealer: boolean; best: ThrowEval; other: ThrowEval
  /** 'Yours', or 'Number 3'. */
  otherName: string; onClose: () => void
}) {
  const why = useMemo(() => explainThrow(cards, isDealer, best, other), [cards, isDealer, best, other])
  const t = useCribName()
  const box = useRef<HTMLElement>(null)
  useEffect(() => { box.current?.focus({ preventScroll: true }); box.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }) }, [other])
  const gap = best.total - other.total

  const rows = (list: WhyRow[]) => list.map((r, i) => (
    <tr key={r.label} className={i === list.length - 1 ? 'why-sum' : undefined}>
      <th scope="row">{t(r.label)}</th>
      <td>{fixed(r.a, 2)}</td>
      <td>{fixed(r.b, 2)}</td>
    </tr>
  ))

  return (
    <section className="why" ref={box} tabIndex={-1} aria-label="Why that throw is best">
      <div className="section-head">
        <h2>Why that is best</h2>
        <button className="icon-btn" onClick={onClose} aria-label="Close the explanation"><Icon name="close" size={20} /></button>
      </div>
      <div className="why-pair">
        <span className="chip good">Best</span>
        <MiniCards cards={best.kept} label="Keep" />
        <MiniCards cards={best.thrown} thrown label="Throw" />
      </div>
      <div className="why-pair">
        <span className="chip">{otherName}</span>
        <MiniCards cards={other.kept} label="Keep" />
        <MiniCards cards={other.thrown} thrown label="Throw" />
      </div>

      <ul className="why-lines">{why.lines.map((l, i) => <li key={i}>{t(l)}</li>)}</ul>

      <table className="why-table">
        <thead>
          <tr><th scope="col"><span className="visually-hidden">Points from</span></th><th scope="col">Best</th><th scope="col">{otherName}</th></tr>
        </thead>
        <tbody>
          <tr className="why-part"><th colSpan={3} scope="rowgroup">Hand you keep</th></tr>
          {rows(why.hand)}
          <tr className="why-part"><th colSpan={3} scope="rowgroup">{t(isDealer ? 'Your crib' : "Other player's crib (counts against you)")}</th></tr>
          {rows(why.crib)}
          <tr className="why-total"><th scope="row">{t(why.total.label)}</th><td>{fixed(why.total.a, 2)}</td><td>{fixed(why.total.b, 2)}</td></tr>
        </tbody>
      </table>

      {why.gap.length > 0 && <>
        <h3 className="why-h">Where the {fixed(gap, 2)} comes from</h3>
        <ul className="why-gap">
          {why.gap.map(g => (
            <li key={g.label}><span>{t(g.label)}</span><b className={g.points > 0 ? 'up' : 'down'}>{signed(g.points, 2)}</b></li>
          ))}
        </ul>
      </>}
      <p className="dim small">
        {t('Averages over every card that could be cut. The crib rows are what two random cards from the other player would make;')}
        {' '}"Other player's cards" then corrects for what players really throw. Aces are low: they count 1 and run with 2 and 3, never with a king.
      </p>
    </section>
  )
}
