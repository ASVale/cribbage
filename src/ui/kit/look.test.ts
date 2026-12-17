import { describe, expect, it } from 'vitest'
import { validAvatar } from '../../store/persist'
import { EMOTES } from '../../net/validate'
import { BACKGROUNDS, BEARDS, CLOTHES, DEFAULT_LOOK, EXTRAS, FRAMES, GLASSES, HAIR_STYLES, HAIRS, lookAvatar, lookOf, MOUTHS, SKINS, TOPS } from './look'
import { madeArt } from './made'
import { hasMoods } from './Avatar'

const sizes = { skin: SKINS, hair: HAIR_STYLES, hairColour: HAIRS, beard: BEARDS, glasses: GLASSES, frame: FRAMES, mouth: MOUTHS, top: TOPS, topColour: CLOTHES, bg: BACKGROUNDS, extra: EXTRAS } as const

describe('made faces', () => {
  it('every choice survives saving and sending, and can be drawn in every reaction', () => {
    for (const [k, list] of Object.entries(sizes)) for (let i = 0; i < list.length; i++) {
      const look = { ...DEFAULT_LOOK, [k]: i }, avatar = lookAvatar(look)
      expect(validAvatar(avatar), avatar).toBe(true)
      expect(lookOf(avatar)).toEqual(look)
      expect(hasMoods(avatar)).toBe(true)
      for (const e of [undefined, ...EMOTES]) expect(madeArt(avatar.slice(7), e)?.art).toBeTruthy()
    }
  })
  it('codes never change meaning', () => {
    expect(lookAvatar(DEFAULT_LOOK)).toBe('preset:me1-12200000400')
  })
  it('refuses anything else', () => {
    for (const bad of ['me1-', 'me1-1220000040', 'me1-122000004000', 'me1-92200000400', 'me1-1z200000400', 'me1-12200000_00', 'me2-12200000400', 'fox', ''])
      expect(lookOf('preset:' + bad), bad).toBeNull()
    expect(lookOf('data:image/png;base64,AAAA')).toBeNull()
  })
})
