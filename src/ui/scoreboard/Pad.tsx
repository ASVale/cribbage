import { useEffect, useRef, useState } from 'react'
import { play } from '../feedback'
import { Sheet } from '../kit'
import { Segmented } from '../screens/parts'

type Mode = 'add' | 'set'
interface KeysProps { score: number; target: number; onAdd: (n: number) => void; onSet: (n: number) => void }

/** Number pad for one player: points to add, or the whole total to put a mistake right. */
export function Pad({ open, name, onClose, ...keys }: KeysProps & { open: boolean; name: string; onClose: () => void }) {
  return <Sheet open={open} onClose={onClose} title={name}>{open && <Keys {...keys} />}</Sheet>
}

function Keys({ score, target, onAdd, onSet }: KeysProps) {
  const [mode, setMode] = useState<Mode>('add')
  const [text, setText] = useState('')
  const n = Number(text)
  const next = Math.min(target, mode === 'add' ? score + n : n)
  const ready = text !== '' && (mode === 'set' ? n <= target && n !== score : n > 0)

  const digit = (d: string) => { play('tap'); setText(t => (t === '0' ? d : (t + d).slice(0, 3))) }
  const back = () => { play('tap'); setText(t => t.slice(0, -1)) }
  const done = () => { if (ready) (mode === 'add' ? onAdd : onSet)(n) }

  // A real keyboard works too.
  const act = useRef({ digit, back, done })
  useEffect(() => { act.current = { digit, back, done } })
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (/^\d$/.test(e.key)) act.current.digit(e.key)
      else if (e.key === 'Backspace') act.current.back()
      // Enter on a button presses that button, as usual.
      else if (e.key === 'Enter' && !(e.target instanceof HTMLButtonElement)) act.current.done()
    }
    document.addEventListener('keydown', key)
    return () => document.removeEventListener('keydown', key)
  }, [])

  const note = mode === 'set' && n > target ? `The board ends at ${target}.`
    : text === '' ? (mode === 'add' ? `On ${score} now` : `On ${score} now. Type the right total.`)
      : mode === 'add' && n === 19 ? 'Nineteen? No hand in cribbage scores that.'
        : `${score} → ${next}${next >= target ? ', and out!' : ''}`
  return (
    <div className="stack">
      <Segmented label="What to type" value={mode} onChange={m => { setMode(m); setText('') }}
        options={[{ value: 'add', label: 'Points scored' }, { value: 'set', label: 'Total' }]} />
      <div className="sb-typed" aria-live="polite">
        <b className="num">{mode === 'add' ? '+' : ''}{text || '0'}</b>
        <span className="dim">{note}</span>
      </div>
      <div className="sb-keys">
        {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map(d => <button key={d} type="button" className="btn" onClick={() => digit(d)}>{d}</button>)}
        <button type="button" className="btn" onClick={back} aria-label="Delete the last digit">⌫</button>
        <button type="button" className="btn" onClick={() => digit('0')}>0</button>
        <button type="button" className="btn primary" disabled={!ready} onClick={done}>{mode === 'add' ? 'Peg' : 'Set'}</button>
      </div>
    </div>
  )
}
