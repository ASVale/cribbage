import { RANKS, SUITS, rankOf, suitOf } from '../../engine/score'
import type { Card } from '../../engine/types'
import type { BestHand } from './handOfGame'
import { cribNamed } from '../cribName'
import { tallyRows } from './speech'

interface HandPicture { best: BestHand; name: string; fourColour: boolean }

const SIZE = 1080
const FONT = "'Nunito Variable', system-ui, sans-serif"
const CREAM = '#fffdf8'
const MAX_LINES = 8

const owner = (o: HandPicture) => cribNamed(`${o.name}'s ${o.best.item}`)

function inkFor(card: Card, fourColour: boolean) {
  const suit = suitOf(card)
  if (suit === 1) return '#c8322b'
  if (suit === 3) return fourColour ? '#2d5a8f' : '#c8322b'
  if (suit === 2 && fourColour) return '#2e7d32'
  return '#1d1b19'
}

function roundRect(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  g.beginPath()
  g.moveTo(x + r, y)
  g.arcTo(x + w, y, x + w, y + h, r)
  g.arcTo(x + w, y + h, x, y + h, r)
  g.arcTo(x, y + h, x, y, r)
  g.arcTo(x, y, x + w, y, r)
  g.closePath()
}

function drawCard(g: CanvasRenderingContext2D, card: Card, x: number, y: number, w: number, fourColour: boolean) {
  const h = w * 1.4
  g.save()
  g.shadowColor = 'rgba(0, 0, 0, 0.35)'
  g.shadowBlur = 18
  g.shadowOffsetY = 6
  roundRect(g, x, y, w, h, w * 0.08)
  g.fillStyle = CREAM
  g.fill()
  g.restore()
  const ink = inkFor(card, fourColour)
  g.fillStyle = ink
  g.textAlign = 'left'
  g.textBaseline = 'top'
  g.font = `900 ${Math.round(w * 0.36)}px ${FONT}`
  g.fillText(RANKS[rankOf(card)], x + w * 0.1, y + w * 0.08)
  g.font = `${Math.round(w * 0.3)}px ${FONT}`
  g.fillText(SUITS[suitOf(card)], x + w * 0.1, y + w * 0.48)
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  g.font = `${Math.round(w * 0.62)}px ${FONT}`
  g.fillText(SUITS[suitOf(card)], x + w * 0.58, y + h * 0.66)
}

/** Paint the hand as a 1080 x 1080 picture. */
export function drawHand(canvas: HTMLCanvasElement, o: HandPicture): void {
  canvas.width = SIZE
  canvas.height = SIZE
  const g = canvas.getContext('2d')
  if (!g) return
  const { best } = o

  const felt = g.createLinearGradient(0, 0, SIZE, SIZE)
  felt.addColorStop(0, '#234834')
  felt.addColorStop(1, '#2f5d43')
  g.fillStyle = felt
  g.fillRect(0, 0, SIZE, SIZE)

  g.fillStyle = CREAM
  g.textAlign = 'center'
  g.textBaseline = 'alphabetic'
  g.font = `900 220px ${FONT}`
  g.fillText(String(best.points), SIZE / 2, 250)
  g.font = `800 52px ${FONT}`
  g.fillText(owner(o), SIZE / 2, 330)

  // Four cards, a gap, then the starter.
  const w = 150, gap = 22, apart = 60
  const rowW = w * 5 + gap * 3 + apart
  const x0 = (SIZE - rowW) / 2, y0 = 390
  best.cards.forEach((c, i) => drawCard(g, c, x0 + i * (w + gap), y0, w, o.fourColour))
  const sx = x0 + 4 * (w + gap) - gap + apart
  drawCard(g, best.starter, sx, y0, w, o.fourColour)
  g.fillStyle = CREAM
  g.globalAlpha = 0.75
  g.textAlign = 'center'
  g.textBaseline = 'top'
  g.font = `700 28px ${FONT}`
  g.fillText('Starter', sx + w / 2, y0 + w * 1.4 + 14)
  g.globalAlpha = 1

  // The count, one line per combination.
  // Lines that read the same are written once with how many there were, so a long count still fits: "Fifteen x 8".
  const grouped: { label: string; n: number; total: number }[] = []
  for (const r of tallyRows(best.combos)) {
    const last = grouped[grouped.length - 1]
    if (last && last.label === r.label) { last.n++; last.total = r.total }
    else grouped.push({ label: r.label, n: 1, total: r.total })
  }
  const lines = grouped.slice(0, MAX_LINES).map(r => ({ label: r.label[0].toUpperCase() + r.label.slice(1) + (r.n > 1 ? ` \u00d7 ${r.n}` : ''), total: String(r.total) }))
  if (grouped.length > MAX_LINES) lines.push({ label: 'and more', total: '' })
  const lineH = 40, top = 680
  g.textBaseline = 'alphabetic'
  g.font = `700 32px ${FONT}`
  lines.forEach((l, i) => {
    const y = top + i * lineH
    g.textAlign = 'left'
    g.fillText(l.label, 300, y)
    g.textAlign = 'right'
    g.fillText(l.total, SIZE - 300, y)
  })

  g.globalAlpha = 0.6
  g.textAlign = 'center'
  g.font = `800 30px ${FONT}`
  g.fillText('Cribbage', SIZE / 2, SIZE - 36)
  g.globalAlpha = 1
}

/** Share the picture where the phone can, otherwise download it. */
export async function shareHand(o: HandPicture): Promise<'shared' | 'saved' | 'cancelled' | 'failed'> {
  try {
    if (document.fonts?.ready) await document.fonts.ready
    const canvas = document.createElement('canvas')
    drawHand(canvas, o)
    const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, 'image/png'))
    if (!blob) return 'failed'
    const file = new File([blob], 'cribbage-hand.png', { type: 'image/png' })
    const text = `${owner(o)}: ${o.best.points} ${o.best.points === 1 ? 'point' : 'points'}`
    if (navigator.canShare?.({ files: [file] })) {
      try {
        await navigator.share({ files: [file], title: 'Cribbage', text })
        return 'shared'
      } catch (e) {
        return (e as Error).name === 'AbortError' ? 'cancelled' : 'failed'
      }
    }
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = 'cribbage-hand.png'
    document.body.append(a)
    a.click()
    a.remove()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
    return 'saved'
  } catch {
    return 'failed'
  }
}
