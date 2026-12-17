import { describe, expect, it } from 'vitest'
import { validAvatar } from '../../store/persist'
import { PICKABLE_AVATARS, PRESET_AVATARS, STARTER_AVATARS } from './avatars'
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
    expect(STARTER_AVATARS[5].id).toBe('frog')
  })
})
