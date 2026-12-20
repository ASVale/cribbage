/**
 * Drawings for the shop and for the home screen while somebody is stunk out of it. Fixed text, drawn for this app: never
 * put a name or anything a player typed into it.
 */
const FUR = '#221f28', RIM = '#514b5c', CREAM = '#fffdf8', PINK = '#e28aa0', INK = '#1d1b19', LIME = '#c4ee4a'
const n = (v: number) => Math.round(v * 10) / 10
const range = (k: number) => Array.from({ length: k }, (_, i) => i)
type P = number[]

// ---- A skunk the size of a button

export type Look = [eyes: keyof typeof EYES, mouth: keyof typeof MOUTH]
const whites = (r: number, p: number, a: P, b: P) => `<g fill="#fff"><circle cx="-6.6" cy="-1.6" r="${r}"/><circle cx="6.6" cy="-1.6" r="${r}"/></g><g fill="${INK}"><circle cx="${a[0]}" cy="${a[1]}" r="${p}"/><circle cx="${b[0]}" cy="${b[1]}" r="${p}"/></g>`
const stroke = (d: string, c: string, w: number) => `<path d="${d}" stroke="${c}" stroke-width="${w}" fill="none" stroke-linecap="round"/>`
const EYES = {
  smug: whites(3.1, 1.7, [-5.8, -1.2], [7.4, -1.2]) + `<path d="M-10.2 -5.6H-3.2V-2H-10.2ZM3.2 -5.6H10.2V-2H3.2Z" fill="${FUR}"/>` + stroke('M-9.7 -2H-3.6M3.6 -2H9.7', CREAM, .8),
  happy: stroke('M-9.4 -.4Q-6.6 -4.8 -3.8 -.4M3.8 -.4Q6.6 -4.8 9.4 -.4', CREAM, 1.8),
  dizzy: whites(3.3, 1.5, [-5.4, -.8], [5.4, -.8]),
  wide: whites(3.5, 1.5, [-6.4, -1.3], [6.8, -1.3]),
  sleepy: stroke('M-9.4 -1.4Q-6.6 1.2 -3.8 -1.4M3.8 -1.4Q6.6 1.2 9.4 -1.4', CREAM, 1.6),
}
const MOUTH = {
  smirk: stroke('M-2.2 9.4Q1.2 10.3 3.2 8.2', INK, 1.1),
  open: '<path d="M-3.4 8.2Q0 12.6 3.4 8.2Z" fill="#7c2a26"/>',
  smile: stroke('M-2.8 8.5Q0 10.9 2.8 8.5', INK, 1.1),
  tongue: stroke('M-2.8 8.5Q0 10.4 2.8 8.5', INK, 1.1) + '<path d="M-.2 9.4Q-.4 12.6 1.6 12.4Q3.2 12 2.4 9Z" fill="#e0746a"/>',
}
const head = ([eyes, mouth]: Look) => `<g stroke="${RIM}" stroke-width=".7" fill="${FUR}"><circle cx="-9.8" cy="-10" r="4.4"/><circle cx="9.8" cy="-10" r="4.4"/>`
  + '<path d="M-14 -2Q-14 -13 0 -13Q14 -13 14 -2Q14.4 2 16.6 4.6Q13 5.4 12 7Q9 10 5 11.2Q0 13.6 -5 11.2Q-9 10 -12 7Q-13 5.4 -16.6 4.6Q-14.4 2 -14 -2Z"/></g>'
  + `<circle cx="-9.8" cy="-9.6" r="2" fill="${PINK}"/><circle cx="9.8" cy="-9.6" r="2" fill="${PINK}"/>`
  + `<path d="M-4.6 -11.6L-5.8 -17.4L-2.2 -14.6L0 -19L2.2 -14.6L5.8 -17.4L4.6 -11.6Z" fill="${CREAM}"/>`
  + `<path d="M-5.6 -12.4Q0 -14 5.6 -12.4Q3.2 -4 1.9 3L-1.9 3Q-3.2 -4 -5.6 -12.4Z" fill="${CREAM}"/>`
  + `<ellipse cx="0" cy="7.4" rx="5.8" ry="4.4" fill="${CREAM}"/><ellipse cx="0" cy="5.3" rx="2.4" ry="1.7" fill="${INK}"/>` + MOUTH[mouth] + EYES[eyes]

/** Points along a smooth curve through the given ones. Every point may carry a radius. */
function smooth(p: P[], k: number, closed = false): P[] {
  const out: P[] = [], L = p.length, at = (i: number) => (closed ? p[(i + L) % L] : p[Math.max(0, Math.min(L - 1, i))])
  for (let i = 0; i < (closed ? L : L - 1); i++) for (let j = 0; j < k; j++) {
    const t = j / k, a = at(i - 1), b = at(i), c = at(i + 1), d = at(i + 2)
    out.push(b.map((_, m) => .5 * (2 * b[m] + (c[m] - a[m]) * t + (2 * a[m] - 5 * b[m] + 4 * c[m] - d[m]) * t * t + (3 * b[m] - a[m] - 3 * c[m] + d[m]) * t * t * t)))
  }
  if (!closed) out.push(p[L - 1])
  return out
}
/** Curved locks of fur along an edge. */
function locks(pts: P[], step: number, amp: number): string {
  let d = `M${n(pts[0][0])} ${n(pts[0][1])}`, from = pts[0], run = 0, k = 0
  for (let i = 1; i < pts.length; i++) {
    run += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1])
    if (run < step && i < pts.length - 1) continue
    const to = pts[i], dx = to[0] - from[0], dy = to[1] - from[1], l = Math.hypot(dx, dy) || 1, nx = dy / l, ny = -dx / l
    const a = amp * (k % 3 === 1 ? 1.35 : k % 2 ? 1 : .8)
    k++
    d += `Q${n(from[0] + dx * .45 + nx * a * 1.1)} ${n(from[1] + dy * .45 + ny * a * 1.1)} ${n(to[0] + dx * .28 + nx * a)} ${n(to[1] + dy * .28 + ny * a)}L${n(to[0])} ${n(to[1])}`
    from = to; run = 0
  }
  return d
}
/** A furry ribbon round a spine of [x, y, radius]. */
function plume(spine: P[], step: number, amp: number) {
  const s = smooth(spine, 10), a: P[] = [], b: P[] = []
  s.forEach((p, i) => {
    const q = s[Math.min(s.length - 1, i + 1)], o = s[Math.max(0, i - 1)], dx = q[0] - o[0], dy = q[1] - o[1], l = Math.hypot(dx, dy) || 1
    a.push([p[0] + dy / l * p[2], p[1] - dx / l * p[2]]); b.push([p[0] - dy / l * p[2], p[1] + dx / l * p[2]])
  })
  const e = s[s.length - 1], o = s[s.length - 4], l = Math.hypot(e[0] - o[0], e[1] - o[1])
  const T = `L${n(e[0] + (e[0] - o[0]) / l * e[2] * 1.5)} ${n(e[1] + (e[1] - o[1]) / l * e[2] * 1.5)}`
  const poly = (q: P[]) => q.map(p => `L${n(p[0])} ${n(p[1])}`).join('')
  const mirrored = locks(b.map(p => [-p[0], p[1]]), step, amp).replace(/(-?[\d.]+) (-?[\d.]+)/g, (_, x: string, y: string) => `${n(-Number(x))} ${y}`)
  return { d: locks(a, step, amp) + T + poly([...b].reverse()) + 'Z', back: mirrored + T + poly([...a].reverse()) + 'Z' }
}
const ribbon = (spine: P[], step: number, amp: number, c: string, extra = '') => {
  const p = plume(spine, step, amp)
  return `<path d="${p.d}" fill="${c}" ${extra}/><path d="${p.back}" fill="${c}" ${extra}/><path d="${plume(spine, 999, 0).d}" fill="${c}"/>`
}
const BODY = smooth([[30, 84], [46, 52], [92, 35], [150, 30], [205, 32], [246, 50], [259, 84], [246, 112], [200, 121], [130, 122], [62, 119], [36, 108]], 12, true)
BODY.push(BODY[0])
const OUT = `stroke="${RIM}" stroke-width="1.6" stroke-linejoin="round"`
const leg = (x: number, c = FUR) => `<path d="M${x - 9} 108V123Q${x - 10} 130 ${x - 3} 130H${x + 7}Q${x + 12} 130 ${x + 9} 123V108Z" fill="${c}" stroke="${RIM}" stroke-width="1"/>` + stroke(`M${x - 5} 130v-3.4M${x} 130v-3.4M${x + 5} 130v-3.4`, CREAM, 1.5)
/** A wavy stink line that rises. Four starting points, so a row of them does not move as one. */
export const stink = (x: number, y: number, s: number, k: number) => `<g class="rise-${k % 4}" transform="translate(${n(x)} ${n(y)}) scale(${s})">${['#4c6a12', LIME].map((c, i) => `<path class="rise" d="M0 0c-7 -6 -7 -10 0 -15s7 -10 0 -15s-6 -9 0 -14" stroke="${c}" stroke-width="${i ? 4 : 7}" fill="none" stroke-linecap="round"/>`).join('')}</g>`

const BEHIND = leg(90, '#191720') + leg(226, '#191720') + leg(64) + leg(200) + '<g class="sk-tail">'
  + ribbon([[238, 96, 12], [262, 88, 17], [279, 68, 21], [283, 44, 23], [274, 20, 22], [256, 2, 19], [234, -8, 14], [214, -6, 7]], 13, 6, FUR, OUT)
  + ribbon([[240, 66, 7], [258, 70, 9], [273, 58, 10], [277, 40, 11], [269, 20, 11], [253, 5, 9.5], [234, -4, 6.5], [218, -5, 3]], 10, 3.4, CREAM) + '</g>'
  + `<path d="${locks(BODY, 11, 4.5)}Z" fill="${FUR}" ${OUT}/><path d="M${BODY.map(p => `${n(p[0])} ${n(p[1])}`).join('L')}Z" fill="${FUR}"/>`
  + ribbon([[58, 49, 5], [92, 41, 7], [140, 36.5, 8.5], [190, 38, 8.5], [226, 47, 8.5], [248, 64, 8]], 11, 3.2, CREAM)
/** A whole skunk, 304 by 134, with room on its side for a button's words. */
export const skunkButton = (look: Look, i: number) => BEHIND + `<g transform="translate(43 71) scale(1.95)">${head(look)}</g>`
  + stink(120, 28, 1, i) + stink(176, 22, 1.1, i + 1) + stink(262, -18, .95, i + 2) + stink(300, 10, 1, i + 3)
/** A skunk's face for a tab, 48 by 54 from -24 -38. */
export const skunkTab = (look: Look, i: number) => stink(-9, -15, .42, i) + stink(10, -15, .42, i + 2) + `<g transform="scale(1.08)">${head(look)}</g>`

/** A flat cloud, 88 by 48. */
export const cloud = (c1 = '#8fbf35', c2 = '#b6de55') => `<g fill="${c1}"><circle cx="18" cy="30" r="14"/><circle cx="38" cy="20" r="18"/><circle cx="60" cy="24" r="15"/><circle cx="74" cy="34" r="11"/><rect x="10" y="28" width="72" height="17" rx="8.5"/></g><g fill="${c2}"><circle cx="33" cy="17" r="10"/><circle cx="57" cy="21" r="7"/><circle cx="16" cy="28" r="6"/></g>`
export const CLOUD = cloud()
export const BURST = cloud('#9ccc3a', '#d3f06e')
/** A fly, 16 by 13 from -8 -6. */
export const FLY = '<ellipse cx="-3.4" cy="-2.6" rx="3.6" ry="2" fill="#e9f0f3" opacity=".9" transform="rotate(24)"/><ellipse cx="3.4" cy="-2.6" rx="3.6" ry="2" fill="#e9f0f3" opacity=".9" transform="rotate(-24)"/><ellipse cy=".6" rx="2.6" ry="3" fill="#0d0c0b"/>'

/** The edge of an awning: `k` stripes, red then cream, `w` wide and `h` deep before the curve. */
export const awning = (w: number, k: number, h: number, x = 0) => {
  const u = w / k
  return range(k).map(i => `<path d="M${n(x + i * u)} 0H${n(x + (i + 1) * u)}V${h}a${n(u / 2)} ${n(u / 2)} 0 0 1 -${n(u)} 0Z" fill="${i % 2 ? CREAM : '#b3211c'}"/>`).join('') + `<rect x="${x}" width="${w}" height="5" fill="#7d1f1b"/>`
}

// ---- The shop. Each cheese stands on y = 0, drawn from its own middle.

const wheel = (r: number, h: number, side: string, top: string, extra = '') => `<path d="M${-r} ${-h}V${n(-r * .3)}A${r} ${n(r * .3)} 0 0 0 ${r} ${n(-r * .3)}V${-h}Z" fill="${side}"/><ellipse cy="${-h}" rx="${r}" ry="${n(r * .3)}" fill="${top}"/>${extra}`
const CHEESE = {
  stilton: wheel(19, 34, '#b98d5a', '#f6ecc8', '<path d="M-17 -27q6 3 11 1M3 -22q7 3 13 -1M-12 -14q8 3 15 0" stroke="#96703f" stroke-width="1.6" fill="none"/><path d="M-11 -35q4 -2 7 1t7 -2M0 -31q4 2 8 -1M-6 -38q5 1 8 -1" stroke="#4f7fa8" stroke-width="1.8" fill="none" stroke-linecap="round"/>'),
  edam: '<ellipse cy="-15" rx="18" ry="15.5" fill="#c8322b"/><path d="M-11 -22q5 -6 12 -6" stroke="#ee8a7f" stroke-width="2.6" fill="none" stroke-linecap="round"/><path d="M4 -15L18 -19Q19 -9 11 -3Z" fill="#f4cd5c"/><path d="M4 -15L11 -3L4 -.6Z" fill="#e2b03c"/>',
  swiss: '<path d="M-24 -10L18 -30Q25 -24 25 -14V0H-24Z" fill="#f4cd5c"/><path d="M-24 -10L18 -30Q25 -24 25 -14L-24 -10Z" fill="#ffe394"/><g fill="#d19f2c"><circle cx="-12" cy="-4.6" r="2.8"/><circle cx="2" cy="-7" r="4.2"/><circle cx="16" cy="-5" r="3"/><ellipse cx="10" cy="-20" rx="4" ry="2.4"/></g>',
  brie: wheel(23, 13, '#efe6d0', '#fffdf8', '<path d="M2 -13L21 -17Q25 -13 18 -9Z" fill="#f6dd8c"/><path d="M2 -13L18 -9V-2.6L2 -6Z" fill="#f9e7a6"/>'),
  cheddar: '<path d="M-22 0V-22L-12 -30H24V-8L14 0Z" fill="#e8912d"/><path d="M-22 -22L-12 -30H24L14 -22Z" fill="#f7b255"/><path d="M14 -22L24 -30V-8L14 0Z" fill="#c8721b"/><path d="M-22 -22H-16V0H-22Z" fill="#6b4a26"/>',
  goat: '<rect x="-24" y="-13" width="42" height="13" rx="6.5" fill="#e9e6df"/><g fill="#8d9088"><circle cx="-14" cy="-9" r="1"/><circle cx="-6" cy="-4" r="1"/><circle cx="2" cy="-10" r="1"/><circle cx="-18" cy="-4" r="1"/><circle cx="9" cy="-5" r="1"/></g><circle cx="17.5" cy="-6.5" r="6.5" fill="#fffdf8"/><circle cx="17.5" cy="-6.5" r="6.5" fill="none" stroke="#b9bab2" stroke-width="1.4"/>',
  parmesan: wheel(24, 25, '#b07a2c', '#d6a549', '<g fill="#84571a"><circle cx="-15" cy="-13" r="1.1"/><circle cx="-9" cy="-10" r="1.1"/><circle cx="-3" cy="-13" r="1.1"/><circle cx="3" cy="-9" r="1.1"/><circle cx="9" cy="-13" r="1.1"/><circle cx="15" cy="-10" r="1.1"/></g>'),
  blue: '<path d="M-20 0V-18L20 -8V0Z" fill="#f4efd9"/><path d="M-20 -18L-6 -24L20 -8Z" fill="#fffbe9"/><path d="M-15 -11q4 3 7 1t6 2M-13 -4q6 -2 10 1t9 -1M4 -8q4 2 8 2" stroke="#4f7fa8" stroke-width="2" fill="none" stroke-linecap="round"/>',
  camembert: '<path d="M-19 -6V-3A19 5.4 0 0 0 19 -3V-6Z" fill="#b98d5a"/>' + wheel(17, 11, '#f3ead4', '#fffdf8') + '<path d="M-19 -7A19 5.4 0 0 0 19 -7V-2.6A19 5.4 0 0 1 -19 -2.6Z" fill="#cfa571"/>',
  leicester: wheel(17, 22, '#b9471b', '#e8752f', '<path d="M0 -22L16 -25Q18 -21 12 -18Z" fill="#8f3411"/><path d="M0 -22L12 -18V-4L0 -6Z" fill="#f08a44"/>'),
}
type Cheese = keyof typeof CHEESE
const stand = (c: Cheese, x: number, y: number, s = 1) => `<g transform="translate(${x} ${y}) scale(${s})">${CHEESE[c]}</g>`
const row = (y: number, list: [Cheese, number][]) => list.map(([c, x]) => stand(c, x, y)).join('')
const flag = (x: number) => `<g transform="translate(${x} 211)"><rect x="-8" y="-7" width="16" height="9" rx="1.4" fill="#fffdf8"/><path d="M-5 -4.2H5M-5 -1.4H2" stroke="#8a7f6c" stroke-width="1.2"/></g>`
const shelf = (y: number) => `<rect x="-240" y="${y}" width="820" height="8" fill="#7a4a2a"/><rect x="-240" y="${y + 8}" width="820" height="4" fill="#2a0f14"/>`
/** The wall behind the counter. It runs on past the 340 by 430 that is always seen, for wide and tall screens. */
export const ROOM = '<rect x="-240" y="-400" width="820" height="900" fill="#54202a"/>'
  + range(41).map(i => `<rect x="${i * 20 - 240}" y="-400" width="1.5" height="900" fill="#461a22"/>`).join('') + shelf(206) + shelf(300)
  + row(206, [['parmesan', 28], ['edam', 77], ['stilton', 119], ['swiss', 168], ['leicester', 214], ['cheddar', 259], ['brie', 310]])
  + row(300, [['camembert', 22], ['cheddar', 70], ['goat', 122], ['blue', 172], ['edam', 222], ['camembert', 268], ['stilton', 316]])
  + [28, 77, 119, 168, 214, 259, 310].map(flag).join('')
/** Pear-shaped cheeses on strings, hung from the awning. */
const hung = (x: number, l: number, c: string) => `<g transform="translate(${x} 34)"><path d="M0 0V${l}" stroke="#d9c9a4" stroke-width="1.6"/><g transform="translate(0 ${l})"><path d="M0 -2Q6 2 4 8Q15 14 12 26Q8 36 0 36Q-8 36 -12 26Q-15 14 -4 8Q-6 2 0 -2Z" fill="${c}"/><path d="M-4.6 8H4.6" stroke="#8a5a1a" stroke-width="2"/><path d="M-7 16q-1 7 1 12" stroke="#fff3c8" stroke-width="2.2" fill="none" stroke-linecap="round"/></g></g>`
export const CANOPY = hung(24, 16, '#e8b84a') + hung(318, 20, '#d9a03a') + hung(292, 6, '#f0cf78') + awning(816, 24, 34, -238)
export const COUNTER = '<rect x="-240" y="12" width="820" height="700" fill="#7a4a2a"/>' + range(13).map(i => `<rect x="${i * 66 - 256}" y="34" width="60" height="700" rx="4" fill="#693d21"/>`).join('')
  + '<rect x="-240" width="820" height="18" fill="#c98a4b"/><rect x="-240" y="18" width="820" height="5" fill="#4a2a16"/>' + stand('stilton', 36, 12, 1.25) + stand('swiss', 302, 10, 1.25)
export const SLATE = '<rect width="86" height="96" rx="6" fill="#a46a3c"/><rect x="6" y="6" width="74" height="84" rx="3" fill="#26302c"/>'
export const KEY = '<path d="M35 0V16" stroke="#e9eef2" stroke-width="2"/><g class="shop-swing"><circle cx="35" cy="32" r="15" fill="none" stroke="#f0b23e" stroke-width="8"/><path d="M35 46V100M35 98H50M35 84H46" stroke="#f0b23e" stroke-width="8" stroke-linecap="round"/></g>'
/** One wedge of cheese, 24 by 18, for when it rains. */
export const WEDGE = '<path d="M1 12L20 2Q24 7 23 12Z" fill="#ffe08a"/><path d="M1 12H23V17H1Z" fill="#f0b23e"/><circle cx="8" cy="14.4" r="1.4" fill="#c98a1e"/><circle cx="16" cy="9" r="1.7" fill="#e8b84a"/>'
