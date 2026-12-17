import { BACKGROUNDS, CLOTHES, DEFAULT_LOOK, HAIRS, type Look } from '../kit/look'

/**
 * Turns an upright, centred face picture into the nearest drawn parts. Plain arithmetic on pixels, no libraries.
 * It only compares colours and shapes to choose a drawing. It does not say who somebody is.
 */
export interface FacePixels {
  width: number
  height: number
  rgba: Uint8ClampedArray
  /** 1 where the hair finder saw hair, same size as the picture. */
  hair: Uint8Array
  /** The 478 face points, in pixels of this picture. */
  points: { x: number; y: number }[]
  /** 0 to 1, from the face finder. */
  smile: number
  jawOpen: number
}

type Lab = [number, number, number]

export function toLab(r: number, g: number, b: number): Lab {
  const f = (v: number) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4 }
  const [R, G, B] = [f(r), f(g), f(b)]
  const h = (t: number) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116)
  const x = h((R * 0.4124 + G * 0.3576 + B * 0.1805) / 0.95047)
  const y = h(R * 0.2126 + G * 0.7152 + B * 0.0722)
  const z = h((R * 0.0193 + G * 0.1192 + B * 0.9505) / 1.08883)
  return [116 * y - 16, 500 * (x - y), 200 * (y - z)]
}
const hexLab = (hex: string) => toLab(...[1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16)) as [number, number, number])
const median = (xs: number[]) => (xs.length ? [...xs].sort((a, b) => a - b)[xs.length >> 1] : 0)
const medianLab = (xs: Lab[]): Lab => [0, 1, 2].map(i => median(xs.map(x => x[i]))) as Lab
const nearest = (c: Lab, to: Lab[], lightness = 1) => {
  let best = 0, d = Infinity
  to.forEach((l, i) => {
    const e = ((c[0] - l[0]) * lightness) ** 2 + (c[1] - l[1]) ** 2 + (c[2] - l[2]) ** 2
    if (e < d) { d = e; best = i }
  })
  return best
}

export function measure(p: FacePixels) {
  const { width: w, height: h, rgba, hair, points: pt } = p
  const inside = (x: number, y: number) => x >= 0 && y >= 0 && x < w && y < h
  const lab = (x: number, y: number): Lab => { const i = (y * w + x) * 4; return toLab(rgba[i], rgba[i + 1], rgba[i + 2]) }
  const top = pt[10], chin = pt[152]
  const H = Math.hypot(chin.x - top.x, chin.y - top.y), W = Math.hypot(pt[454].x - pt[234].x, pt[454].y - pt[234].y)
  const cx = (pt[234].x + pt[454].x) / 2

  const patch = (at: { x: number; y: number }, r = 0.03, skipHair = true) => {
    const out: Lab[] = [], R = Math.max(2, Math.round(r * H))
    for (let y = Math.round(at.y) - R; y <= at.y + R; y++) for (let x = Math.round(at.x) - R; x <= at.x + R; x++)
      if (inside(x, y) && !(skipHair && hair[y * w + x])) out.push(lab(x, y))
    return out
  }
  const mix = (a: number, b: number, t = 0.5) => ({ x: pt[a].x + (pt[b].x - pt[a].x) * t, y: pt[a].y + (pt[b].y - pt[a].y) * t })

  // Skin: both cheeks. The brighter cheek counts more, since the other may be in shadow.
  const cheeks = [medianLab(patch(pt[50], 0.04)), medianLab(patch(pt[280], 0.04))].sort((a, b) => b[0] - a[0])
  const skin = [0, 1, 2].map(i => cheeks[0][i] * 0.65 + cheeks[1][i] * 0.35) as Lab

  // The whites of the eyes are near enough the same in everybody, so they show how bright the light is.
  const whites: number[] = []
  for (const [a, b, up, lo] of [[33, 133, 159, 145], [362, 263, 386, 374]]) {
    const ls: number[] = []
    const x0 = Math.min(pt[a].x, pt[b].x), x1 = Math.max(pt[a].x, pt[b].x), my = (pt[up].y + pt[lo].y) / 2, half = Math.max(1, (pt[lo].y - pt[up].y) * 0.35)
    for (let y = Math.round(my - half); y <= my + half; y++) for (let x = Math.round(x0 + (x1 - x0) * 0.12); x < x1 - (x1 - x0) * 0.12; x++)
      if (inside(x, y)) ls.push(lab(x, y)[0])
    ls.sort((p, q) => p - q)
    if (ls.length) whites.push(ls[Math.floor(ls.length * 0.88)])
  }
  const white = Math.max(...whites, 1)

  // Beard: how much darker than the cheeks on the same side each part of the lower face is.
  const side = (a: Lab[], cheek: Lab) => (a.length > 8 ? cheek[0] - medianLab(a)[0] : 0)
  const left = medianLab(patch(pt[50], 0.04)), right = medianLab(patch(pt[280], 0.04))
  const both = [0, 1, 2].map(i => (left[i] + right[i]) / 2) as Lab
  const lip = (side(patch(mix(164, 92, 0.55), 0.018, false), left) + side(patch(mix(164, 322, 0.55), 0.018, false), right)) / 2
  const chinDark = side(patch(mix(18, 152, 0.5), 0.03, false), both)
  const jaw = (side(patch(mix(61, 172, 0.62), 0.03, false), left) + side(patch(mix(291, 397, 0.62), 0.03, false), right)) / 2
  const beardLab = medianLab([...patch(mix(18, 152, 0.5), 0.03, false), ...patch(mix(61, 172, 0.62), 0.03, false)])

  // Hair, with the face itself left out.
  const jawY = (pt[58].y + pt[288].y) / 2
  const share = (x0: number, x1: number, y0: number, y1: number) => {
    let n = 0, of = 0
    for (let y = Math.round(y0); y < y1; y++) for (let x = Math.round(x0); x < x1; x++) if (inside(x, y)) { of++; n += hair[y * w + x] }
    return of ? n / of : 0
  }
  const browY = (pt[105].y + pt[334].y) / 2
  const crown = share(cx - W * 0.35, cx + W * 0.35, top.y - H * 0.16, top.y + H * 0.02)
  const sides = (share(pt[234].x - W * 0.12, pt[234].x + W * 0.02, top.y + H * 0.1, pt[234].y) + share(pt[454].x - W * 0.02, pt[454].x + W * 0.12, top.y + H * 0.1, pt[454].y)) / 2
  const forehead = share(cx - W * 0.25, cx + W * 0.25, top.y + H * 0.03, browY - H * 0.05)
  const beside = (y0: number, y1: number) => {
    const a = share(cx - W * 0.85, cx - W * 0.3, y0, y1), b = share(cx + W * 0.3, cx + W * 0.85, y0, y1)
    return { both: (a + b) / 2, most: Math.max(a, b) }
  }
  const atJaw = beside(jawY - H * 0.1, jawY + H * 0.1), below = beside(chin.y + H * 0.08, chin.y + H * 0.4)
  let widest = 0, highest = h
  for (let y = 0; y < Math.min(h, jawY); y++) {
    let a = -1, b = -1, n = 0
    for (let x = 0; x < w; x++) if (hair[y * w + x]) { if (a < 0) a = x; b = x; n++ }
    if (n > W * 0.12) { highest = Math.min(highest, y); widest = Math.max(widest, b - a) }
  }
  const wide = widest / W, tall = (top.y - highest) / H

  // Curls: in straight hair neighbouring strands run the same way, in curls they do not.
  const grey = new Float32Array(w * h)
  for (let i = 0; i < w * h; i++) grey[i] = rgba[i * 4] * 0.3 + rgba[i * 4 + 1] * 0.59 + rgba[i * 4 + 2] * 0.11
  const cell = Math.max(6, Math.round(H * 0.07))
  const order: number[] = []
  const hairLabs: Lab[] = []
  for (let y = 1; y + cell < h - 1; y += cell) for (let x = 1; x + cell < w - 1; x += cell) {
    let xx = 0, yy = 0, xy = 0, n = 0
    for (let j = y; j < y + cell; j++) for (let i = x; i < x + cell; i++) {
      const k = j * w + i
      if (!hair[k]) continue
      n++
      const gx = grey[k + 1] - grey[k - 1], gy = grey[k + w] - grey[k - w]
      xx += gx * gx; yy += gy * gy; xy += gx * gy
      if ((i + j) % 4 === 0) hairLabs.push(lab(i, j))
    }
    if (n > cell * cell * 0.9 && xx + yy > n * 30) order.push(Math.hypot(xx - yy, 2 * xy) / (xx + yy))
  }
  const straight = order.length >= 6 ? order.reduce((a, b) => a + b, 0) / order.length : 0.6
  // The lit half of the hair: shadows make every colour look black.
  hairLabs.sort((a, b) => a[0] - b[0])
  const hairLab = medianLab(hairLabs.slice(Math.floor(hairLabs.length * 0.35)))

  // How far apart skin and pupils are, so a hazy photo counts the same as a sharp one.
  const dark = (a: number, b: number, up: number, lo: number) => {
    const gs: number[] = []
    for (let y = Math.round(pt[up].y); y <= pt[lo].y; y++) for (let x = Math.round(Math.min(pt[a].x, pt[b].x)); x < Math.max(pt[a].x, pt[b].x); x++) if (inside(x, y)) gs.push(grey[y * w + x])
    return gs.sort((p, q) => p - q)[Math.floor(gs.length * 0.1)] ?? 0
  }
  const cheekGrey = median([50, 280].map(i => (inside(Math.round(pt[i].x), Math.round(pt[i].y)) ? grey[Math.round(pt[i].y) * w + Math.round(pt[i].x)] : 128)))
  const contrast = Math.max(25, cheekGrey - (dark(33, 133, 159, 145) + dark(362, 263, 386, 374)) / 2)

  // Beard hair is rough and shadow is smooth: how busy each patch is, next to the cheeks.
  const busy = (at: { x: number; y: number }, r = 0.045) => {
    const R = Math.round(r * H), v: number[] = []
    let level = 0
    for (let y = Math.round(at.y) - R; y <= at.y + R; y++) for (let x = Math.round(at.x) - R; x <= at.x + R; x++) if (inside(x - 2, y - 2) && inside(x + 2, y + 2)) {
      const k = y * w + x
      v.push(Math.abs(4 * grey[k] - grey[k - 2] - grey[k + 2] - grey[k - 2 * w] - grey[k + 2 * w]))
      level += grey[k]
    }
    return v.length ? median(v) / Math.max(15, level / v.length) : 0
  }
  const rough = (busy(mix(18, 152, 0.5)) + busy(mix(61, 172, 0.62)) + busy(mix(291, 397, 0.62))) / 3
  const smooth = (busy(pt[50]) + busy(pt[280])) / 2
  const redder = (beardLab[1] / Math.max(8, beardLab[0])) / (both[1] / Math.max(8, both[0]))

  // Glasses: frames put sharp lines across the nose bridge and under the eyes, where skin is smooth.
  const lines = (x0: number, x1: number, y0: number, y1: number) => {
    let best = 0
    for (let y = Math.round(y0); y < y1; y++) {
      let s = 0, n = 0
      for (let x = Math.round(x0); x < x1; x++) if (inside(x, y - 2) && inside(x, y + 2)) { s += Math.abs(grey[(y + 2) * w + x] - grey[(y - 2) * w + x]); n++ }
      if (n) best = Math.max(best, s / n)
    }
    return best / contrast
  }
  const eyeL = { x: (pt[33].x + pt[133].x) / 2, y: (pt[159].y + pt[145].y) / 2 }, eyeR = { x: (pt[362].x + pt[263].x) / 2, y: (pt[386].y + pt[374].y) / 2 }
  const gap = pt[362].x - pt[133].x
  const bridge = lines((pt[133].x + pt[362].x) / 2 - gap * 0.18, (pt[133].x + pt[362].x) / 2 + gap * 0.18, (pt[9].y + pt[168].y) / 2, pt[197].y)
  const eyeW = Math.hypot(pt[133].x - pt[33].x, pt[133].y - pt[33].y)
  const under = (lines(eyeL.x - eyeW * 0.4, eyeL.x + eyeW * 0.4, eyeL.y + eyeW * 0.45, eyeL.y + eyeW * 1.05)
    + lines(eyeR.x - eyeW * 0.4, eyeR.x + eyeW * 0.4, eyeR.y + eyeW * 0.45, eyeR.y + eyeW * 1.05)) / 2
  const lens = medianLab([...patch(eyeL, 0.05, false), ...patch(eyeR, 0.05, false)])

  // Clothes: below the neck, either side of the middle.
  const clothes = [-0.42, 0.42].flatMap(dx => patch({ x: cx + dx * W, y: Math.min(h - 8, chin.y + H * 0.5) }, 0.07))

  return { H, W, skin, white, contrast, rough: rough * 100, smooth: smooth * 100, redder, hairLab, beardLab, lip, chin: chinDark, jaw, crown, sides, forehead, atJaw, below, wide, tall, straight, bridge, under, lens,
    clothes: clothes.length > 20 ? medianLab(clothes) : null, smile: p.smile, jawOpen: p.jawOpen }
}
export type Measures = ReturnType<typeof measure>

/** Lightness of skin as photographed in ordinary light, lightest first, where one drawn skin ends and the next begins. */
const SKIN_STEPS = [70, 52, 47, 41, 34, 26]
/** Hair as it comes out in photos, same order as HAIRS. Darker than the drawn colours. */
const HAIR_PHOTO: Lab[] = [[10, 1, 2], [21, 6, 12], [33, 9, 18], [43, 9, 23], [27, 20, 20], [44, 24, 34], [52, 7, 24], [66, 4, 26], [48, 1, 3], [74, 1, 9]]
/** The usual colour of skin, whatever its lightness. A photo that differs has a coloured light. */
const SKIN_HUE = [15, 19]
const clamp = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x))

export function lookFrom(m: Measures): Look {
  const l: Look = { ...DEFAULT_LOOK }
  const lift = clamp((48 - m.white) * 0.3, -4, 4)
  const tint = [m.skin[1] - SKIN_HUE[0], m.skin[2] - SKIN_HUE[1]]
  const fix = (c: Lab): Lab => [c[0] + lift * (c[0] / 60), c[1] - tint[0] * 0.6, c[2] - tint[1] * 0.6]
  const skinL = m.skin[0] + lift
  l.skin = SKIN_STEPS.filter(s => skinL < s).length
  l.hairColour = nearest(fix(m.hairLab), HAIR_PHOTO, 0.8)
  const curly = m.straight < 0.45
  const long = m.below.both > 0.14 || m.below.most > 0.28
  if (m.crown < 0.12) l.hair = m.sides > 0.3 ? 8 : 0
  else if (long) l.hair = curly ? 12 : m.forehead > 0.45 ? 11 : 10
  else if (m.atJaw.both > 0.3 && !curly) l.hair = 9
  else if (curly) l.hair = m.wide > 1.55 ? 7 : 6
  else if (m.forehead > 0.45) l.hair = 5
  else if (m.tall > 0.4) l.hair = 4
  else l.hair = 2
  // Shadow is smooth and turns skin redder. When in doubt, no beard: adding one is a tap, being given one is not funny.
  const isHair = m.rough > 6 && m.rough > m.smooth * 1.2 && m.redder < 1.1
  const beard = [m.lip > 12, m.chin > 12, m.jaw > 9].map(x => x && isHair)
  if (beard[2] && (beard[0] || beard[1])) l.beard = 4
  else if (beard[0] && beard[1]) l.beard = 3
  else if (m.lip > 16 && isHair) l.beard = 2
  else if (m.lip > 3 && m.chin > 3.5 && m.jaw > 3.5 && m.rough > 6 && m.lip < 12 && m.chin < 12) l.beard = 1
  if (m.bridge > 0.3) l.glasses = m.lens[0] < 16 && m.skin[0] - m.lens[0] > 25 ? 4 : 1
  l.mouth = m.jawOpen > 0.12 || m.smile > 0.75 ? 1 : m.smile > 0.2 ? 0 : 2
  if (m.clothes) {
    const c = fix(m.clothes)
    l.topColour = c[0] > 66 && c[0] > skinL + 10 && Math.hypot(c[1], c[2]) < 18 ? 0 : nearest(c, CLOTHES.map(x => hexLab(x.base)), 0.8)
  }
  return withBackground(l)
}

/** A background that the hair and clothes stand out from. */
export function withBackground(l: Look): Look {
  const parts = [HAIRS[l.hairColour].base, CLOTHES[l.topColour].base].map(hexLab)
  let best = 0, far = -1
  BACKGROUNDS.slice(0, 8).forEach((b, i) => {
    const c = hexLab(b.colour), d = Math.min(...parts.map(q => Math.hypot(c[0] - q[0], c[1] - q[1], c[2] - q[2])))
    if (d > far) { far = d; best = i }
  })
  return { ...l, bg: best }
}
