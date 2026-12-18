import { describe, expect, it } from 'vitest'
import { validAvatar } from '../../store/persist'
import { GUEST_AVATAR, PICKABLE_AVATARS, PRESET_AVATARS, presetArt, STARTER_AVATARS } from './avatars'
import { PEOPLE } from './people'

describe('preset avatars', () => {
  it('have unique ids that can be saved', () => {
    expect(new Set(PRESET_AVATARS.map(p => p.id)).size).toBe(PRESET_AVATARS.length)
    for (const p of PRESET_AVATARS) expect(validAvatar(`preset:${p.id}`)).toBe(true)
  })

  it('offer every face, but never give one to a player who has not chosen it', () => {
    const faces = PEOPLE.map(p => p.id)
    expect(PICKABLE_AVATARS.map(p => p.id)).toEqual(expect.arrayContaining(faces))
    expect(STARTER_AVATARS.filter(p => faces.includes(p.id))).toEqual([])
    expect(STARTER_AVATARS.map(p => `preset:${p.id}`)).toContain(GUEST_AVATAR)
  })

  it('offer seven people, five animals and four suits, and still draw the pictures that were taken out', () => {
    expect(PICKABLE_AVATARS.map(p => p.id)).toEqual([
      ...PEOPLE.map(p => p.id), 'fox', 'owl', 'bear', 'cat', 'penguin', 'spade', 'heart', 'club', 'diamond',
    ])
    // A player, a friend or an old game may still use one of these.
    for (const id of ['hare', 'frog', 'whale', 'pegs', 'board', 'fan', 'crown']) {
      expect(presetArt(id)).not.toBeNull()
      expect(validAvatar(`preset:${id}`)).toBe(true)
    }
  })
})
