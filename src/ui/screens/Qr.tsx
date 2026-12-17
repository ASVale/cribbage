import { useEffect, useState } from 'react'

export function Qr({ text, label }: { text: string; label: string }) {
  const [src, setSrc] = useState('')
  useEffect(() => {
    let live = true
    // Only needed on two screens, so it is not part of the first load.
    import('qrcode').then(({ default: QRCode }) => QRCode.toDataURL(text, { margin: 0, width: 328, errorCorrectionLevel: 'M', color: { dark: '#1d1b19', light: '#ffffff' } }))
      .then(url => { if (live) setSrc(url) }).catch(() => {})
    return () => { live = false }
  }, [text])
  return <div className="qr">{src && <img src={src} alt={label} />}</div>
}
