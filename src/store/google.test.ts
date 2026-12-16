// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest'
import { addFriend, exportBackup, friendCode, getData, importBackup, parseFriendCode, reloadStore, saveProfile } from './store'

const KEY = 'cribbage.data.v1'
const GID = '538ea3ec-2812-4435-a1f2-275d0cd38f60'

beforeEach(() => {
  localStorage.clear()
  reloadStore()
})

describe('profile from a Google sign in', () => {
  it('uses the derived id for a new profile and remembers it came from Google', () => {
    const p = saveProfile({ name: 'Zoë', avatar: 'preset:owl', googleId: GID })
    expect(p).toEqual({ id: GID, name: 'Zoë', avatar: 'preset:owl' })
    expect(getData().google).toBe(true)
    reloadStore()
    expect(getData().profile?.id).toBe(GID)
    expect(getData().google).toBe(true)
  })

  it('never changes the id of an existing profile', () => {
    const a = saveProfile({ name: 'Sam', avatar: 'preset:owl' })
    const b = saveProfile({ name: 'Sam', avatar: 'preset:fox', googleId: GID })
    expect(b.id).toBe(a.id)
    expect(getData().google).toBeUndefined()
  })

  it('keeps the flag when the profile is edited later', () => {
    saveProfile({ name: 'Zoë', avatar: 'preset:owl', googleId: GID })
    saveProfile({ name: 'Zed', avatar: 'preset:fox' })
    expect(getData().profile?.id).toBe(GID)
    expect(getData().google).toBe(true)
  })

  it('refuses an id that is not in the player id format', () => {
    expect(() => saveProfile({ name: 'Sam', avatar: 'preset:owl', googleId: '109876543210' })).toThrow()
    expect(() => saveProfile({ name: 'Sam', avatar: 'preset:owl', googleId: GID.toUpperCase() })).toThrow()
    expect(getData().profile).toBeNull()
  })

  it('a normal profile has no flag, and old saved data without it still loads', () => {
    saveProfile({ name: 'Sam', avatar: 'preset:owl' })
    expect(getData().google).toBeUndefined()
    expect(localStorage.getItem(KEY)).not.toContain('google')
    const saved = JSON.parse(localStorage.getItem(KEY)!)
    saved.google = 'yes'
    localStorage.setItem(KEY, JSON.stringify(saved))
    reloadStore()
    expect(getData().profile?.name).toBe('Sam')
    expect(getData().google).toBeUndefined()
  })

  it('keeps the flag through backup and restore', () => {
    saveProfile({ name: 'Zoë', avatar: 'preset:owl', googleId: GID })
    const backup = exportBackup()
    localStorage.clear()
    reloadStore()
    expect(getData().google).toBeUndefined()
    expect(importBackup(backup)).toEqual({ ok: true })
    expect(getData().google).toBe(true)
    expect(getData().profile?.id).toBe(GID)
  })

  it('the derived id works in friend codes and is not in what friends receive', () => {
    const p = saveProfile({ name: 'Zoë', avatar: 'preset:owl', googleId: GID })
    expect(Object.keys(p).sort()).toEqual(['avatar', 'id', 'name'])
    expect(parseFriendCode(friendCode(p))).toMatchObject({ id: GID, name: 'Zoë' })
  })

  it('a friend with the same id (my other phone) is dropped, so the data stays valid', () => {
    addFriend({ id: GID, name: 'Twin', avatar: 'preset:owl' })
    addFriend({ id: 'other', name: 'Kim', avatar: 'preset:owl' })
    saveProfile({ name: 'Zoë', avatar: 'preset:owl', googleId: GID })
    expect(getData().friends.map(f => f.id)).toEqual(['other'])
    reloadStore()
    expect(getData().profile?.id).toBe(GID)
  })
})
