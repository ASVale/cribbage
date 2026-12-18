import { getData } from '../store/store'
import { whenIdle } from './idle'

/** Short synthesised sounds and vibration. No audio files: every sound is built from oscillators and noise. */

export type Sound = 'card' | 'peg' | 'score' | 'bad' | 'win' | 'lose' | 'tap' | 'turn' | 'big' | 'perfect' | 'skunk' | 'pop' | 'riffle' | 'pack' | 'swish'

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

/** Voices on this device only. The others send the text to a server, so they are not used. British English first. */
function localVoice(): SpeechSynthesisVoice | null {
  if (typeof speechSynthesis === 'undefined') return null
  const all = speechSynthesis.getVoices().filter(v => v.localService && /^en/i.test(v.lang))
  return all.find(v => /^en[-_]GB/i.test(v.lang)) ?? all[0] ?? null
}

/** iPhones only speak after one utterance has started from a tap, so the first tap says nothing, silently. */
function unlockVoice() {
  if (typeof speechSynthesis === 'undefined') return
  const voice = localVoice()
  if (!voice) return   // asking for the list makes the browser load it; try again on the next tap
  window.removeEventListener('pointerdown', unlockVoice, true)
  const u = new SpeechSynthesisUtterance(' ')
  u.voice = voice
  u.volume = 0
  speechSynthesis.speak(u)
}
if (typeof window !== 'undefined') {
  window.addEventListener('pointerdown', unlockVoice, true)
  // Setting sound up takes a moment, so do it early. It stays silent until the first tap allows it.
  whenIdle(() => { if (settings()?.sound !== false) audio(); localVoice() })
}

/** Read a line aloud, if sounds are on and the device has a voice of its own. */
export function speak(text: string, style: { pitch: number; rate: number }): void {
  if (settings()?.sound === false) return
  const voice = localVoice()
  if (!voice) return
  const u = new SpeechSynthesisUtterance(text)
  u.voice = voice
  u.lang = voice.lang
  u.pitch = style.pitch
  u.rate = style.rate
  speechSynthesis.speak(u)
}

export function hush(): void {
  if (typeof speechSynthesis !== 'undefined') speechSynthesis.cancel()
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

const SOUNDS: Record<Sound, (a: AudioContext, t: number, k: number) => void> = {
  // A card sliding onto felt: a short filtered noise swish with a soft thump.
  card: (a, t) => { hiss(a, t, 0.09, 2600, 0.35, 0.8); tone(a, 140, t + 0.02, 0.06, { vol: 0.12 }) },
  // A wooden peg dropping into a hole.
  peg: (a, t) => { tone(a, 900, t, 0.05, { type: 'triangle', vol: 0.22, to: 500 }); hiss(a, t, 0.03, 4000, 0.12, 3) },
  score: (a, t) => { tone(a, 660, t, 0.12, { vol: 0.2 }); tone(a, 990, t + 0.07, 0.18, { vol: 0.18 }) },
  bad: (a, t) => { tone(a, 220, t, 0.16, { type: 'square', vol: 0.06, to: 160 }) },
  win: (a, t) => [523, 659, 784, 1047].forEach((f, i) => tone(a, f, t + i * 0.11, 0.35, { type: 'triangle', vol: 0.2 })),
  lose: (a, t) => [392, 330, 262].forEach((f, i) => tone(a, f, t + i * 0.16, 0.4, { type: 'triangle', vol: 0.16 })),
  tap: (a, t) => { tone(a, 1400, t, 0.03, { type: 'triangle', vol: 0.08 }) },
  pop: (a, t) => { tone(a, 420, t, 0.09, { vol: 0.2, to: 900 }) },
  big: (a, t) => { [523, 784, 1047].forEach((f, i) => tone(a, f, t + i * 0.09, 0.3, { type: 'triangle', vol: 0.2 })); hiss(a, t + 0.27, 0.22, 6000, 0.12) },
  // A long fanfare: two rising runs, then a held chord.
  perfect: (a, t) => {
    [523, 659, 784, 1047, 784, 1047, 1319].forEach((f, i) => tone(a, f, t + i * 0.13, 0.3, { type: 'triangle', vol: 0.2 }))
    ;[1047, 1319, 1568].forEach(f => tone(a, f, t + 0.95, 1.3, { type: 'triangle', vol: 0.12 }))
    hiss(a, t + 0.95, 0.25, 7000, 0.15)
  },
  // A cheeky little tuba walk.
  skunk: (a, t) => [131, 98, 131, 98, 117, 87, 131].forEach((f, i) => tone(a, f, t + i * 0.22, 0.17, { type: 'sawtooth', vol: 0.09, to: f * 0.94 })),
  turn: (a, t) => { tone(a, 587, t, 0.12, { vol: 0.14 }); tone(a, 880, t + 0.09, 0.16, { vol: 0.12 }) },
  // Two halves of a deck riffled together: a run of quick card ticks that speeds up towards the end.
  riffle: (a, t, k) => { for (let i = 0; i < 18; i++) hiss(a, t + (i * 0.016 - i * i * 0.00018) * k, 0.02, 2600 + (i % 3) * 700, 0.2, 2.4) },
  // Cards pushed about on the felt: a few soft, overlapping brushes.
  swish: (a, t, k) => { for (let i = 0; i < 3; i++) hiss(a, t + i * 0.1 * k, 0.22, 1500 + i * 450, 0.13, 0.7) },
  // A packet of cards set down, or a deck squared up: a soft knock.
  pack: (a, t) => { tone(a, 150, t, 0.07, { vol: 0.16, to: 90 }); hiss(a, t, 0.05, 1700, 0.22, 0.9) },
}

/** `k` stretches or squeezes a sound made of several parts, to keep it in step with an animation. */
export function play(sound: Sound, k = 1): void {
  if (settings()?.sound === false) return
  const a = audio()
  if (!a || a.state !== 'running') return
  SOUNDS[sound](a, a.currentTime + 0.005, k)
}

export function buzz(kind: 'light' | 'heavy'): void {
  if (settings()?.haptics === false) return
  if (typeof navigator === 'undefined' || !('vibrate' in navigator)) return
  // Browsers refuse vibration before the first tap on the page.
  const ua = (navigator as Navigator & { userActivation?: { hasBeenActive: boolean } }).userActivation
  if (ua && !ua.hasBeenActive) return
  try { navigator.vibrate(kind === 'light' ? 12 : [30, 40, 30]) } catch { /* not allowed */ }
}
