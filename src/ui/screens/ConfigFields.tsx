import type { BotLevel, GameConfig, ScoringMode } from '../../engine/types'
import { Segmented, type Choice } from './parts'

export const SCORING: Choice<ScoringMode>[] = [
  { value: 'warn', label: 'Warn me', hint: 'Miss points in the count and you are told there is more, not where.' },
  { value: 'lost', label: 'Points lost', hint: 'In the count you peg only what you tap. Then you see what you missed.' },
  { value: 'muggins', label: 'Muggins', hint: 'Opponents can tap what you missed in the count and take the points.' },
]
export const LEVELS: Choice<BotLevel>[] = [
  { value: 'easy', label: 'Easy', hint: 'Plays fair cards, misses a few chances.' },
  { value: 'medium', label: 'Medium', hint: 'Solid throws and careful pegging.' },
  { value: 'hard', label: 'Hard', hint: 'Best throws by the numbers, sharp pegging.' },
]

/** `twoOnly`: the number of players is settled already, so it is not asked. */
export function ConfigFields({ config, onChange, disabled, twoOnly }: { config: GameConfig; onChange: (c: GameConfig) => void; disabled?: boolean; twoOnly?: boolean }) {
  return (
    <fieldset className="stack" disabled={disabled} style={{ border: 0, margin: 0, padding: 0, minWidth: 0, gap: 'var(--s4)' }}>
      {!twoOnly && <Segmented label="Players" value={config.players} onChange={players => onChange({ ...config, players })}
        options={[{ value: 2, label: '2 players' }, { value: 3, label: '3 players' }]} />}
      <Segmented label="Game length" value={config.target} onChange={target => onChange({ ...config, target })} hints
        options={[{ value: 121, label: '121 points', hint: 'The full game.' }, { value: 61, label: '61 points', hint: 'A short game, about half as long.' }]} />
      <Segmented label="Missed points" value={config.scoring} onChange={scoring => onChange({ ...config, scoring })} options={SCORING} hints />
    </fieldset>
  )
}
