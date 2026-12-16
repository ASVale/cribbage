import { useEffect, useState } from 'react'

let show: (text: string) => void = () => {}
export const toast = (text: string) => show(text)

export function Toaster() {
  const [text, setText] = useState<{ t: string; n: number } | null>(null)
  useEffect(() => {
    show = t => setText(prev => ({ t, n: (prev?.n ?? 0) + 1 }))
    return () => { show = () => {} }
  }, [])
  useEffect(() => {
    if (!text) return
    const id = setTimeout(() => setText(null), 2600)
    return () => clearTimeout(id)
  }, [text])
  return <div aria-live="polite" role="status">{text && <div key={text.n} className="toast">{text.t}</div>}</div>
}

/** Share sheet where the phone has one, otherwise copy to the clipboard. */
export async function shareOrCopy(o: { title?: string; text: string; url?: string }) {
  if (navigator.share) {
    try { await navigator.share(o); return 'shared' } catch (e) { if ((e as Error).name === 'AbortError') return 'cancelled' }
  }
  return copy(o.url ? `${o.text} ${o.url}` : o.text)
}
export async function copy(text: string) {
  try {
    await navigator.clipboard.writeText(text)
  } catch {
    const area = document.createElement('textarea')
    area.value = text
    document.body.append(area)
    area.select()
    document.execCommand('copy')
    area.remove()
  }
  toast('Copied')
  return 'copied'
}
