/**
 * Shaking the phone, read from its motion sensor. Nothing from the sensor is kept or sent anywhere:
 * each reading only answers "is the phone being shaken right now".
 */

export interface Reading { x: number | null; y: number | null; z: number | null }

/** A reading counts as lively when it is this far (m/s²) from where the phone has been resting. Gravity is about 9.8. */
const LIVELY = 7
/** One knock is not a shake: this many lively readings are needed close together. */
const NEEDED = 3
const WINDOW_MS = 450
/** Shaking is taken to carry on this long after the last lively reading, so the pauses between swings do not end it. */
const HOLD_MS = 320

/**
 * Makes a meter that is fed every motion reading with its time and says whether the phone is being shaken.
 * It follows the slow part of the readings (gravity, a tilt, a turn of the wrist) and looks at how far each
 * reading is from that, so holding the phone at any angle, tilting it or walking with it is not a shake.
 */
export function shakeMeter() {
  let rest: [number, number, number] | null = null
  let lively: number[] = []
  let until = -1
  return (r: Reading | null, now: number): boolean => {
    if (!r || r.x === null || r.y === null || r.z === null) return now < until
    const a: [number, number, number] = [r.x, r.y, r.z]
    if (!rest) { rest = a; return false }
    const away = Math.hypot(a[0] - rest[0], a[1] - rest[1], a[2] - rest[2])
    rest = [rest[0] + (a[0] - rest[0]) * .12, rest[1] + (a[1] - rest[1]) * .12, rest[2] + (a[2] - rest[2]) * .12]
    if (away >= LIVELY) {
      lively = lively.filter(t => now - t <= WINDOW_MS)
      lively.push(now)
      if (lively.length >= NEEDED) until = now + HOLD_MS
    }
    return now < until
  }
}

type AskingMotion = typeof DeviceMotionEvent & { requestPermission?: () => Promise<'granted' | 'denied'> }

/** What the person said when asked, for as long as the app stays open. The phone forgets it when the app is closed. */
let answer: 'granted' | 'denied' | null = null

/** iPhones only give motion readings after the person agrees, and only ask when a tap starts it. */
export function motionNeedsAsking(): boolean {
  return answer === null && typeof DeviceMotionEvent !== 'undefined' && typeof (DeviceMotionEvent as AskingMotion).requestPermission === 'function'
}

/** The person was asked and said no, so shaking cannot be read: the deck is tapped instead. */
export function motionRefused(): boolean {
  return answer === 'denied'
}

/** Ask for motion readings. Call from a tap. True when shaking can now be read. */
export async function askForMotion(): Promise<boolean> {
  if (!motionNeedsAsking()) return answer !== 'denied' && typeof DeviceMotionEvent !== 'undefined'
  try { answer = await (DeviceMotionEvent as AskingMotion).requestPermission!() === 'granted' ? 'granted' : 'denied' } catch { answer = 'denied' }
  return answer === 'granted'
}

/**
 * Calls `onChange` when shaking starts and when it stops. Returns a function that stops listening.
 * Where the phone has no motion sensor, or has not been allowed to read it, nothing is ever called.
 */
export function watchShaking(onChange: (shaking: boolean) => void): () => void {
  if (typeof window === 'undefined' || typeof DeviceMotionEvent === 'undefined') return () => {}
  const meter = shakeMeter()
  let was = false, timer = 0
  const tell = (now: boolean) => { if (now !== was) { was = now; onChange(now) } }
  const onMotion = (e: DeviceMotionEvent) => {
    const now = performance.now()
    tell(meter(e.accelerationIncludingGravity, now))
    // The readings can stop the moment the phone is still, so the end of a shake is also noticed by the clock.
    clearTimeout(timer)
    if (was) timer = window.setTimeout(() => tell(meter(null, performance.now())), HOLD_MS + 30)
  }
  window.addEventListener('devicemotion', onMotion)
  return () => { window.removeEventListener('devicemotion', onMotion); clearTimeout(timer) }
}
