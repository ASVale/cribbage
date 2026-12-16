import { useRef, useState } from 'react'
import { Avatar, Icon, PICKABLE_AVATARS } from '../kit'

/** Centre square of the picture, shrunk to 128 px JPEG. */
async function squarePhoto(file: File): Promise<string> {
  const url = URL.createObjectURL(file)
  try {
    const img = new Image()
    img.src = url
    await img.decode()
    const side = Math.min(img.naturalWidth, img.naturalHeight)
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = 128
    const ctx = canvas.getContext('2d')
    if (!ctx) throw new Error('No canvas')
    ctx.imageSmoothingQuality = 'high'
    ctx.drawImage(img, (img.naturalWidth - side) / 2, (img.naturalHeight - side) / 2, side, side, 0, 0, 128, 128)
    return canvas.toDataURL('image/jpeg', 0.82)
  } finally {
    URL.revokeObjectURL(url)
  }
}

export function AvatarPicker({ name, value, onChange }: { name: string; value: string; onChange: (avatar: string) => void }) {
  const file = useRef<HTMLInputElement>(null)
  const [error, setError] = useState('')
  const photo = value.startsWith('data:') ? value : null

  const pick = async (f: File | undefined) => {
    if (!f) return
    setError('')
    try { onChange(await squarePhoto(f)) } catch { setError('That picture could not be opened. Try another one.') }
  }

  return (
    <fieldset className="seg-field">
      <legend className="field-label">Avatar</legend>
      <div className="avatar-grid">
        {PICKABLE_AVATARS.map(p => (
          <button
            key={p.id} type="button" className="avatar-choice" aria-label={p.label}
            aria-pressed={value === `preset:${p.id}`} onClick={() => onChange(`preset:${p.id}`)}
          >
            <Avatar profile={{ name, avatar: `preset:${p.id}` }} size={56} />
          </button>
        ))}
        <button type="button" className="avatar-choice" aria-label={photo ? 'Change photo' : 'Use a photo'}
          aria-pressed={!!photo} onClick={() => file.current?.click()}>
          {photo
            ? <Avatar profile={{ name, avatar: photo }} size={56} />
            : <span className="avatar-photo" style={{ width: '100%', height: '100%' }}><Icon name="camera" /></span>}
        </button>
      </div>
      <input ref={file} type="file" accept="image/*" hidden onChange={e => { pick(e.target.files?.[0]); e.target.value = '' }} />
      {error && <p className="field-error" role="alert">{error}</p>}
    </fieldset>
  )
}
