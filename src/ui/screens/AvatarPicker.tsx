import { useEffect, useRef, useState } from 'react'
import { useAppData } from '../../store/store'
import { Avatar, BOSS_AVATARS, Icon, PICKABLE_AVATARS, PRESET_AVATARS } from '../kit'
import { lookOf } from '../kit/look'
import { AvatarMaker } from './AvatarMaker'

const isOwn = (avatar: string) => avatar.startsWith('data:') || lookOf(avatar) !== null

const LOCKED = 'Locked. Beat everyone in Play the family to unlock.'

/**
 * Somebody is hiding. Not a button: there is nothing to choose until they are beaten.
 * Pointing at it, or tapping it on a phone, says how to unlock it. The words sit above the tile's row, across the grid,
 * so they fit whichever column the tile lands in.
 */
function Secret() {
  const tile = useRef<HTMLSpanElement>(null)
  const [tip, setTip] = useState<{ bottom: number; x: number } | null>(null)
  const show = () => {
    const el = tile.current, grid = el?.parentElement
    if (!el || !grid) return
    const a = el.getBoundingClientRect(), g = grid.getBoundingClientRect()
    setTip({ bottom: g.bottom - a.top + 10, x: a.left + a.width / 2 - g.left })
  }
  const hide = () => setTip(null)
  // A tap has no way to leave, so the words go by themselves.
  useEffect(() => {
    if (!tip) return
    const t = setTimeout(hide, 3500)
    return () => clearTimeout(t)
  }, [tip])
  return <>
    <span
      ref={tile} className="avatar-choice avatar-secret" role="img" tabIndex={0} aria-label={`A secret picture. ${LOCKED}`}
      onPointerEnter={e => { if (e.pointerType === 'mouse') show() }} onPointerLeave={e => { if (e.pointerType === 'mouse') hide() }}
      onClick={show} onFocus={show} onBlur={hide}
    >?</span>
    {tip && <>
      <span className="secret-tip" style={{ bottom: tip.bottom }} aria-hidden="true"><span>{LOCKED}</span></span>
      <span className="secret-tip-arrow" style={{ bottom: tip.bottom - 5, left: tip.x }} aria-hidden="true" />
    </>}
  </>
}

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
        {!won && <Secret />}
      </div>
      {making && <AvatarMaker value={value} onClose={() => setMaking(false)} onDone={a => { setOwn(a); onChange(a); setMaking(false) }} />}
    </fieldset>
  )
}
