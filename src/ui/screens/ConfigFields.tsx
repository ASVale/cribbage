import type { BotLevel, GameConfig, ScoringMode } from '../../engine/types'
import { Segmented, type Choice } from './parts'

export const SCORING: Choice<ScoringMode>[] = [
  { value: 'warn', label: 'Warn me', hint: 'If you miss points, you are told there is more, not where.' },
  { value: 'lost', label: 'Points lost', hint: 'You peg only what you tap. Then you see what you missed.' },
  { value: 'muggins', label: 'Muggins', hint: 'Opponents can tap what you missed and take the points.' },
]
export const LEVELS: Choice<BotLevel>[] = [
  { value: 'easy', label: 'Easy', hint: 'Plays fair cards, misses a few chances.' },
  { value: 'medium', label: 'Medium', hint: 'Solid throws and careful pegging.' },
  { value: 'hard', label: 'Hard', hint: 'Best throws by the numbers, sharp pegging.' },
]

export function ConfigFields({ config, onChange, disabled }: { config: GameConfig; onChange: (c: GameConfig) => void; disabled?: boolean }) {
  return (
    <fieldset className="stack" disabled={disabled} style={{ border: 0, margin: 0, padding: 0, minWidth: 0, gap: 'var(--s4)' }}>
      <Segmented label="Players" value={config.players} onChange={players => onChange({ ...config, players })}
        options={[{ value: 2, label: '2 players' }, { value: 3, label: '3 players' }]} />
      <Segmented label="Game length" value={config.target} onChange={target => onChange({ ...config, target })} hints
        options={[{ value: 121, label: '121 points', hint: 'Full game, twice round the board.' }, { value: 61, label: '61 points', hint: 'Short game, once round the board.' }]} />
      <Segmented label="Missed points" value={config.scoring} onChange={scoring => onChange({ ...config, scoring })} options={SCORING} hints />
    </fieldset>
  )
}
