// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import { CUT_STYLES, SHUFFLE_STYLES } from '../../store/persist'
import { CUTS, SHUFFLES, type Pack, type Squared } from './deckMoves'

// Without a browser to animate them the moves finish at once, which leaves the part worth pinning: what order the
// pack is in afterwards, and that it is one whole pack.

const leaf = () => document.createElement('span')

describe('the shuffles', () => {
  it('there is one for every style that can be chosen', () => {
    expect(Object.keys(SHUFFLES).sort()).toEqual([...SHUFFLE_STYLES].sort())
  })
  for (const style of SHUFFLE_STYLES) it(`${style}: gives back the same leaves, in another order`, async () => {
    const els = Array.from({ length: 20 }, leaf)
    const order = els.map((_, i) => i)
    const pack: Pack = { el: id => els[id], order, table: leaf(), w: 80, len: 112, thick: 1, k: 1 }
    const next = await SHUFFLES[style](pack)
    expect([...next].sort((a, b) => a - b)).toEqual(order)
    expect(next).not.toEqual(order)
    // And again from where it ended, as when the shaking carries on.
    const again = await SHUFFLES[style]({ ...pack, order: next })
    expect([...again].sort((a, b) => a - b)).toEqual(order)
  })
})

describe('the cuts', () => {
  it('there is one for every style that can be chosen', () => {
    expect(Object.keys(CUTS).sort()).toEqual([...CUT_STYLES].sort())
  })
  for (const style of CUT_STYLES) for (const [n, split] of [[26, 2], [26, 13], [26, 24], [14, 2], [14, 12], [4, 2]]) {
    it(`${style}: ${n} leaves cut at ${split} end as one pack, with the cards from above the place no longer on top`, async () => {
      const leaves = Array.from({ length: n }, leaf)
      const cut: Squared = { leaves, split, tw: 60, thick: 1, k: 1, at: (i, x, z, turn = 0) => `${i} ${x} ${z} ${turn}` }
      const rest = await CUTS[style](cut)
      expect(rest).toHaveLength(n)
      // One pile: every leaf in the same place, each at a height of its own, with no gaps.
      expect(new Set(rest.map(r => r.x)).size).toBe(1)
      expect(rest.map(r => r.z).sort((a, b) => a - b)).toEqual(leaves.map((_, i) => i))
      // The cards that were above the place went down first.
      expect(Math.max(...rest.slice(split).map(r => r.z))).toBe(n - split - 1)
      // Squared up, no leaf is left turned.
      for (const r of rest) expect(r.end % 360).toBe(0)
    })
  }
})
