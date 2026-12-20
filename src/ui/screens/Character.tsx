import { useEffect, useRef, useState } from 'react'
import { BOSS_ID, FAMILY_IDS, OPPONENTS, SKUNKS_ID } from '../../ai/family'
import { useAppData } from '../../store/store'
import { Avatar, Icon } from '../kit'
import { AvatarMaker } from './AvatarMaker'
import { isOwnPicture, type Who } from './who'
import { nameError } from './deps'

export const NAME_MIN = 2
export const NAME_MAX = 16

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
      ref={tile} className="who-pick" role="img" tabIndex={0} aria-label={`A secret picture. ${LOCKED}`}
      onPointerEnter={e => { if (e.pointerType === 'mouse') show() }} onPointerLeave={e => { if (e.pointerType === 'mouse') hide() }}
      onClick={show} onFocus={show} onBlur={hide}
    ><span className="who-blank avatar-secret">?</span>Locked</span>
    {tip && <>
      <span className="secret-tip" style={{ bottom: tip.bottom }} aria-hidden="true"><span>{LOCKED}</span></span>
      <span className="secret-tip-arrow" style={{ bottom: tip.bottom - 5, left: tip.x }} aria-hidden="true" />
    </>}
  </>
}

/**
 * Who somebody is: one of the family, who comes with a name, or a picture of their own made from a photo, with a name of
 * their own. Whoever has been beaten at the end of a game on this phone can be picked too.
 */
export function CharacterPicker({ value, onChange, legend = 'Pick who you are' }: { value: Who; onChange: (w: Who) => void; legend?: string }) {
  const { family, skunks } = useAppData()
  const [making, setMaking] = useState(false)
  // Trying somebody out does not lose the picture you made, or the name that goes with it.
  const [own, setOwn] = useState<Who | null>(isOwnPicture(value.avatar) ? value : null)
  const mine = isOwnPicture(value.avatar) ? value : own
  const ids = [...FAMILY_IDS, ...(family.boss !== null ? [BOSS_ID] as const : []), ...(skunks.beaten !== null ? [SKUNKS_ID] as const : [])]
  return (
    <fieldset className="seg-field">
      <legend className="field-label">{legend}</legend>
      <div className="who-grid">
        {ids.map(id => {
          const { name } = OPPONENTS[id], avatar = `preset:${id}`
          return (
            <button key={id} type="button" className="who-pick" aria-pressed={value.avatar === avatar} onClick={() => { if (mine) setOwn(mine); onChange({ name, avatar }) }}>
              <Avatar profile={{ name, avatar }} size={60} />{name}
            </button>
          )
        })}
        {family.boss === null && <Secret />}
        {mine && (
          <button type="button" className="who-pick" aria-label="Your own" aria-pressed={value.avatar === mine.avatar} onClick={() => onChange(mine)}>
            <Avatar profile={mine} size={60} />{mine.name || 'You'}
          </button>
        )}
      </div>
      <button type="button" className="btn wide maker-open" onClick={() => setMaking(true)}>
        <Icon name="camera" size={20} />{mine ? 'Change your own picture' : 'Or make your own from a photo'}
      </button>
      {making && (
        <AvatarMaker value={mine?.avatar ?? value.avatar} onClose={() => setMaking(false)}
          onDone={avatar => { const w = { name: mine ? mine.name : value.avatar ? '' : value.name, avatar }; setOwn(w); onChange(w); setMaking(false) }} />
      )}
    </fieldset>
  )
}

/** The name that goes with a picture of your own. The family come with theirs. */
export function OwnName({ value, onChange, tried }: { value: Who; onChange: (w: Who) => void; tried: boolean }) {
  if (!isOwnPicture(value.avatar)) return null
  const error = tried ? nameError(value.name) : null
  return (
    <div>
      <label className="field-label" htmlFor="name">Your name</label>
      <input
        id="name" className="field" value={value.name} maxLength={NAME_MAX} autoComplete="nickname" enterKeyHint="done"
        placeholder="How friends will see you" onChange={e => onChange({ ...value, name: e.target.value })}
        aria-invalid={!!error} aria-describedby="name-help"
      />
      <p id="name-help" className={error ? 'field-error' : 'dim small'} style={{ marginTop: 6 }}>{error ?? `${NAME_MIN} to ${NAME_MAX} characters. You can change it later.`}</p>
    </div>
  )
}
