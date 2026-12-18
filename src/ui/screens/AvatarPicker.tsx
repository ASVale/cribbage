import { useState } from 'react'
import { useAppData } from '../../store/store'
import { Avatar, BOSS_AVATARS, Icon, PICKABLE_AVATARS, PRESET_AVATARS } from '../kit'
import { lookOf } from '../kit/look'
import { AvatarMaker } from './AvatarMaker'

const isOwn = (avatar: string) => avatar.startsWith('data:') || lookOf(avatar) !== null

export function AvatarPicker({ name, value, onChange }: { name: string; value: string; onChange: (avatar: string) => void }) {
  const [making, setMaking] = useState(false)
  // Trying a ready-made picture does not lose the one you made.
  const [own, setOwn] = useState(isOwn(value) ? value : '')
  const mine = isOwn(value) ? value : own
  // The last opponent's picture is a prize: it appears here once they have been beaten on this phone.
  const won = useAppData().family.boss !== null
  const choices = won ? [...PICKABLE_AVATARS, ...BOSS_AVATARS] : PICKABLE_AVATARS
  // A picture chosen before it left the list stays on offer to the player who has it.
  const [kept] = useState(() => (!isOwn(value) && value.startsWith('preset:') && !choices.some(p => `preset:${p.id}` === value)
    ? PRESET_AVATARS.find(p => `preset:${p.id}` === value && !p.bot && !p.guest && !p.boss) ?? null : null))

  return (
    <fieldset className="seg-field">
      <legend className="field-label">Avatar</legend>
      <button type="button" className="btn wide maker-open" onClick={() => setMaking(true)}>
        <Icon name="camera" size={20} />{lookOf(value) ? 'Change your avatar' : 'Make one from a photo'}
      </button>
      <div className="avatar-grid">
        {mine && (
          <button type="button" className="avatar-choice" aria-label="Your own" aria-pressed={value === mine} onClick={() => onChange(mine)}>
            <Avatar profile={{ name, avatar: mine }} size={56} />
          </button>
        )}
        {[...(kept ? [kept] : []), ...choices].map(p => (
          <button
            key={p.id} type="button" className="avatar-choice" aria-label={p.label}
            aria-pressed={value === `preset:${p.id}`} onClick={() => onChange(`preset:${p.id}`)}
          >
            <Avatar profile={{ name, avatar: `preset:${p.id}` }} size={56} />
          </button>
        ))}
        {/* Somebody is hiding. Not a button: there is nothing to choose until they are beaten. */}
        {!won && <span className="avatar-choice avatar-secret" role="img" aria-label="A secret picture. Not yours yet.">?</span>}
      </div>
      {making && <AvatarMaker value={value} onClose={() => setMaking(false)} onDone={a => { setOwn(a); onChange(a); setMaking(false) }} />}
    </fieldset>
  )
}
