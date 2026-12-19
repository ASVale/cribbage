import { describe, expect, it } from 'vitest'
import { boardLayout, holeFor, type Tracks } from './layout'

const dist = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.hypot(a.x - b.x, a.y - b.y)

const TRACKS: Tracks[] = [2, 3, 4, 5, 6]
const fnv = (s: string) => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) } return (h >>> 0).toString(16) }

describe('board layout', () => {
  // Fingerprints of the whole layout (every hole, path and mark) as it was before boards of four to six tracks.
  const FIXED: Record<string, [string, number]> = {
    '121:2:false': ['acd4bdb7', 108], '121:2:true': ['e70275e9', 129], '121:3:false': ['89cb49fe', 123], '121:3:true': ['bb197a73', 150],
    '61:2:false': ['62df6769', 130], '61:2:true': ['3d238ed9', 154], '61:3:false': ['5a76968f', 154], '61:3:true': ['ab6bad92', 184],
  }
  for (const [key, [hash, h]] of Object.entries(FIXED)) {
    it(`${key}: two and three track boards are drawn exactly as they always were`, () => {
      const [target, tracks, tall] = key.split(':')
      const l = boardLayout(Number(target) as 121, Number(tracks) as 2, tall === 'true')
      expect(l.h).toBe(h)
      expect(fnv(JSON.stringify(l))).toBe(hash)
    })
  }

  it('reads a track it does not have as the last one, never past the end', () => {
    const l = boardLayout(121, 4)
    expect(holeFor(l, 9, 50, 0, 121)).toBe(l.holes[3][49])
    expect(holeFor(l, 9, 0, 1, 121)).toBe(l.start[3][1])
    expect(holeFor(l, -1, 7, 0, 121)).toBe(l.holes[0][6])
  })

  it('keeps tracks in order, top to bottom on the outward lane, at every count', () => {
    for (const target of [121, 61] as const) for (const tracks of TRACKS) {
      const l = boardLayout(target, tracks)
      for (let t = 1; t < tracks; t++) expect(l.holes[t][0].y).toBeGreaterThan(l.holes[t - 1][0].y)
    }
  })

  it('the board stays no taller than a phone can spare', () => {
    // Height over width: the six track boards must not turn into towers.
    for (const target of [121, 61] as const) for (const tall of [false, true]) {
      const l = boardLayout(target, 6, tall)
      expect(l.h / l.w).toBeLessThan(tall ? 0.62 : 0.56)
    }
  })

  for (const target of [121, 61] as const) for (const tracks of TRACKS) for (const tall of [false, true]) {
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
      for (const track of l.holes) for (let i = 1; i < track.length; i++) expect(dist(track[i], track[i - 1])).toBeLessThan(l.w / 10)
    })
  }
})
