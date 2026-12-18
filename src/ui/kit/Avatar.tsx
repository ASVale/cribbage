import { memo } from 'react'
import type { Emote } from '../../net/types'
import { initialsBg, presetArt } from './avatars'
import { useDecor } from './decor'
import { paperCrown, santaHat } from './festive'
import { madeArt } from './made'
import { moodArt as personMood } from './people'
import './kit.css'

const moodArt = (id: string, mood: Emote) => personMood(id, mood) ?? madeArt(id, mood)?.art ?? null

interface AvatarProps {
  /** With an `id`, the picture can wear what its player has won: a paper crown, or the owner's own Santa hat. */
  profile: { name: string; avatar: string; id?: string }
  size: number
  /** Ring colour, for example a seat colour. */
  ring?: string
  /** Text for screen readers. Defaults to none, since a name is usually shown next to it. */
  label?: string
  /** A reaction. Only faces have them; other pictures stay as they are. */
  mood?: Emote
}

/** True if this picture has its own drawing for each reaction. */
export const hasMoods = (avatar: string) => avatar.startsWith('preset:') && moodArt(avatar.slice(7), 'nice') !== null

const initials = (name: string) =>
  name.trim().split(/\s+/).slice(0, 2).map(w => [...w][0] ?? '').join('').toUpperCase() || '?'

/**
 * Round player picture: a preset drawing, a photo, or initials. Drawings have dozens of shapes, so one is only drawn
 * again when it changes; the profile object itself is often a fresh copy of the same thing.
 */
export const Avatar = memo(function Avatar({ profile, size, ring, label, mood }: AvatarProps) {
  const { avatar, name, id } = profile
  const decor = useDecor()
  // Father Christmas has his own hat.
  const worn = decor.crownId !== null && id === decor.crownId ? paperCrown
    : avatar !== 'preset:santa' && (decor.festive || (decor.hatId !== null && id === decor.hatId)) ? santaHat : null
  const top = worn && <svg className="avatar-top" viewBox="0 0 64 64" aria-hidden focusable="false">{worn}</svg>
  const ringWidth = ring ? Math.max(2, Math.round(size / 18)) : 0
  const style = {
    width: size, height: size,
    boxShadow: ring ? `0 0 0 ${ringWidth}px ${ring}` : undefined,
  }
  const a11y = label ? { role: 'img', 'aria-label': label } : { 'aria-hidden': true }

  if (avatar.startsWith('data:image/'))
    return <span className="avatar" style={style} {...a11y}><img src={avatar} alt="" draggable={false} />{top}</span>

  const preset = avatar.startsWith('preset:') ? presetArt(avatar.slice(7)) : null
  const moodDrawing = preset && mood ? moodArt(preset.id, mood) : null
  if (preset)
    return (
      <span className={`avatar${moodDrawing ? ` has-mood mood-${mood}` : ''}`} style={style} {...a11y}>
        <svg viewBox="0 0 64 64" width={size} height={size}>
          <circle cx="32" cy="32" r="32" fill={preset.bg} />
          {moodDrawing ? <g className="fx-face">{moodDrawing}</g> : preset.art}
          {worn}
        </svg>
      </span>
    )

  return (
    <span className="avatar initials" style={{ ...style, background: initialsBg(name), fontSize: size * 0.4 }} {...a11y}>
      <span>{initials(name)}</span>{top}
    </span>
  )
}, (a, b) => a.profile.avatar === b.profile.avatar && a.profile.name === b.profile.name && a.profile.id === b.profile.id
  && a.size === b.size && a.ring === b.ring && a.label === b.label && a.mood === b.mood)
