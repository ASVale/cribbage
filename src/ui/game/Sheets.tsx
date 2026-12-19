import { useState } from 'react'
import type { GameConfig, PlayerProfile } from '../../engine/types'
import type { Emote } from '../../net/types'
import { Avatar, hasMoods, Sheet } from '../kit'
import { useCribName } from '../cribName'
import { EMOTES } from './model'

const VALUES: [string, string][] = [
  ['Fifteen', '2'], ['Pair', '2'], ['Three of a kind (pair royal)', '6'], ['Four of a kind', '12'],
  ['Run', '1 per card'], ['Flush in hand', '4, or 5 with the starter'], ['Flush in crib', '5, all five cards'],
  ['One for his nob (jack of the starter suit)', '1'], ['His heels (starter is a jack)', '2 to the dealer'],
  ['Thirty-one', '2'], ['Go', '1'], ['Last card', '1'],
]

const MODES: Record<GameConfig['scoring'], string> = {
  warn: 'Warn me: in the count, you are told if points are left, but not where.',
  lost: 'Points are lost: anything you miss in the count is shown after you finish.',
  muggins: 'Muggins: opponents can take the points you miss in the count.',
}

export function MenuSheet({ open, onClose, config, onLeave }: { open: boolean; onClose: () => void; config: GameConfig; onLeave: () => void }) {
  const [confirm, setConfirm] = useState(false)
  const t = useCribName()
  const close = () => { setConfirm(false); onClose() }
  return (
    <Sheet open={open} onClose={close} title={confirm ? 'Leave this game?' : 'Game menu'}>
      {confirm ? (
        <div className="stack">
          <p className="dim">The game stops for you. You may be able to continue it from the home screen.</p>
          <button type="button" className="btn danger wide" onClick={onLeave}>Leave game</button>
          <button type="button" className="btn wide" onClick={() => setConfirm(false)}>Keep playing</button>
        </div>
      ) : (
        <div className="stack">
          <p className="small dim">First to {config.target}. {MODES[config.scoring]} Skunk below {config.target === 121 ? 91 : 31}.</p>
          <table className="rules-table">
            <tbody>
              {VALUES.map(([k, v]) => <tr key={k}><th scope="row">{t(k)}</th><td>{v}</td></tr>)}
            </tbody>
          </table>
          <p className="small dim">{t('Pegging scores itself. To count a hand or crib, tap the cards of one combination, then Score. A double run is its two runs and the pair.')}</p>
          <button type="button" className="btn danger wide" onClick={() => setConfirm(true)}>Leave game</button>
        </div>
      )}
    </Sheet>
  )
}

export function EmoteSheet({ open, onClose, onPick, profile }: { open: boolean; onClose: () => void; onPick: (e: Emote) => void; profile: PlayerProfile }) {
  const faces = hasMoods(profile.avatar)
  return (
    <Sheet open={open} onClose={onClose} title="Say something">
      <div className={`emote-grid${faces ? ' has-faces' : ''}`}>
        {EMOTES.map(e => (
          <button key={e.id} type="button" className={faces ? 'emote-face' : 'btn'} onClick={() => { onPick(e.id); onClose() }}>
            {faces && <Avatar profile={profile} size={64} mood={e.id} />}
            {e.text}
          </button>
        ))}
      </div>
    </Sheet>
  )
}
