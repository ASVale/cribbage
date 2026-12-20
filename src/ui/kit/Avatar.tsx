import { memo } from 'react'
import type { Emote } from '../../net/types'
import { hatless, initialsBg, presetArt } from './avatars'
import { smells, useDecor } from './decor'
import { headwear, personIn, reek } from './festive'
import { madeArt } from './made'
import { bareArt, moodArt as personMood } from './people'
import './kit.css'

const moodArt = (id: string, mood: Emote) => personMood(id, mood) ?? madeArt(id, mood)?.art ?? null

interface AvatarProps {
  /** With an `id`, the picture can wear what its player has won: a paper crown, or the owner's own Santa hat. */
  profile: { name: string; avatar: string; id?: string; smelly?: true }
  size: number
  /** Ring colour, for example a seat colour. */
  ring?: string
  /** Text for screen readers. Defaults to none, since a name is usually shown next to it. */
  label?: string
  /** A reaction. Only faces have them; other pictures stay as they are. */
  mood?: Emote
  /** In Cam and Bert's shop, which puts the peg on and takes it off by itself, and hands out the hat. */
  shop?: 'bare' | 'boater'
}

/** True if this picture has its own drawing for each reaction. */
export const hasMoods = (avatar: string) => avatar.startsWith('preset:') && moodArt(avatar.slice(7), 'nice') !== null

const initials = (name: string) =>
  name.trim().split(/\s+/).slice(0, 2).map(w => [...w][0] ?? '').join('').toUpperCase() || '?'

/**
 * Round player picture: a preset drawing, a photo, or initials. Drawings have dozens of shapes, so one is only drawn
 * again when it changes; the profile object itself is often a fresh copy of the same thing.
 */
export const Avatar = memo(function Avatar({ profile, size, ring, label, mood, shop }: AvatarProps) {
  const { avatar, name, id } = profile
  const decor = useDecor()
  const who = personIn(avatar)
  // At Christmas only people, and the Muggins, wear a hat: animals, suits, photos and initials stay as they are. A crown from a cracker, or the
  // hat won from Father Christmas or from Cam and Bert, is worn by its owner whatever their picture. Those three have hats of their own.
  const worn = avatar === 'preset:camandbert' ? null : shop === 'boater' ? headwear('boater', who) : decor.crownId !== null && id === decor.crownId ? headwear('crown', who)
    : avatar !== 'preset:santa' && decor.boaterId !== null && id === decor.boaterId ? headwear('boater', who)
    : avatar !== 'preset:santa' && ((decor.festive && who !== null) || (decor.hatId !== null && id === decor.hatId)) ? headwear('hat', who) : null
  const top = worn && <svg className="avatar-top" viewBox="0 0 64 64" aria-hidden focusable="false">{worn}</svg>
  const smell = !shop && smells(profile, decor) && <svg className={`avatar-top avatar-reek${size >= 56 ? ' is-live' : ''}`} viewBox="0 0 64 64" aria-hidden focusable="false" dangerouslySetInnerHTML={{ __html: reek(avatar) }} />
  const ringWidth = ring ? Math.max(2, Math.round(size / 18)) : 0
  const style = {
    width: size, height: size,
    boxShadow: ring ? `0 0 0 ${ringWidth}px ${ring}` : undefined,
  }
  const a11y = label ? { role: 'img', 'aria-label': label } : { 'aria-hidden': true }

  if (avatar.startsWith('data:image/'))
    return <span className="avatar" style={style} {...a11y}><img src={avatar} alt="" draggable={false} />{top}{smell}</span>

  const preset = avatar.startsWith('preset:') ? presetArt(avatar.slice(7)) : null
  // Alex's bean hat and the Muggins's burglar's hat come off before another hat goes on.
  const bare = preset && worn && who ? bareArt(who, mood) ?? hatless(who) : null
  const moodDrawing = preset && mood ? (bare && hasMoods(avatar) ? bare : moodArt(preset.id, mood)) : null
  if (preset)
    return (
      <span className={`avatar${moodDrawing ? ` has-mood mood-${mood}` : ''}`} style={style} {...a11y}>
        <svg viewBox="0 0 64 64" width={size} height={size}>
          <circle cx="32" cy="32" r="32" fill={preset.bg} />
          {/* The hat or crown is inside the part that moves, so it laughs, winces and hops with the head. */}
          {moodDrawing ? <g className="fx-face">{moodDrawing}{worn}</g> : <>{bare ?? preset.art}{worn}</>}
        </svg>
        {smell}
      </span>
    )

  return (
    <span className="avatar initials" style={{ ...style, background: initialsBg(name), fontSize: size * 0.4 }} {...a11y}>
      <span>{initials(name)}</span>{top}{smell}
    </span>
  )
}, (a, b) => a.profile.avatar === b.profile.avatar && a.profile.name === b.profile.name && a.profile.id === b.profile.id && a.profile.smelly === b.profile.smelly
  && a.size === b.size && a.ring === b.ring && a.label === b.label && a.mood === b.mood && a.shop === b.shop)
