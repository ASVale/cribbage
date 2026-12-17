import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Avatar, Icon, Sheet } from '../kit'
import {
  BACKGROUNDS, BEARDS, CLOTHES, DEFAULT_LOOK, EXTRAS, FRAMES, GLASSES, HAIR_STYLES, HAIRS, lookAvatar, lookOf, MOUTHS, SKINS, TOPS, type Look,
} from '../kit/look'
import { squarePhoto } from './squarePhoto'

type Part = { key: keyof Look; label: string; options: readonly string[]; colours?: string[] }
const colour = (key: keyof Look, label: string, from: { label: string }[], hex: string[]): Part =>
  ({ key, label, options: from.map(x => x.label), colours: hex })

const TABS: { label: string; parts: (l: Look) => Part[] }[] = [
  { label: 'Hair', parts: () => [{ key: 'hair', label: 'Hair', options: HAIR_STYLES }, colour('hairColour', 'Hair colour', HAIRS, HAIRS.map(h => h.base))] },
  { label: 'Skin', parts: () => [colour('skin', 'Skin', SKINS, SKINS.map(s => s.skin))] },
  { label: 'Beard', parts: () => [{ key: 'beard', label: 'Beard', options: BEARDS }] },
  { label: 'Glasses', parts: l => [{ key: 'glasses', label: 'Glasses', options: GLASSES }, ...(l.glasses ? [colour('frame', 'Frame colour', FRAMES, FRAMES.map(f => f.colour))] : [])] },
  { label: 'Mouth', parts: () => [{ key: 'mouth', label: 'Mouth', options: MOUTHS }, { key: 'extra', label: 'Extras', options: EXTRAS }] },
  { label: 'Clothes', parts: () => [{ key: 'top', label: 'Top', options: TOPS }, colour('topColour', 'Colour', CLOTHES, CLOTHES.map(c => c.base))] },
  { label: 'Background', parts: () => [colour('bg', 'Background', BACKGROUNDS, BACKGROUNDS.map(b => b.colour))] },
]

type Reader = typeof import('../photo/readFace')
type State = { step: 'idle' | 'loading' | 'reading' } | { step: 'error'; text: string }

/** Makes a drawn avatar from a photo, or by hand. The photo is read on this device and is never sent or kept. */
export function AvatarMaker({ value, onDone, onClose }: { value: string; onDone: (avatar: string) => void; onClose: () => void }) {
  const [look, setLook] = useState<Look>(() => lookOf(value) ?? DEFAULT_LOOK)
  const [tab, setTab] = useState(0)
  const [state, setState] = useState<State>({ step: 'idle' })
  const [photo, setPhoto] = useState<File | null>(null)
  const [faces, setFaces] = useState<{ thumb: string; look: Look }[]>([])
  const [which, setWhich] = useState(0)
  const input = useRef<HTMLInputElement>(null)
  const turn = useRef(0)
  const live = useRef(true)
  useEffect(() => { live.current = true; return () => { live.current = false } }, [])

  // This sheet can sit on top of another one: Escape closes only this one.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopImmediatePropagation(); onClose() } }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [onClose])

  const read = async (file: File | undefined) => {
    if (!file) return
    const mine = ++turn.current, current = () => live.current && mine === turn.current
    setPhoto(file); setFaces([]); setState({ step: 'loading' })
    let reader: Reader
    try {
      reader = await import('../photo/readFace')
      await reader.prepare()
    } catch {
      if (current()) setState({ step: 'error', text: 'The photo reader could not start. Check your connection and try again, or choose the parts below.' })
      return
    }
    if (!current()) return
    setState({ step: 'reading' })
    await new Promise(r => setTimeout(r, 60))   // let the message show: reading keeps the phone busy for a moment
    try {
      const found = await reader.facesIn(file)
      if (!current()) return
      if (!found.length) { setState({ step: 'error', text: 'No face found. Try a photo where you face the camera, or choose the parts below.' }); return }
      const all = found.map(f => ({ thumb: reader.thumb(f), look: reader.lookOfFace(f) }))
      setFaces(all); setWhich(0); setLook(all[0].look); setState({ step: 'idle' })
    } catch {
      if (current()) setState({ step: 'error', text: 'That picture could not be opened. Try another one.' })
    }
  }

  const usePhoto = async () => {
    try { onDone(await squarePhoto(photo!)) } catch { setState({ step: 'error', text: 'That picture could not be opened. Try another one.' }) }
  }
  const busy = state.step === 'loading' || state.step === 'reading'

  return createPortal(
    <Sheet open onClose={onClose} title="Make your avatar">
      <div className="stack maker">
        <div className="maker-top">
          {faces[which] && <img className="maker-photo" src={faces[which].thumb} alt="Your photo" />}
          <div className={busy ? 'maker-busy' : undefined}><Avatar profile={{ name: '', avatar: lookAvatar(look) }} size={132} label="Your avatar" /></div>
        </div>
        {faces.length > 1 && (
          <div className="maker-who" role="group" aria-label="Which one is you?">
            <span className="dim small">Which one is you?</span>
            {faces.map((f, i) => (
              <button key={i} type="button" aria-label={`Face ${i + 1}`} aria-pressed={i === which} onClick={() => { setWhich(i); setLook(f.look) }}>
                <img src={f.thumb} alt="" />
              </button>
            ))}
          </div>
        )}
        <button type="button" className="btn wide" disabled={busy} onClick={() => input.current?.click()}>
          <Icon name="camera" size={20} />{state.step === 'loading' ? 'Getting ready...' : state.step === 'reading' ? 'Looking at your photo...' : photo ? 'Choose another photo' : 'Choose a photo'}
        </button>
        <input ref={input} type="file" accept="image/*" hidden aria-label="Photo" onChange={e => { void read(e.target.files?.[0]); e.target.value = '' }} />
        {state.step === 'error'
          ? <p className="field-error" role="alert">{state.text}</p>
          : <p className="dim small center-text" role="status">{state.step === 'loading'
            ? 'The first time, this downloads up to 16 MB.'
            : faces.length ? 'Not quite right? Change anything below.' : 'Your photo stays on this device.'}</p>}

        <div className="maker-tabs" role="tablist" aria-label="Parts">
          {TABS.map((t, i) => <button key={t.label} type="button" role="tab" aria-selected={i === tab} onClick={() => setTab(i)}>{t.label}</button>)}
        </div>
        <div className="maker-parts" role="tabpanel" aria-label={TABS[tab].label}>
          {TABS[tab].parts(look).map(p => (
            <div key={p.key} role="group" aria-label={p.label} className={p.colours ? 'maker-colours' : 'maker-shapes'}>
              {p.options.map((name, i) => (
                <button key={name} type="button" aria-label={`${p.label}: ${name}`} title={name} aria-pressed={look[p.key] === i} onClick={() => setLook({ ...look, [p.key]: i })}>
                  {p.colours
                    ? <span className="maker-swatch" style={{ background: p.colours[i] }} />
                    : <Avatar profile={{ name: '', avatar: lookAvatar({ ...look, [p.key]: i }) }} size={60} />}
                </button>
              ))}
            </div>
          ))}
        </div>

        {photo && !busy && <button type="button" className="link-btn" onClick={usePhoto}>Use the photo itself</button>}
        <div className="maker-foot">
          <button type="button" className="btn primary wide" disabled={busy} onClick={() => onDone(lookAvatar(look))}>Use this avatar</button>
        </div>
      </div>
    </Sheet>,
    document.body,
  )
}
