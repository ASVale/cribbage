import { useId } from 'react'
import type { Settings } from '../../store/types'
import { BOARD_STYLES } from '../scoreboard/model'
import { BoardArt } from './Board'
import { boardLayout, type Tracks } from './layout'

const LABELS: Record<Settings['board'], string> = { walnut: 'Walnut', maple: 'Maple', cherry: 'Cherry', slate: 'Slate', ocean: 'Ocean', beans: 'Baked beans', jumper: 'Christmas' }
/** The picture has as many tracks as `colours`, two to six; without them it shows two. */
const DEFAULT_COLOURS = ['var(--peg-0)', 'var(--peg-1)']

/** Pick a board by looking at it. `colours` (the same array between draws) paints the tracks. */
export function BoardStyles({ value, onChange, colours = DEFAULT_COLOURS, target = 121 }: {
  value: Settings['board']; onChange: (v: Settings['board']) => void; colours?: string[]; target?: 121 | 61
}) {
  const name = useId()
  const layout = boardLayout(target, Math.max(2, Math.min(6, colours.length)) as Tracks)
  return (
    <fieldset className="seg-field">
      <legend className="field-label">Board</legend>
      <div className="board-styles">
        {BOARD_STYLES.map(s => (
          <label key={s} className={`board-style${s === value ? ' on' : ''}`}>
            <input type="radio" name={name} checked={s === value} onChange={() => onChange(s)} />
            <span className="board-style-art" style={{ aspectRatio: `${layout.w} / ${layout.h}` }}>
              <BoardArt layout={layout} theme={s} colours={colours} />
            </span>
            <span>{LABELS[s]}</span>
          </label>
        ))}
      </div>
    </fieldset>
  )
}
