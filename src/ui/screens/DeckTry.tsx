import { useState } from 'react'
import { useAppData } from '../../store/store'
import { CutSpread } from '../game/CutSpread'
import { motionScale } from '../game/motion'
import { ShufflePanel } from '../game/ShufflePanel'
import '../game/game.css'

const nothing = () => {}

/** A deck and a spread to try the chosen shuffle and cut on, away from a game. */
export function DeckTry() {
  const { settings } = useAppData()
  const [n, setN] = useState(0)
  const k = motionScale(settings.speed)
  if (!k) return null
  return (
    <div className="deck-try">
      <p className="field-label">Try them</p>
      <div className="deck-try-felt">
        <ShufflePanel key={`${n}${settings.shuffleStyle}`} demo mine name={null} width={236} height={252} k={k} wait={false} onDone={() => setN(x => x + 1)} />
        <div className="deck-try-cut"><CutSpread key={settings.cutStyle} n={52} tw={40} onCut={nothing} wide /></div>
      </div>
      <p className="dim small">Tap the deck to shuffle it. Hold the row of cards, slide along it and let go to cut.</p>
    </div>
  )
}
