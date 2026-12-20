import { useCallback, useState, type FormEvent } from 'react'
import { GoogleSignIn, type GoogleResult } from '../../auth/GoogleSignIn'
import { Avatar } from '../kit'
import { CharacterPicker, OwnName } from './Character'
import { squarePhoto } from './squarePhoto'
import { nameError, saveProfile, useAppData } from './deps'
import { Page, PegTrack } from './parts'
import type { Who } from './who'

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

/**
 * First run: who somebody is. `next` is where to go afterwards, for example a room link.
 * Also for a player from before everybody was somebody, who still has an animal or a suit: everything else of theirs stays.
 */
export function Welcome({ next, continueText }: { next: string; continueText?: string }) {
  const before = useAppData().profile
  const [who, setWho] = useState<Who>({ name: '', avatar: '' })
  const [tried, setTried] = useState(false)
  const [googleId, setGoogleId] = useState<string | null>(null)
  const go = continueText ?? (before ? 'Carry on' : 'Start playing')
  const error = who.avatar ? nameError(who.name) : 'Pick somebody first.'

  const submit = (e: FormEvent) => {
    e.preventDefault()
    setTried(true)
    if (error) return
    saveProfile({ name: who.name.trim(), avatar: who.avatar, ...(googleId ? { googleId } : {}) })
    location.hash = next
  }

  // Google only fills in the form; nothing is saved until Start playing.
  const fromGoogle = useCallback(async (g: GoogleResult) => {
    setGoogleId(g.id)
    // The name goes with a picture of their own; the family come with theirs.
    if (g.name) setWho(w => (w.avatar ? w : { ...w, name: g.name! }))
    if (!g.picture) return
    try {
      const res = await fetch(g.picture, { credentials: 'omit', referrerPolicy: 'no-referrer' })
      const blob = await res.blob()
      if (!res.ok || !blob.type.startsWith('image/')) return
      const avatar = await squarePhoto(blob)
      setWho(w => ({ name: g.name || w.name, avatar }))
    } catch { /* they can still pick somebody */ }
  }, [])

  return (
    <Page className="welcome">
      {before
        ? <div className="brand">
          <Avatar profile={before} size={88} />
          <h1>Who are you?</h1>
          <p className="dim">Everybody at the table is somebody now. Pick one of the family and take their name, or make your own picture. Your games, stats, friends and badges all stay, {before.name}.</p>
        </div>
        : <div className="brand">
          <BrandMark />
          <h1>Cribbage</h1>
          <p className="dim">Play with friends, phone to phone. No account needed.</p>
        </div>}
      <PegTrack filled={0} total={24} />
      {!before && (googleId
        ? <p className="note">Signed in with Google. Check who you are, then press {go}. Games and stats stay on this phone.</p>
        : <GoogleSignIn onSignIn={fromGoogle} />)}
      <form className="stack" onSubmit={submit} noValidate>
        <CharacterPicker value={who} onChange={setWho} />
        <OwnName value={who} onChange={setWho} tried={tried} />
        {tried && !who.avatar && <p className="field-error" role="alert">{error}</p>}
        <button className="btn primary big wide" type="submit">{go}</button>
      </form>
      <p className="dim small" style={{ textAlign: 'center' }}><a href="./privacy.html" style={{ color: 'inherit', textDecoration: 'underline' }}>Privacy policy</a></p>
    </Page>
  )
}
