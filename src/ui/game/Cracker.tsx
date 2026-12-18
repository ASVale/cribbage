import { paperCrown } from '../kit/festive'
import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import type { SeatInfo } from '../../engine/types'
import { crownSeat, crownSpent, getCrown, setCrown } from '../../store/crown'
import { buzz, play } from '../feedback'
import { Avatar } from '../kit'
import { jokeFor } from './jokes'
import { reducedMotion } from './motion'
import './cracker.css'

/** A paper crown to lay over a round 64 by 64 avatar: a tilted zigzag band across the top. Shapes only, no svg wrapper. */

/** One half of the cracker: a twisted end and half of the patterned middle. Drawn facing left; the right half is mirrored by css. */
const half = (
  <svg viewBox="0 0 120 80" aria-hidden focusable="false">
    <path d="M2 40 L26 22 L26 58 Z" fill="#c8932a" />
    <path d="M26 22 L40 24 L40 56 L26 58 Z" fill="#ffd34d" />
    <rect x="40" y="16" width="80" height="48" fill="#c4332b" />
    <rect x="40" y="16" width="80" height="8" fill="#1f7a43" />
    <rect x="40" y="56" width="80" height="8" fill="#1f7a43" />
    <g fill="#ffd34d">
      <circle cx="58" cy="40" r="6" />
      <circle cx="82" cy="40" r="6" />
      <circle cx="106" cy="40" r="6" />
    </g>
    <g fill="#c4332b">
      <circle cx="58" cy="40" r="2.2" />
      <circle cx="82" cy="40" r="2.2" />
      <circle cx="106" cy="40" r="2.2" />
    </g>
    <path d="M40 28 L120 28 M40 52 L120 52" stroke="#ffd34d" strokeWidth="1.5" strokeDasharray="4 4" />
  </svg>
)

const BITS = Array.from({ length: 10 }, (_, i) => ({ a: i * 36 + (i % 2 ? 8 : -6), r: 48 + (i % 3) * 14 }))

/** A cracker to pull on the result screen: a joke, and a paper crown for one player to wear through the next game. */
export function Cracker({ gameId, startedAt, seats }: { gameId: string; startedAt: number; seats: SeatInfo[] }) {
  const [pulled, setPulled] = useState(() => getCrown()?.gameId === gameId)
  const [fresh, setFresh] = useState(false)
  const [answer, setAnswer] = useState(pulled)
  const [said, setSaid] = useState('')
  const timer = useRef<number | undefined>(undefined)
  const joke = useMemo(() => jokeFor(gameId), [gameId])
  const winner = seats[crownSeat(gameId, seats.length)]

  useEffect(() => {
    const c = getCrown()
    if (c && crownSpent(c, { id: gameId, startedAt })) setCrown(null)
    return () => window.clearTimeout(timer.current)
  }, [gameId, startedAt])

  useEffect(() => {
    if (pulled && answer && winner) setSaid(`${joke.q} ${joke.a} ${winner.name} wins the paper crown.`)
  }, [pulled, answer, joke, winner])

  const pull = () => {
    if (pulled || !winner) return
    const calm = reducedMotion()
    setCrown({ id: winner.id, gameId, at: Date.now() })
    setPulled(true)
    play('pop')
    buzz('light')
    if (calm) {
      setAnswer(true)
      return
    }
    setFresh(true)
    timer.current = window.setTimeout(() => setAnswer(true), 1000)
  }

  const cls = `ck-cracker${pulled ? (fresh ? ' is-snap' : ' is-open') : ''}`

  return (
    <section className="panel cracker">
      <h2>Pull a cracker</h2>
      <div className={cls} onClick={pull} aria-hidden>
        <span className="ck-half ck-l">{half}</span>
        <span className="ck-half ck-r">{half}</span>
        {fresh && (
          <span className="ck-burst">
            {BITS.map((b, i) => <i key={i} className={`ck-bit-${i % 3}`} style={{ '--a': `${b.a}deg`, '--r': `${b.r}px` } as CSSProperties} />)}
          </span>
        )}
      </div>

      {!pulled && <button type="button" className="btn ck-pull" onClick={pull}>Pull</button>}

      {pulled && (
        <div className="ck-joke" aria-hidden>
          <p className="ck-q">{joke.q}</p>
          {answer && <p className="ck-a">{joke.a}</p>}
        </div>
      )}

      {pulled && answer && winner && (
        <div className="ck-win" aria-hidden>
          <Avatar profile={winner} size={44} />
          <div className="ck-win-text">
            <p className="ck-win-line">
              <svg className="ck-crown" viewBox="4 0 56 24" aria-hidden focusable="false">{paperCrown}</svg>
              {winner.name} wins the paper crown
            </p>
            <p className="ck-quiet">Worn in the next game</p>
          </div>
        </div>
      )}
      <p className="ck-sr" aria-live="polite">{said}</p>
    </section>
  )
}
