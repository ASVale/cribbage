import { describe, expect, it } from 'vitest'
import { validAvatar } from '../../store/persist'
import { isSomebody, pictureFor } from '../screens/who'
import { PRESET_AVATARS, presetArt } from './avatars'
import { PEOPLE } from './people'

describe('preset avatars', () => {
  it('have unique ids that can be saved', () => {
    expect(new Set(PRESET_AVATARS.map(p => p.id)).size).toBe(PRESET_AVATARS.length)
    for (const p of PRESET_AVATARS) expect(validAvatar(`preset:${p.id}`)).toBe(true)
  })

  it('still draw every picture somebody may have from before, though only the family can be picked now', () => {
    for (const id of ['fox', 'owl', 'bear', 'cat', 'penguin', 'spade', 'heart', 'club', 'diamond', 'hare', 'frog', 'whale', 'pegs', 'board', 'fan', 'crown']) {
      expect(presetArt(id), id).not.toBeNull()
      expect(validAvatar(`preset:${id}`)).toBe(true)
      expect(isSomebody(`preset:${id}`), id).toBe(false)
    }
    for (const id of [...PEOPLE.map(p => p.id), 'themuggins', 'camandbert', 'me1-12200000400']) expect(isSomebody(`preset:${id}`), id).toBe(true)
    expect(isSomebody('data:image/jpeg;base64,AAAA')).toBe(true)
  })

  it('a name typed in for somebody gets their own face if they are family, and its initials if not', () => {
    expect(pictureFor(' rachel ')).toBe('preset:rachel')
    expect(pictureFor('Priya')).toBe('preset:initials')
    expect(validAvatar(pictureFor('Priya'))).toBe(true)
    expect(presetArt('initials')).toBeNull()
  })
})
