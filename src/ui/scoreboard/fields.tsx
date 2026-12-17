import { useMemo } from 'react'
import type { PlayerProfile } from '../../engine/types'
import type { Friend } from '../../store/types'
import { PRESET_AVATARS } from '../kit'
import { COLOUR_KEYS, MAX_PLAYER_NAME, PEG_COLOURS, type BoardPlayer, type PegColour } from './model'

/** Peg colours in seat order. The same array until a colour changes, so the board is not drawn again for nothing. */
export function useColours(players: BoardPlayer[]): string[] {
  const key = players.map(p => p.colour).join()
  return useMemo(() => key.split(',').map(k => PEG_COLOURS[k as PegColour]), [key])
}

/** A picture for a typed name: your own, a friend's, one of the drawn people, or initials. */
export function faceFor(name: string, me: PlayerProfile | null, friends: Friend[]): { name: string; avatar: string } {
  const same = (x: string) => x.trim().toLowerCase() === name.trim().toLowerCase()
  if (me && same(me.name)) return { name, avatar: me.avatar }
  const friend = friends.find(f => same(f.name))
  if (friend) return { name, avatar: friend.avatar }
  const drawn = PRESET_AVATARS.find(p => p.person && same(p.label))
  return { name, avatar: drawn ? `preset:${drawn.id}` : '' }
}

export const nameOr = (p: BoardPlayer, i: number) => p.name.trim() || `Player ${i + 1}`

/** Names and peg colours. Taking a colour somebody has swaps the two. */
export function PlayerFields({ players, onChange }: { players: BoardPlayer[]; onChange: (p: BoardPlayer[]) => void }) {
  const setColour = (i: number, colour: PegColour) =>
    onChange(players.map((p, j) => (j === i ? { ...p, colour } : p.colour === colour ? { ...p, colour: players[i].colour } : p)))
  return (
    <div className="stack">
      {players.map((p, i) => (
        <fieldset key={i} className="sb-player-field">
          <legend className="field-label">Player {i + 1}</legend>
          <input className="field" value={p.name} maxLength={MAX_PLAYER_NAME} placeholder={`Player ${i + 1}`} aria-label={`Name of player ${i + 1}`}
            autoComplete="off" onChange={e => onChange(players.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)))} />
          <div className="sb-colours" role="group" aria-label={`Peg colour of player ${i + 1}`}>
            {COLOUR_KEYS.map(k => (
              <button key={k} type="button" aria-pressed={p.colour === k} aria-label={k} className="sb-colour"
                style={{ background: PEG_COLOURS[k] }} onClick={() => setColour(i, k)} />
            ))}
          </div>
        </fieldset>
      ))}
    </div>
  )
}
