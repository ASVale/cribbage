import { useMemo, useState, type KeyboardEvent, type PointerEvent } from 'react'
import { dayMonth as shortDay } from './dates'
import { useWidth } from './MiniCard'

/* Chart colours: one series in the brand green (validated against the surface), recessive grid, text in text tokens. */
const SERIES = '#5fa843'
const GRID = '#45403a'
const SURFACE = '#2b2825'
const TEXT_DIM = '#b9b1a6'

interface Tip { x: number; y: number; value: string; label: string }
function Tooltip({ tip }: { tip: Tip | null }) {
  if (!tip) return null
  return <div className="chart-tip" style={{ left: tip.x, top: tip.y - 10 }}><strong>{tip.value}</strong>{tip.label}</div>
}

/** Running win rate after each game. One series, so no legend: the title says what it is. */
export function WinRateChart({ trend }: { trend: { at: number; winRate: number; won: boolean }[] }) {
  const [ref, width] = useWidth<HTMLDivElement>()
  const [hover, setHover] = useState<number | null>(null)
  const [table, setTable] = useState(false)
  const H = 180, padL = 36, padR = 40, padT = 12, padB = 26
  const n = trend.length
  const plotW = Math.max(10, width - padL - padR)
  const x = (i: number) => padL + (n <= 1 ? plotW : (i / (n - 1)) * plotW)
  const y = (v: number) => padT + (1 - v) * (H - padT - padB)
  // Not worked out again while a finger moves along the chart.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const line = useMemo(() => trend.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(p.winRate).toFixed(1)}`).join(''), [trend, width])
  const area = n ? `${line}L${x(n - 1).toFixed(1)},${y(0)}L${x(0).toFixed(1)},${y(0)}Z` : ''
  const last = trend[n - 1]

  const pick = (e: PointerEvent<SVGSVGElement>) => {
    const box = e.currentTarget.getBoundingClientRect()
    const px = e.clientX - box.left
    setHover(Math.max(0, Math.min(n - 1, Math.round(((px - padL) / plotW) * (n - 1)))))
  }
  const key = (e: KeyboardEvent) => {
    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
      e.preventDefault()
      setHover(h => Math.max(0, Math.min(n - 1, (h ?? n - 1) + (e.key === 'ArrowRight' ? 1 : -1))))
    }
    if (e.key === 'Escape') setHover(null)
  }
  const h = hover !== null ? trend[hover] : null
  const tip: Tip | null = h && hover !== null
    ? { x: Math.min(Math.max(x(hover), 70), width - 70), y: y(h.winRate), value: `${Math.round(h.winRate * 100)}%`, label: `After game ${hover + 1}, ${h.won ? 'won' : 'lost'} · ${shortDay(h.at)}` }
    : null

  return (
    <div className="chart" ref={ref} style={{ position: 'relative' }}>
      {width > 0 && (
        <svg
          viewBox={`0 0 ${width} ${H}`} height={H} tabIndex={0} role="img"
          aria-label={`Win rate over ${n} games, now ${Math.round(last.winRate * 100)} percent. Use the arrow keys to read each game.`}
          onPointerMove={pick} onPointerDown={pick} onPointerLeave={() => setHover(null)} onKeyDown={key} onBlur={() => setHover(null)}
          style={{ touchAction: 'pan-y', outline: 'none' }}
        >
          {[0, 0.5, 1].map(v => (
            <g key={v}>
              {v !== 0.5 && <line x1={padL} x2={padL + plotW} y1={y(v)} y2={y(v)} stroke={GRID} strokeWidth="1" />}
              <text x={padL - 8} y={y(v) + 4} textAnchor="end" fontSize="11" fill={TEXT_DIM} className="num">{v * 100}%</text>
            </g>
          ))}
          <path d={area} fill={SERIES} opacity=".1" />
          <line x1={padL} x2={padL + plotW} y1={y(0.5)} y2={y(0.5)} stroke={TEXT_DIM} strokeWidth="1.5" strokeDasharray="6 4" />
          <path d={line} fill="none" stroke={SERIES} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
          <circle cx={x(n - 1)} cy={y(last.winRate)} r="4" fill={SERIES} stroke={SURFACE} strokeWidth="2" />
          <text x={x(n - 1) + 8} y={y(last.winRate) + 4} fontSize="12" fontWeight="800" fill="#f4f1ec">{Math.round(last.winRate * 100)}%</text>
          <text x={padL} y={H - 6} fontSize="11" fill={TEXT_DIM}>{shortDay(trend[0].at)}</text>
          <text x={padL + plotW} y={H - 6} fontSize="11" fill={TEXT_DIM} textAnchor="end">{shortDay(last.at)}</text>
          {hover !== null && h && (
            <g pointerEvents="none">
              <line x1={x(hover)} x2={x(hover)} y1={padT} y2={y(0)} stroke={TEXT_DIM} strokeWidth="1" />
              <circle cx={x(hover)} cy={y(h.winRate)} r="5" fill={SERIES} stroke={SURFACE} strokeWidth="2" />
            </g>
          )}
        </svg>
      )}
      <Tooltip tip={tip} />
      <p className="dim small">Dashed line: 50%, an even record.</p>
      <details className="table-view" onToggle={e => setTable(e.currentTarget.open)}>
        <summary>Show as a table</summary>
        {table && <table className="chart-table">
          <thead><tr><th>Game</th><th>Date</th><th>Result</th><th>Win rate</th></tr></thead>
          <tbody>{trend.map((p, i) => <tr key={i}><td>{i + 1}</td><td>{shortDay(p.at)}</td><td>{p.won ? 'Won' : 'Lost'}</td><td>{Math.round(p.winRate * 100)}%</td></tr>)}</tbody>
        </table>}
      </details>
    </div>
  )
}

/** How many hands were worth each score. Columns grow from one baseline, round at the top. */
export function HandChart({ histogram }: { histogram: number[] }) {
  const [ref, width] = useWidth<HTMLDivElement>()
  const [hover, setHover] = useState<number | null>(null)
  const H = 170, padL = 28, padR = 6, padT = 12, padB = 24
  const max = Math.max(1, ...histogram)
  const step = max <= 4 ? 1 : Math.ceil(max / 4 / 5) * 5 || 1
  const top = Math.ceil(max / step) * step
  const plotW = Math.max(10, width - padL - padR)
  const band = plotW / histogram.length
  const barW = Math.min(24, Math.max(3, band - 2))
  const y = (v: number) => padT + (1 - v / top) * (H - padT - padB)
  const base = y(0)
  const total = histogram.reduce((a, b) => a + b, 0)

  const col = (p: number) => {
    const v = histogram[p]
    const cx = padL + band * p + band / 2
    if (!v) return null
    const yt = y(v), r = Math.min(4, barW / 2, base - yt)
    const x0 = cx - barW / 2, x1 = cx + barW / 2
    return <path key={p} d={`M${x0},${base}V${yt + r}Q${x0},${yt} ${x0 + r},${yt}H${x1 - r}Q${x1},${yt} ${x1},${yt + r}V${base}Z`}
      fill={SERIES} opacity={hover === null || hover === p ? 1 : 0.55} />
  }
  const key = (e: KeyboardEvent) => {
    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
      e.preventDefault()
      setHover(h => Math.max(0, Math.min(histogram.length - 1, (h ?? -1) + (e.key === 'ArrowRight' ? 1 : -1))))
    }
    if (e.key === 'Escape') setHover(null)
  }
  const tip: Tip | null = hover !== null
    ? { x: Math.min(Math.max(padL + band * hover + band / 2, 70), width - 70), y: y(histogram[hover]), value: `${histogram[hover]} ${histogram[hover] === 1 ? 'hand' : 'hands'}`, label: `worth ${hover} ${hover === 1 ? 'point' : 'points'}` }
    : null
  const ticks = Array.from({ length: top / step + 1 }, (_, i) => i * step)

  return (
    <div className="chart" ref={ref} style={{ position: 'relative' }}>
      {width > 0 && (
        <svg viewBox={`0 0 ${width} ${H}`} height={H} tabIndex={0} role="img" onKeyDown={key} onBlur={() => setHover(null)}
          aria-label={`Hand scores across ${total} hands. Use the arrow keys to read each score.`} style={{ outline: 'none' }}
          onPointerLeave={() => setHover(null)}>
          {ticks.map(t => (
            <g key={t}>
              <line x1={padL} x2={padL + plotW} y1={y(t)} y2={y(t)} stroke={GRID} strokeWidth="1" />
              <text x={padL - 6} y={y(t) + 4} textAnchor="end" fontSize="11" fill={TEXT_DIM}>{t}</text>
            </g>
          ))}
          {histogram.map((_, p) => col(p))}
          {[0, 5, 10, 15, 20, 24, 29].map(p => (
            <text key={p} x={padL + band * p + band / 2} y={H - 6} textAnchor="middle" fontSize="11" fill={TEXT_DIM}>{p}</text>
          ))}
          {histogram.map((_, p) => (
            <rect key={p} x={padL + band * p} y={padT} width={band} height={base - padT} fill="transparent"
              onPointerEnter={() => setHover(p)} onPointerDown={() => setHover(p)} />
          ))}
        </svg>
      )}
      <Tooltip tip={tip} />
      <p className="dim small">Points available in each hand you held, counted or not.</p>
      <details className="table-view">
        <summary>Show as a table</summary>
        <table className="chart-table">
          <thead><tr><th>Points</th><th>Hands</th></tr></thead>
          <tbody>{histogram.map((v, p) => v ? <tr key={p}><td>{p}</td><td>{v}</td></tr> : null)}</tbody>
        </table>
      </details>
    </div>
  )
}
