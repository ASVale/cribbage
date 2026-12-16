import { initialsBg, presetArt } from './avatars'
import './kit.css'

interface AvatarProps {
  profile: { name: string; avatar: string }
  size: number
  /** Ring colour, for example a seat colour. */
  ring?: string
  /** Text for screen readers. Defaults to none, since a name is usually shown next to it. */
  label?: string
}

const initials = (name: string) =>
  name.trim().split(/\s+/).slice(0, 2).map(w => [...w][0] ?? '').join('').toUpperCase() || '?'

/** Round player picture: a preset drawing, a photo, or initials. */
export function Avatar({ profile, size, ring, label }: AvatarProps) {
  const { avatar, name } = profile
  const ringWidth = ring ? Math.max(2, Math.round(size / 18)) : 0
  const style = {
    width: size, height: size,
    boxShadow: ring ? `0 0 0 ${ringWidth}px ${ring}` : undefined,
  }
  const a11y = label ? { role: 'img', 'aria-label': label } : { 'aria-hidden': true }

  if (avatar.startsWith('data:image/'))
    return <span className="avatar" style={style} {...a11y}><img src={avatar} alt="" draggable={false} /></span>

  const preset = avatar.startsWith('preset:') ? presetArt(avatar.slice(7)) : null
  if (preset)
    return (
      <span className="avatar" style={style} {...a11y}>
        <svg viewBox="0 0 64 64" width={size} height={size}>
          <circle cx="32" cy="32" r="32" fill={preset.bg} />
          {preset.art}
        </svg>
      </span>
    )

  return (
    <span className="avatar initials" style={{ ...style, background: initialsBg(name), fontSize: size * 0.4 }} {...a11y}>
      {initials(name)}
    </span>
  )
}
