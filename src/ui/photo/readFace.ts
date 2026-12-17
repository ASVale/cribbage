import type { FaceLandmarker } from '@mediapipe/tasks-vision'
import type { Look } from '../kit/look'
import { lookFrom, measure, type FacePixels } from './measure'
import faceModel from '../../assets/face/face_landmarker.task?url'
import hairModel from '../../assets/face/hair_segmenter.tflite?url'
import wasmLoader from '@mediapipe/tasks-vision/vision_wasm_internal.js?url'
import wasmBinary from '@mediapipe/tasks-vision/vision_wasm_internal.wasm?url'

/**
 * Finds the face and hair in a photo on this device. Nothing is sent anywhere: the library and both models come from
 * the app's own address. Pinned to a version of the library without Google's usage logging, see .ai/context.md.
 */
const SIZE = 480
/** Face height, forehead to chin, in the upright picture. */
const FACE = 190

async function load() {
  const { FaceLandmarker, ImageSegmenter } = await import('@mediapipe/tasks-vision')
  const files = { wasmLoaderPath: wasmLoader, wasmBinaryPath: wasmBinary }
  const options = (modelAssetPath: string) => ({ baseOptions: { modelAssetPath, delegate: 'CPU' as const }, runningMode: 'IMAGE' as const })
  const faces = await FaceLandmarker.createFromOptions(files, { ...options(faceModel), numFaces: 5, outputFaceBlendshapes: true, minFaceDetectionConfidence: 0.4 })
  const hair = await ImageSegmenter.createFromOptions(files, { ...options(hairModel), outputCategoryMask: true, outputConfidenceMasks: false })
  return { faces, hair }
}
let ready: ReturnType<typeof load> | null = null
/** Starts the one-time download early, and lets a failed one be tried again. */
export const prepare = () => (ready ??= load().catch(e => { ready = null; throw e }))

const canvasOf = (w: number, h: number) => {
  const c = document.createElement('canvas')
  c.width = w; c.height = h
  const ctx = c.getContext('2d', { willReadFrequently: true })
  if (!ctx) throw new Error('No canvas')
  ctx.imageSmoothingQuality = 'high'
  return { c, ctx }
}

type Point = { x: number; y: number }
interface Found { points: Point[]; smile: number; jawOpen: number }
const span = (f: Point[]) => Math.hypot(f[10].x - f[152].x, f[10].y - f[152].y)

/** Every face in a picture, largest first. The finder misses small faces, so if it sees none it looks again at parts of the picture. */
function findFaces(faces: FaceLandmarker, pic: HTMLCanvasElement): Found[] {
  const look = (x0: number, y0: number, w: number, h: number) => {
    const part = canvasOf(w, h)
    part.ctx.drawImage(pic, x0, y0, w, h, 0, 0, w, h)
    const r = faces.detect(part.c)
    return r.faceLandmarks.map((f, i): Found => {
      const shape = (name: string) => r.faceBlendshapes[i]?.categories.find(c => c.categoryName === name)?.score ?? 0
      return { points: f.map(p => ({ x: x0 + p.x * w, y: y0 + p.y * h })), smile: (shape('mouthSmileLeft') + shape('mouthSmileRight')) / 2, jawOpen: shape('jawOpen') }
    })
  }
  for (const part of [1, 0.6, 0.4]) {
    const w = Math.round(pic.width * part), h = Math.round(pic.height * part), steps = part === 1 ? 1 : part === 0.6 ? 2 : 4
    const all: Found[] = []
    for (let i = 0; i < steps; i++) for (let j = 0; j < steps; j++)
      all.push(...look(Math.round((pic.width - w) * (steps > 1 ? i / (steps - 1) : 0)), Math.round((pic.height - h) * (steps > 1 ? j / (steps - 1) : 0)), w, h))
    if (all.length) return all.sort((a, b) => span(b.points) - span(a.points))
  }
  return []
}

/** Leaves only this head's hair: not hair nearer to somebody else's face, and only what joins on to this head. */
export function ownHair(mask: Uint8Array, size: number, points: Point[], others: Point[][]) {
  const centre = (f: Point[]) => ({ x: (f[10].x + f[152].x) / 2, y: (f[10].y + f[152].y) / 2, r: span(f) })
  const me = centre(points), them = others.map(centre).filter(o => Math.hypot(o.x - me.x, o.y - me.y) > me.r * 0.5)
  const ok = new Uint8Array(size * size), stack: number[] = []
  const oval = OVAL.map(i => points[i])
  const inOval = (x: number, y: number) => {
    let hit = false
    for (let i = 0, j = oval.length - 1; i < oval.length; j = i++)
      if (oval[i].y > y !== oval[j].y > y && x < (oval[j].x - oval[i].x) * (y - oval[i].y) / (oval[j].y - oval[i].y) + oval[i].x) hit = !hit
    return hit
  }
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const k = y * size + x
    if (!mask[k]) continue
    const d = Math.hypot(x - me.x, y - me.y) / me.r
    if (them.some(o => Math.hypot(x - o.x, y - o.y) / o.r < d)) continue
    // Below the brows, hair over the face is a beard or a mistake.
    if (y > points[9].y && inOval(x, y)) continue
    ok[k] = 1
    if (d < 0.75 && y < me.y) { ok[k] = 2; stack.push(k) }
  }
  while (stack.length) {
    const k = stack.pop()!, x = k % size
    for (const n of [x > 0 ? k - 1 : -1, x < size - 1 ? k + 1 : -1, k - size, k + size])
      if (n >= 0 && n < ok.length && ok[n] === 1) { ok[n] = 2; stack.push(n) }
  }
  return ok.map(v => (v === 2 ? 1 : 0))
}
const OVAL = [10, 338, 297, 332, 284, 251, 389, 356, 454, 323, 361, 288, 397, 365, 379, 378, 400, 377, 152, 148, 176, 149, 150, 136, 172, 58, 132, 93, 234, 127, 162, 21, 54, 103, 67, 109]

export interface PhotoFace { pixels: FacePixels; canvas: HTMLCanvasElement }

/** Every face in a photo, largest first, each turned upright and centred. At most five. */
export async function facesIn(file: Blob): Promise<PhotoFace[]> {
  const { faces, hair } = await prepare()
  const url = URL.createObjectURL(file)
  try {
    const img = new Image()
    img.src = url
    await img.decode()
    const k = Math.min(1, 1600 / Math.max(img.naturalWidth, img.naturalHeight))
    const W = Math.round(img.naturalWidth * k), H = Math.round(img.naturalHeight * k)
    const all = canvasOf(W, H)
    all.ctx.drawImage(img, 0, 0, W, H)
    const found = findFaces(faces, all.c).slice(0, 5)
    return found.map((face): PhotoFace => {
      const pts = face.points

      // Turn the head upright, face height FACE, eyes a little above the middle.
      const eye = (a: number, b: number) => ({ x: (pts[a].x + pts[b].x) / 2, y: (pts[a].y + pts[b].y) / 2 })
      const l = eye(33, 133), r = eye(362, 263)
      const turn = -Math.atan2(r.y - l.y, r.x - l.x), scale = FACE / Math.hypot(pts[10].x - pts[152].x, pts[10].y - pts[152].y)
      const mid = { x: (pts[10].x + pts[152].x) / 2, y: (pts[10].y + pts[152].y) / 2 }
      const up = canvasOf(SIZE, SIZE)
      up.ctx.fillStyle = '#808080'
      up.ctx.fillRect(0, 0, SIZE, SIZE)
      up.ctx.translate(SIZE / 2, SIZE * 0.5)
      up.ctx.rotate(turn)
      up.ctx.scale(scale, scale)
      up.ctx.translate(-mid.x, -mid.y)
      // From the original, so a small face in a large photo keeps its detail.
      up.ctx.drawImage(img, 0, 0, W, H)
      const cos = Math.cos(turn) * scale, sin = Math.sin(turn) * scale
      const move = (f: Point[]) => f.map(p => ({ x: SIZE / 2 + (p.x - mid.x) * cos - (p.y - mid.y) * sin, y: SIZE * 0.5 + (p.x - mid.x) * sin + (p.y - mid.y) * cos }))
      const points = move(pts)

      const seg = hair.segment(up.c)
      const mask = seg.categoryMask!, raw = mask.getAsUint8Array(), mw = mask.width, mh = mask.height
      const hairMask = new Uint8Array(SIZE * SIZE)
      for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++)
        hairMask[y * SIZE + x] = raw[Math.floor(y * mh / SIZE) * mw + Math.floor(x * mw / SIZE)] ? 1 : 0
      seg.close()
      return {
        canvas: up.c,
        pixels: {
          width: SIZE, height: SIZE, rgba: up.ctx.getImageData(0, 0, SIZE, SIZE).data, points,
          hair: ownHair(hairMask, SIZE, points, found.filter(f => f !== face).map(f => move(f.points))), smile: face.smile, jawOpen: face.jawOpen,
        },
      }
    })
  } finally {
    URL.revokeObjectURL(url)
  }
}

export const lookOfFace = (f: PhotoFace): Look => lookFrom(measure(f.pixels))

/** A small picture of one face, to tell the people in a group photo apart. Stays in memory. */
export function thumb(f: PhotoFace): string {
  const { c, ctx } = canvasOf(112, 112)
  ctx.drawImage(f.canvas, SIZE * 0.2, SIZE * 0.16, SIZE * 0.6, SIZE * 0.6, 0, 0, 112, 112)
  return c.toDataURL('image/jpeg', 0.8)
}
