import { useState, type FormEvent } from 'react'
import { Avatar, PICKABLE_AVATARS } from '../kit'
import { AvatarPicker } from './AvatarPicker'
import { nameError, saveProfile } from './deps'
import { Page, PegTrack } from './parts'

export const NAME_MIN = 2
export const NAME_MAX = 16

export function BrandMark({ size = 88 }: { size?: number }) {
  return (
    <svg className="brand-mark" width={size} height={size} viewBox="0 0 64 64" aria-hidden>
      <rect x="2" y="2" width="60" height="60" rx="16" fill="#5a3a22" />
      <rect x="6" y="6" width="52" height="52" rx="12" fill="#a46a3c" />
      {[0, 1, 2].map(c => [0, 1, 2, 3, 4].map(r =>
        <circle key={`${c}${r}`} cx={20 + c * 12} cy={15 + r * 8.5} r="2.1" fill="#3a2414" />))}
      <circle cx="20" cy="32" r="4.6" fill="#e5534b" stroke="#fffdf8" strokeWidth="1.4" />
      <circle cx="32" cy="49" r="4.6" fill="#4f9cf0" stroke="#fffdf8" strokeWidth="1.4" />
      <circle cx="44" cy="23.5" r="4.6" fill="#f0b23e" stroke="#fffdf8" strokeWidth="1.4" />
    </svg>
  )
}

/** First run: name and avatar. `next` is where to go afterwards, for example a room link. */
export function Welcome({ next, continueText }: { next: string; continueText?: string }) {
  const [name, setName] = useState('')
  const [avatar, setAvatar] = useState(() => `preset:${PICKABLE_AVATARS[Math.floor(Math.random() * PICKABLE_AVATARS.length)].id}`)
  const [tried, setTried] = useState(false)
  const error = nameError(name)

  const submit = (e: FormEvent) => {
    e.preventDefault()
    setTried(true)
    if (error) return
    saveProfile({ name: name.trim(), avatar })
    location.hash = next
  }

  return (
    <Page className="welcome">
      <div className="brand">
        <BrandMark />
        <h1>Cribbage</h1>
        <p className="dim">Play with friends, phone to phone. No account needed.</p>
      </div>
      <PegTrack filled={0} total={24} />
      <form className="stack" onSubmit={submit} noValidate>
        <div className="avatar-preview"><Avatar profile={{ name: name || '?', avatar }} size={88} ring="var(--green)" /></div>
        <div>
          <label className="field-label" htmlFor="name">Your name</label>
          <input
            id="name" className="field" value={name} maxLength={NAME_MAX} autoComplete="nickname" enterKeyHint="done"
            placeholder="How friends will see you" onChange={e => setName(e.target.value)}
            aria-invalid={tried && !!error} aria-describedby="name-help"
          />
          <p id="name-help" className={tried && error ? 'field-error' : 'dim small'} style={{ marginTop: 6 }}>
            {tried && error ? error : `${NAME_MIN} to ${NAME_MAX} characters. You can change it later.`}
          </p>
        </div>
        <AvatarPicker name={name || '?'} value={avatar} onChange={setAvatar} />
        <button className="btn primary big wide" type="submit">{continueText ?? 'Start playing'}</button>
      </form>
    </Page>
  )
}
