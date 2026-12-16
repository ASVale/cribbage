import { getData } from '../store/store'

/** Short synthesised sounds and vibration. No audio files: every sound is built from oscillators and noise. */

export type Sound = 'card' | 'peg' | 'score' | 'bad' | 'win' | 'lose' | 'tap' | 'turn'

let ctx: AudioContext | null = null
let master: GainNode | null = null
let noise: AudioBuffer | null = null

function audio(): AudioContext | null {
  if (ctx) return ctx
  const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
  if (!AC) return null
  ctx = new AC()
  master = ctx.createGain()
  master.gain.value = 0.5
  master.connect(ctx.destination)
  const len = Math.floor(ctx.sampleRate * 0.25)
  noise = ctx.createBuffer(1, len, ctx.sampleRate)
  const data = noise.getChannelData(0)
  for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1
  return ctx
}

/** Browsers only allow sound after a user gesture: resume the context on the first touch. */
function unlock() {
  const a = audio()
  if (a && a.state === 'suspended') void a.resume()
  if (a && a.state === 'running') {
    window.removeEventListener('pointerdown', unlock, true)
    window.removeEventListener('keydown', unlock, true)
  }
}
if (typeof window !== 'undefined') {
  window.addEventListener('pointerdown', unlock, true)
  window.addEventListener('keydown', unlock, true)
}

function settings() {
  try { return getData().settings } catch { return null }
}

function tone(a: AudioContext, freq: number, at: number, dur: number, opts: { type?: OscillatorType; vol?: number; to?: number } = {}) {
  const osc = a.createOscillator()
  const g = a.createGain()
  osc.type = opts.type ?? 'sine'
  osc.frequency.setValueAtTime(freq, at)
  if (opts.to) osc.frequency.exponentialRampToValueAtTime(opts.to, at + dur)
  const vol = opts.vol ?? 0.3
  g.gain.setValueAtTime(0.0001, at)
  g.gain.exponentialRampToValueAtTime(vol, at + 0.008)
  g.gain.exponentialRampToValueAtTime(0.0001, at + dur)
  osc.connect(g).connect(master!)
  osc.start(at)
  osc.stop(at + dur + 0.02)
}

function hiss(a: AudioContext, at: number, dur: number, freq: number, vol: number, q = 1.2) {
  if (!noise) return
  const src = a.createBufferSource()
  src.buffer = noise
  const filter = a.createBiquadFilter()
  filter.type = 'bandpass'
  filter.frequency.value = freq
  filter.Q.value = q
  const g = a.createGain()
  g.gain.setValueAtTime(vol, at)
  g.gain.exponentialRampToValueAtTime(0.0001, at + dur)
  src.connect(filter).connect(g).connect(master!)
  src.start(at)
  src.stop(at + dur + 0.02)
}

const SOUNDS: Record<Sound, (a: AudioContext, t: number) => void> = {
  // A card sliding onto felt: a short filtered noise swish with a soft thump.
  card: (a, t) => { hiss(a, t, 0.09, 2600, 0.35, 0.8); tone(a, 140, t + 0.02, 0.06, { vol: 0.12 }) },
  // A wooden peg dropping into a hole.
  peg: (a, t) => { tone(a, 900, t, 0.05, { type: 'triangle', vol: 0.22, to: 500 }); hiss(a, t, 0.03, 4000, 0.12, 3) },
  score: (a, t) => { tone(a, 660, t, 0.12, { vol: 0.2 }); tone(a, 990, t + 0.07, 0.18, { vol: 0.18 }) },
  bad: (a, t) => { tone(a, 220, t, 0.16, { type: 'square', vol: 0.06, to: 160 }) },
  win: (a, t) => [523, 659, 784, 1047].forEach((f, i) => tone(a, f, t + i * 0.11, 0.35, { type: 'triangle', vol: 0.2 })),
  lose: (a, t) => [392, 330, 262].forEach((f, i) => tone(a, f, t + i * 0.16, 0.4, { type: 'triangle', vol: 0.16 })),
  tap: (a, t) => { tone(a, 1400, t, 0.03, { type: 'triangle', vol: 0.08 }) },
  turn: (a, t) => { tone(a, 587, t, 0.12, { vol: 0.14 }); tone(a, 880, t + 0.09, 0.16, { vol: 0.12 }) },
}

export function play(sound: Sound): void {
  if (settings()?.sound === false) return
  const a = audio()
  if (!a || a.state !== 'running') return
  SOUNDS[sound](a, a.currentTime + 0.005)
}

export function buzz(kind: 'light' | 'heavy'): void {
  if (settings()?.haptics === false) return
  if (typeof navigator === 'undefined' || !('vibrate' in navigator)) return
  // Browsers refuse vibration before the first tap on the page.
  const ua = (navigator as Navigator & { userActivation?: { hasBeenActive: boolean } }).userActivation
  if (ua && !ua.hasBeenActive) return
  try { navigator.vibrate(kind === 'light' ? 12 : [30, 40, 30]) } catch { /* not allowed */ }
}
