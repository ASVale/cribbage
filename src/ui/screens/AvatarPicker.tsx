import { useState } from 'react'
import { Avatar, Icon, PICKABLE_AVATARS } from '../kit'
import { lookOf } from '../kit/look'
import { AvatarMaker } from './AvatarMaker'

const isOwn = (avatar: string) => avatar.startsWith('data:') || lookOf(avatar) !== null

export function AvatarPicker({ name, value, onChange }: { name: string; value: string; onChange: (avatar: string) => void }) {
  const [making, setMaking] = useState(false)
  // Trying a ready-made picture does not lose the one you made.
  const [own, setOwn] = useState(isOwn(value) ? value : '')
  const mine = isOwn(value) ? value : own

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
        {PICKABLE_AVATARS.map(p => (
          <button
            key={p.id} type="button" className="avatar-choice" aria-label={p.label}
            aria-pressed={value === `preset:${p.id}`} onClick={() => onChange(`preset:${p.id}`)}
          >
            <Avatar profile={{ name, avatar: `preset:${p.id}` }} size={56} />
          </button>
        ))}
      </div>
      {making && <AvatarMaker value={value} onClose={() => setMaking(false)} onDone={a => { setOwn(a); onChange(a); setMaking(false) }} />}
    </fieldset>
  )
}
