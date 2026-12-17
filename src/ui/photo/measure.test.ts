import { describe, expect, it } from 'vitest'
import { BEARDS, GLASSES, HAIR_STYLES, HAIRS } from '../kit/look'
import { lookFrom, toLab, type Measures } from './measure'
import { ownHair } from './readFace'

/** Short brown hair, fair skin, no beard, no glasses, in ordinary light. */
const PLAIN: Measures = {
  H: 190, W: 165, skin: [60, 20, 21], white: 48, contrast: 110, rough: 4, smooth: 4, redder: 1, hairLab: [33, 9, 18], beardLab: [60, 20, 21],
  lip: 0, chin: 0, jaw: 0, crown: 0.5, sides: 0.4, forehead: 0, atJaw: { both: 0, most: 0 }, below: { both: 0, most: 0 }, wide: 1.2, tall: 0.3,
  straight: 0.65, bridge: 0.08, under: 0.1, lens: [40, 14, 14], clothes: [35, 5, -33], smile: 0.5, jawOpen: 0,
}
const look = (m: Partial<Measures>) => lookFrom({ ...PLAIN, ...m })

describe('choosing parts from a photo', () => {
  it('reads an ordinary photo', () => {
    const l = look({})
    expect([l.skin, HAIR_STYLES[l.hair], HAIRS[l.hairColour].label, BEARDS[l.beard], GLASSES[l.glasses]]).toEqual([1, 'Short', 'Brown', 'None', 'None'])
  })
  it('tells a beard from a shadow', () => {
    const dark = { lip: 19, chin: 18, jaw: 11.5 }
    expect(BEARDS[look({ ...dark, rough: 9, smooth: 3.4, redder: 0.92 }).beard]).toBe('Short beard')
    expect(BEARDS[look({ ...dark, rough: 10, smooth: 3, redder: 1.22 }).beard]).toBe('None')
    expect(BEARDS[look({ ...dark, rough: 4, smooth: 3.8, redder: 0.95 }).beard]).toBe('None')
  })
  it('tells hair shapes apart', () => {
    const style = (m: Partial<Measures>) => HAIR_STYLES[look(m).hair]
    expect(style({ crown: 0, sides: 0 })).toBe('None')
    expect(style({ crown: 0.05 })).toBe('Receding')
    expect(style({ below: { both: 0.5, most: 0.8 } })).toBe('Long')
    expect(style({ below: { both: 0.5, most: 0.8 }, straight: 0.35 })).toBe('Long curls')
    expect(style({ straight: 0.35 })).toBe('Short curls')
    expect(style({ straight: 0.35, wide: 1.9 })).toBe('Big curls')
  })
  it('goes from light to dark skin in order', () => {
    const steps = [75, 60, 50, 44, 37, 30, 20].map(L => look({ skin: [L, 15, 19] }).skin)
    expect(steps).toEqual([0, 1, 2, 3, 4, 5, 6])
  })
  it('converts colours', () => {
    expect(toLab(255, 255, 255)[0]).toBeCloseTo(100, 0)
    expect(toLab(0, 0, 0)[0]).toBeCloseTo(0, 0)
  })
  it('leaves out hair that belongs to somebody else', () => {
    const size = 100, mask = new Uint8Array(size * size)
    const face = (x: number) => Array.from({ length: 478 }, (_, i) => (i === 10 ? { x, y: 40 } : i === 152 ? { x, y: 70 } : { x, y: 55 }))
    for (let x = 10; x < 90; x++) for (let y = 34; y < 40; y++) mask[y * size + x] = 1   // one strip over both heads
    const mine = ownHair(mask, size, face(25), [face(75)])
    expect(mine[36 * size + 25]).toBe(1)
    expect(mine[36 * size + 75]).toBe(0)
  })
})
