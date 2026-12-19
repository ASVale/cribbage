import { useEffect, useMemo, useRef, useState } from 'react'
import { cardLabel } from '../../engine/score'
import { sideOf } from '../../engine/sides'
import type { DealRecord, GameConfig, SeatInfo } from '../../engine/types'
import { useAppData } from '../../store/store'
import { PlayingCard } from '../cards'
import { play } from '../feedback'
import { Avatar } from '../kit'
import { toast } from '../screens/toast'
import { bestHandOf } from './handOfGame'
import { reducedMotion } from './motion'
import { useCribName } from '../cribName'
import { shareHand } from './shareHand'
import { tallyPhrase, tallyRows } from './speech'
import './bestHand.css'

interface BestHandProps {
  history: DealRecord[]
  seats: SeatInfo[]
  /** Seat shown as "Your", or -1. */
  me: number
  /** For the side's colour. Without it each seat has its own. */
  config?: Pick<GameConfig, 'players' | 'pairs'>
}

/** Steps of a replay: 0 to 4 the hand drops in, 5 the starter turns up, then one per line, then the total. */
const STARTER_STEP = 5
const FIRST_ROW = 6

const cardWidth = () => {
  const w = typeof window === 'undefined' ? 400 : window.innerWidth
  return w < 360 ? 44 : w < 430 ? 52 : 62
}

/** The biggest hand of a finished game, with a replay of its count and a picture to share. */
export function BestHand({ history, seats, me, config }: BestHandProps) {
  const { settings } = useAppData()
  const t = useCribName()
  const best = useMemo(() => bestHandOf(history), [history])
  const rows = useMemo(() => (best ? tallyRows(best.combos) : []), [best])
  const [width] = useState(cardWidth)
  const [step, setStep] = useState<number | null>(null)
  const [said, setSaid] = useState('')
  const [sharing, setSharing] = useState(false)
  const timers = useRef<number[]>([])

  const clear = () => { timers.current.forEach(t => clearTimeout(t)); timers.current = [] }
  useEffect(() => clear, [])

  if (!best) return null
  const owner = seats[best.seat]
  const ownerName = owner ? (owner.mate ? `${owner.name} and ${owner.mate.name}` : owner.name) : 'Player'
  const whose = best.seat === me ? 'Your' : `${ownerName}'s`
  const title = t(`${whose} ${best.item}`)
  const done = FIRST_ROW + rows.length
  const running = step !== null && step < done
  const pts = `${best.points} ${best.points === 1 ? 'point' : 'points'}`
  const summary = `${title}, ${pts}. ${tallyPhrase(rows)}`

  const replay = () => {
    clear()
    if (reducedMotion()) {
      setStep(null)
      setSaid(summary)
      return
    }
    const k = settings.speed === 'fast' ? 0.5 : 1
    const rowGap = Math.max(500, Math.min(1200, 4800 / rows.length))
    const plan: { at: number; run: () => void }[] = []
    let at = 0
    for (let i = 1; i <= 4; i++) {
      at += 380
      plan.push({ at, run: () => { setStep(i); play('card') } })
    }
    at += 600
    plan.push({ at, run: () => { setStep(STARTER_STEP); play('card') } })
    at += 700
    rows.forEach((_, r) => {
      plan.push({ at, run: () => { setStep(FIRST_ROW + r); play('score') } })
      at += rowGap
    })
    plan.push({
      at: at + 200,
      run: () => { setStep(done); play(best.points >= 20 ? 'big' : 'score'); setSaid(summary) },
    })
    setSaid('')
    setStep(0)
    timers.current = plan.map(p => window.setTimeout(p.run, p.at * k))
  }

  const share = async () => {
    setSharing(true)
    const result = await shareHand({ best, name: ownerName, fourColour: settings.fourColour })
    setSharing(false)
    if (result === 'saved') toast('Picture saved')
    else if (result === 'failed') toast('Could not make the picture')
  }

  const s = step ?? -1
  const rowIdx = running && s >= FIRST_ROW ? s - FIRST_ROW : -1
  const row = rowIdx >= 0 ? rows[rowIdx] : null
  const total = !running ? best.points : row ? row.total : 0
  const shownRows = !running ? rows.length : rowIdx + 1
  const words = row ? tallyPhrase([row]) : running && s >= STARTER_STEP ? 'The starter' : ''
  const all = [...best.cards, best.starter]

  const slotClass = (i: number) => {
    const c = all[i]
    const cls = ['bh-slot']
    if (i === 4) cls.push('bh-starter')
    if (running && i < 4) cls.push(s > i ? 'is-in' : 'is-hidden')
    if (row) cls.push(row.cards.includes(c) ? 'is-lift' : 'is-dim')
    return cls.join(' ')
  }
  const starterUp = !running || s >= STARTER_STEP

  return (
    <section className="panel best-hand">
      <h2>Hand of the game</h2>
      <div className="bh-head">
        {owner && <Avatar profile={owner} size={44} ring={`var(--peg-${config ? sideOf(config, best.seat) : best.seat})`} />}
        <p className="bh-who">{title}, deal {best.dealNo}</p>
        <b key={step === done ? 'pop' : 'still'} className={`bh-total num${step === done ? ' is-pop' : ''}`} aria-hidden>{total}</b>
      </div>

      <div className="bh-cards" role="img" aria-label={`${best.cards.map(cardLabel).join(' ')}, starter ${cardLabel(best.starter)}`}>
        {all.map((c, i) => (
          <span key={i === 4 ? `s${starterUp}` : c} className={slotClass(i)}>
            <span className="bh-lift">
              <PlayingCard card={i === 4 && !starterUp ? null : c} width={width} label="" className={i === 4 && running && starterUp ? 'bh-flip' : undefined} />
            </span>
            {i === 4 && <span className="bh-starter-label">Starter</span>}
          </span>
        ))}
      </div>

      <p className="bh-words" aria-hidden>{running ? <span key={step} className="bh-say">{words}</span> : pts}</p>

      <ol className="bh-lines">
        {rows.map((r, i) => (
          <li key={i} className={`bh-line${i < shownRows ? '' : ' is-later'}${i === rowIdx ? ' is-now' : ''}`}>
            <span className="bh-line-cards" aria-hidden>
              {r.cards.map(c => <PlayingCard key={c} card={c} width={22} label="" />)}
            </span>
            <span className="bh-line-label">{r.label}</span>
            <b className="bh-line-total num">{r.total}</b>
          </li>
        ))}
      </ol>

      <div className="bh-actions">
        <button type="button" className="btn" onClick={replay} disabled={running}>Replay</button>
        <button type="button" className="btn" onClick={share} disabled={sharing}>Share</button>
      </div>
      <p className="bh-sr" aria-live="polite">{said}</p>
    </section>
  )
}
