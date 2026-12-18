import { describe, expect, it } from 'vitest'
import { shakeMeter } from './shake'

/** Feeds readings 60 times a second for `ms`, and returns how long the meter said "shaking". */
function run(meter: ReturnType<typeof shakeMeter>, from: number, ms: number, at: (t: number) => [number, number, number]) {
  let shaking = 0
  for (let t = from; t < from + ms; t += 1000 / 60) {
    const [x, y, z] = at(t)
    if (meter({ x, y, z }, t)) shaking += 1000 / 60
  }
  return shaking
}

const flat = (): [number, number, number] => [0, 0, 9.8]

describe('shakeMeter', () => {
  it('a phone lying still is not being shaken', () => {
    expect(run(shakeMeter(), 0, 3000, flat)).toBe(0)
  })

  it('a phone held at any angle, or tilted slowly, is not being shaken', () => {
    expect(run(shakeMeter(), 0, 3000, () => [6.9, 0, 6.9])).toBe(0)
    // Turned from flat to upright over a second and a half.
    const tilt = (t: number): [number, number, number] => { const a = Math.min(1, t / 1500) * Math.PI / 2; return [0, 9.8 * Math.sin(a), 9.8 * Math.cos(a)] }
    expect(run(shakeMeter(), 0, 3000, tilt)).toBe(0)
  })

  it('walking with the phone is not a shake', () => {
    const walk = (t: number): [number, number, number] => [1.2 * Math.sin(t / 1000 * 2 * Math.PI * 2), 0, 9.8 + 3 * Math.sin(t / 1000 * 2 * Math.PI * 2)]
    expect(run(shakeMeter(), 0, 4000, walk)).toBe(0)
  })

  it('one knock, such as putting the phone down, is not a shake', () => {
    const knock = (t: number): [number, number, number] => (t >= 1000 && t < 1017 ? [0, 0, 30] : flat())
    expect(run(shakeMeter(), 0, 3000, knock)).toBe(0)
  })

  it('a real shake is noticed quickly, lasts while it goes on, and ends soon after', () => {
    const meter = shakeMeter()
    // Still, then shaken side to side four times a second for a second and a half, then still.
    const shake = (t: number): [number, number, number] => (t >= 500 && t < 2000 ? [16 * Math.sin((t - 500) / 1000 * 2 * Math.PI * 4), 0, 9.8] : flat())
    expect(run(meter, 0, 500, shake)).toBe(0)
    const during = run(meter, 500, 1500, shake)
    expect(during).toBeGreaterThan(1100)
    const after = run(meter, 2000, 2000, shake)
    expect(after).toBeLessThan(450)
    // And it says so with no reading at all, once enough time has gone by.
    expect(meter(null, 5000)).toBe(false)
  })

  it('a gentle shake counts too', () => {
    const gentle = (t: number): [number, number, number] => [10 * Math.sin(t / 1000 * 2 * Math.PI * 3), 0, 9.8]
    expect(run(shakeMeter(), 0, 2000, gentle)).toBeGreaterThan(1000)
  })

  it('readings with nothing in them are ignored', () => {
    const meter = shakeMeter()
    expect(meter({ x: null, y: null, z: null }, 0)).toBe(false)
    expect(meter(null, 10)).toBe(false)
  })
})
