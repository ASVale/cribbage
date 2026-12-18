import { describe, expect, it } from 'vitest'
import { boardLayout, holeFor } from './layout'

const dist = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.hypot(a.x - b.x, a.y - b.y)

describe('board layout', () => {
  for (const target of [121, 61] as const) for (const tracks of [2, 3] as const) for (const tall of [false, true]) {
    const name = `${target} holes, ${tracks} tracks${tall ? ', tall' : ''}`
    const l = boardLayout(target, tracks, tall)

    it(`${name}: every track has every hole, all inside the board`, () => {
      expect(l.holes).toHaveLength(tracks)
      for (const track of l.holes) {
        expect(track).toHaveLength(target - 1)
        for (const h of [...track, ...l.start.flat(), l.finish]) {
          expect(h.x).toBeGreaterThan(l.pegR)
          expect(h.x).toBeLessThan(l.w - l.pegR)
          expect(h.y).toBeGreaterThan(l.pegR)
          expect(h.y).toBeLessThan(l.h - l.pegR)
        }
      }
    })

    it(`${name}: no two holes are close enough for their pegs to cover each other`, () => {
      const all = [...l.holes.flat(), ...l.start.flat(), l.finish]
      let nearest = Infinity
      for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) nearest = Math.min(nearest, dist(all[i], all[j]))
      expect(nearest).toBeGreaterThan(l.pegR * 1.5)
      expect(nearest).toBeGreaterThan(l.holeR * 2.4)
    })

    it(`${name}: goes out along the top, back along the bottom, and home up the middle to finish inside the loop`, () => {
      const t0 = l.holes[0]
      const out = target === 121 ? 35 : 15, far = 10
      // Out: left to right along the top.
      expect(t0[out - 1].x).toBeGreaterThan(t0[0].x)
      expect(t0[out - 1].y).toBeCloseTo(t0[0].y)
      // Back: right to left, lower down.
      const back0 = t0[out + far], back1 = t0[out + far + out - 1]
      expect(back1.x).toBeLessThan(back0.x)
      expect(back0.y).toBeGreaterThan(t0[0].y)
      // Home: the last hole lies between the two, and so does the finish, which every track reaches.
      const last = t0[target - 2]
      expect(last.y).toBeGreaterThan(t0[0].y)
      expect(last.y).toBeLessThan(back0.y)
      expect(l.finish.y).toBeCloseTo(l.h / 2)
      expect(l.finish.x).toBeGreaterThan(last.x)
      for (let t = 0; t < tracks; t++) expect(holeFor(l, t, target, 0, target)).toBe(l.finish)
      // Steps along a track never jump: each hole is near the one before.
      for (const track of l.holes) for (let i = 1; i < track.length; i++) expect(dist(track[i], track[i - 1])).toBeLessThan(l.w / 12)
    })
  }
})
