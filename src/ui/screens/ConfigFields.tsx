import { useId } from 'react'
import { canPair } from '../../engine/table'
import type { BotLevel, GameConfig, Players, ScoringMode } from '../../engine/types'
import { Segmented, Toggle, type Choice } from './parts'
import { dealNote, pairsHint } from './pairing'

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

const SIZES: Players[] = [2, 3, 4, 5, 6]

/** Two to six, short enough for a 320 px screen. The word "players" is still there for screen readers. */
export function PlayersField({ value, onChange, label = 'Players' }: { value: Players; onChange: (n: Players) => void; label?: string }) {
  const name = useId()
  return (
    <fieldset className="seg-field">
      <legend className="field-label">{label}</legend>
      <div className="seg">
        {SIZES.map(n => (
          <label key={n} className={`seg-opt${n === value ? ' on' : ''}`}>
            <input type="radio" name={name} checked={n === value} onChange={() => onChange(n)} />
            <span>{n}<span className="visually-hidden"> players</span></span>
          </label>
        ))}
      </div>
    </fieldset>
  )
}

/**
 * The switch for playing in pairs, with a line that says what it means at this size. Nothing for fewer than four people.
 * The same switch serves the setup screen and the online room.
 */
export function PairsField({ players, pairs, onChange, always }: { players: Players | number; pairs: boolean; onChange: (pairs: boolean) => void; always?: boolean }) {
  const can = canPair(players)
  if (!can && !always) return null
  const note = can ? dealNote(players, pairs) : ''
  return (
    <div className="stack pairs-field" style={{ gap: 'var(--s2)' }}>
      <div className="list"><Toggle label="Play in pairs" hint={can ? pairsHint(players) : 'Needs four or more players.'} checked={pairs} onChange={onChange} /></div>
      {note && <p className="dim small deal-note">{note}</p>}
    </div>
  )
}

/**
 * `twoOnly`: the number of players is settled already, so it is not asked.
 * `config.players` is the number of people; `config.pairs` is remembered even while fewer than four are chosen.
 */
export function ConfigFields({ config, onChange, disabled, twoOnly }: { config: GameConfig; onChange: (c: GameConfig) => void; disabled?: boolean; twoOnly?: boolean }) {
  return (
    <fieldset className="stack" disabled={disabled} style={{ border: 0, margin: 0, padding: 0, minWidth: 0, gap: 'var(--s4)' }}>
      {!twoOnly && <PlayersField value={config.players} onChange={players => onChange({ ...config, players })} />}
      {!twoOnly && <PairsField players={config.players} pairs={!!config.pairs} onChange={pairs => onChange({ ...config, pairs })} />}
      <Segmented label="Game length" value={config.target} onChange={target => onChange({ ...config, target })} hints
        options={[{ value: 121, label: '121 points', hint: 'The full game.' }, { value: 61, label: '61 points', hint: 'A short game, about half as long.' }]} />
      <Segmented label="Missed points" value={config.scoring} onChange={scoring => onChange({ ...config, scoring })} options={SCORING} hints />
    </fieldset>
  )
}
