import { useSyncExternalStore } from 'react'
import type { GameRecord, PlayerProfile } from '../engine/types'
import type { DailyPicks } from '../net/types'
import { decodeFriend, encodeFriend } from './friendCode'
import {
  MAX_FRIENDS, MAX_RECORDS, cleanName, compactRecord, emptyData, nameError, presetFor, readData, readPicks,
  readRecord, readSettings, serialize, validAvatar, validDate,
} from './persist'
import type { AppData, DailyResult, Settings } from './types'

/**
 * All saved data lives in memory and under one localStorage key. getData() returns the same object until
 * something changes, and every change makes a new one, so it works with useSyncExternalStore.
 */

export { nameError } from './persist'

const KEY = 'cribbage.data.v1'
const CORRUPT_KEY = KEY + '.corrupt'
/** Newest games keep their whole history (for the review screen); older ones are compacted. See persist.ts. */
export const FULL_RECORDS = 150
/** Last resort when storage is full: keep only this many full histories. */
const EMERGENCY_FULL = 10
const MAX_BACKUP_CHARS = 30_000_000
const BACKUP_FORMAT = 'cribbage-backup'

let data: AppData | null = null
let storageOk = true
const listeners = new Set<() => void>()

function storage(): Storage | null {
  try {
    return globalThis.localStorage ?? null
  } catch {
    return null
  }
}

/** False once a save has failed (storage full or blocked). Data then lives only until the page closes. */
export const isStored = () => storageOk

function compactOld(d: AppData, keep: number): AppData {
  const cut = d.records.length - keep
  if (cut <= 0) return d
  let changed = false
  const records = d.records.map((r, i) => {
    if (i >= cut) return r
    const c = compactRecord(r)
    if (c !== r) changed = true
    return c
  })
  return changed ? { ...d, records } : d
}

function load(): AppData {
  const st = storage()
  if (!st) return emptyData()
  let raw: string | null
  try {
    raw = st.getItem(KEY)
  } catch {
    return emptyData()
  }
  if (raw === null) return emptyData()
  try {
    return compactOld(readData(JSON.parse(raw)), FULL_RECORDS)
  } catch {
    // Keep what was there; the next save replaces the main key.
    try { st.setItem(CORRUPT_KEY, raw) } catch { /* nothing more to do */ }
    return emptyData()
  }
}

/** Writes the current data. Returns false only if storage exists but refused it. */
function persist(): boolean {
  const st = storage()
  if (!st || !data) {
    storageOk = false
    return true
  }
  try {
    st.setItem(KEY, serialize(data))
    storageOk = true
    return true
  } catch {
    data = compactOld(data, EMERGENCY_FULL)
    try {
      st.setItem(KEY, serialize(data))
      storageOk = true
      return true
    } catch {
      storageOk = false
      return false
    }
  }
}

function emit() {
  for (const fn of [...listeners]) fn()
}

function commit(next: AppData) {
  data = next
  persist()
  emit()
}

export function getData(): AppData {
  if (!data) data = load()
  return data
}

export function subscribe(fn: () => void): () => void {
  listeners.add(fn)
  return () => { listeners.delete(fn) }
}

export const useAppData = (): AppData => useSyncExternalStore(subscribe, getData, getData)

/** Reads storage again, e.g. after another tab saved. Unreadable text is ignored here and left alone. */
export function reloadStore() {
  const st = storage()
  let next: AppData | null = null
  try {
    const raw = st?.getItem(KEY)
    if (raw) next = compactOld(readData(JSON.parse(raw)), FULL_RECORDS)
    else if (raw === null) next = emptyData()
  } catch { /* keep what we have */ }
  if (!next) return
  data = next
  emit()
}

if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
  window.addEventListener('storage', e => {
    if (e.key === KEY || e.key === null) reloadStore()
  })
}

// ---- Profile and settings

export function newId(): string {
  const c = globalThis.crypto
  if (c && typeof c.randomUUID === 'function') return c.randomUUID()
  const b = new Uint8Array(16)
  if (c && typeof c.getRandomValues === 'function') c.getRandomValues(b)
  else for (let i = 0; i < 16; i++) b[i] = Math.floor(Math.random() * 256)
  b[6] = (b[6] & 15) | 64
  b[8] = (b[8] & 63) | 128
  const h = Array.from(b, x => x.toString(16).padStart(2, '0')).join('')
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`
}

function askToKeepStorage() {
  try {
    void navigator.storage?.persist?.()?.catch?.(() => undefined)
  } catch { /* not available */ }
}

const PLAYER_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/

/**
 * Creates the id the first time. Throws if the name or avatar is not acceptable (check with nameError first).
 * googleId (derived from a Google sign in, see src/auth) is used only when there is no profile yet; an existing
 * id never changes.
 */
export function saveProfile(p: { name: string; avatar: string; googleId?: string }): PlayerProfile {
  const name = p.name.trim()
  const problem = nameError(name)
  if (problem) throw new Error(problem)
  if (!validAvatar(p.avatar)) throw new Error('That picture cannot be used.')
  if (p.googleId !== undefined && !PLAYER_ID.test(p.googleId)) throw new Error('That player id cannot be used.')
  const d = getData()
  const fromGoogle = !d.profile && p.googleId !== undefined
  const profile = { id: d.profile?.id ?? p.googleId ?? newId(), name, avatar: p.avatar }
  // A friend with this id is this same Google account (added from another phone), so it is dropped.
  commit(fromGoogle ? { ...d, profile, google: true, friends: d.friends.filter(f => f.id !== profile.id) } : { ...d, profile })
  if (!d.profile) askToKeepStorage()
  return profile
}

export function updateSettings(patch: Partial<Settings>) {
  const d = getData()
  let next: Settings
  try {
    next = readSettings({ ...d.settings, ...patch })
  } catch {
    return
  }
  if ((Object.keys(next) as (keyof Settings)[]).every(k => JSON.stringify(next[k]) === JSON.stringify(d.settings[k]))) return
  commit({ ...d, settings: next })
}

// ---- Friends

function cleanProfile(p: PlayerProfile): PlayerProfile | null {
  const name = cleanName(p.name)
  if (!name || typeof p.id !== 'string' || !p.id || p.id.length > 64) return null
  return { id: p.id, name, avatar: validAvatar(p.avatar) ? p.avatar : presetFor(p.id) }
}

export function addFriend(p: PlayerProfile) {
  const c = cleanProfile(p)
  const d = getData()
  if (!c || c.id === d.profile?.id) return
  const old = d.friends.find(f => f.id === c.id)
  if (old) {
    if (old.name === c.name && old.avatar === c.avatar) return
    commit({ ...d, friends: d.friends.map(f => (f === old ? { ...f, name: c.name, avatar: c.avatar } : f)) })
    return
  }
  if (d.friends.length >= MAX_FRIENDS) return
  commit({ ...d, friends: [...d.friends, { ...c, addedAt: Date.now(), daily: {} }] })
}

export function removeFriend(id: string) {
  const d = getData()
  if (!d.friends.some(f => f.id === id)) return
  commit({ ...d, friends: d.friends.filter(f => f.id !== id) })
}

/** Refreshes a friend already added: their name, picture and daily picks. Strangers are ignored. */
export function updatePeer(p: PlayerProfile, daily: DailyPicks) {
  const d = getData()
  const old = d.friends.find(f => f.id === p.id)
  const c = cleanProfile(p)
  if (!old || !c) return
  let picks = old.daily
  try {
    const incoming = readPicks(daily ?? {})
    const merged = { ...old.daily, ...incoming }
    if (JSON.stringify(merged) !== JSON.stringify(old.daily)) picks = merged
  } catch { /* ignore bad picks */ }
  const avatar = validAvatar(p.avatar) ? c.avatar : old.avatar
  if (old.name === c.name && old.avatar === avatar && picks === old.daily) return
  commit({ ...d, friends: d.friends.map(f => (f === old ? { ...f, name: c.name, avatar, daily: picks } : f)) })
}

// ---- Games and daily results

/** Different photos kept across all game records. Photos arrive from other phones, so they are capped. */
export const MAX_RECORD_PHOTOS = 40

/** A seat photo is kept if it is already stored (mine, a friend's, an earlier game's) or there is room for one more. */
function capPhotos(d: AppData, rec: GameRecord): GameRecord {
  const known = new Set<string>()
  if (d.profile?.avatar.startsWith('data:')) known.add(d.profile.avatar)
  for (const f of d.friends) if (f.avatar.startsWith('data:')) known.add(f.avatar)
  const inRecords = new Set<string>()
  for (const x of d.records) for (const s of x.seats) if (s.avatar.startsWith('data:')) inRecords.add(s.avatar)
  let room = MAX_RECORD_PHOTOS - inRecords.size
  const seats = rec.seats.map(s => {
    if (!s.avatar.startsWith('data:') || known.has(s.avatar) || inRecords.has(s.avatar)) return s
    if (room > 0) {
      room--
      inRecords.add(s.avatar)
      return s
    }
    return { ...s, avatar: presetFor(s.id) }
  })
  return seats.every((s, i) => s === rec.seats[i]) ? rec : { ...rec, seats }
}

export function addRecord(r: GameRecord) {
  let rec: GameRecord
  try {
    rec = readRecord(r)
  } catch {
    return
  }
  const d = getData()
  if (d.records.length >= MAX_RECORDS || d.records.some(x => x.id === rec.id)) return
  rec = capPhotos(d, rec)
  let at = d.records.length
  while (at > 0 && d.records[at - 1].endedAt > rec.endedAt) at--
  const records = [...d.records.slice(0, at), rec, ...d.records.slice(at)]
  commit(compactOld({ ...d, records }, FULL_RECORDS))
}

export function deleteRecord(id: string) {
  const d = getData()
  if (!d.records.some(r => r.id === id)) return
  commit({ ...d, records: d.records.filter(r => r.id !== id) })
}

/** The first result for a day stands; a later save may only add how the position was played out. */
export function saveDaily(r: DailyResult) {
  if (!validDate(r.date)) return
  const d = getData()
  const old = d.daily[r.date]
  let next: DailyResult
  if (!old) {
    next = {
      date: r.date,
      thrown: [r.thrown[0], r.thrown[1]],
      rank: Math.min(15, Math.max(1, Math.round(r.rank))),
      loss: Math.max(0, r.loss),
      playedOut: r.playedOut ?? null,
    }
  } else if (old.playedOut === null && r.playedOut) {
    next = { ...old, playedOut: r.playedOut }
  } else return
  commit({ ...d, daily: { ...d.daily, [r.date]: next } })
}

// ---- Backup

export function exportBackup(): string {
  return `{"format":"${BACKUP_FORMAT}","version":1,"exportedAt":${Date.now()},"data":${serialize(getData())}}`
}

export function importBackup(text: string): { ok: true } | { ok: false; error: string } {
  if (typeof text !== 'string' || text.length > MAX_BACKUP_CHARS) return { ok: false, error: 'That file is too large to be a backup.' }
  let next: AppData
  try {
    const file = JSON.parse(text) as unknown
    if (typeof file !== 'object' || file === null || (file as { format?: unknown }).format !== BACKUP_FORMAT) {
      return { ok: false, error: 'This is not a cribbage backup file.' }
    }
    if ((file as { version?: unknown }).version !== 1) return { ok: false, error: 'This backup is from a different version.' }
    next = compactOld(readData((file as { data?: unknown }).data), FULL_RECORDS)
  } catch {
    return { ok: false, error: 'This backup file is damaged or not valid. Nothing was changed.' }
  }
  const before = data
  data = next
  if (!persist()) {
    data = before
    return { ok: false, error: 'There is not enough space on this device. Nothing was changed.' }
  }
  emit()
  return { ok: true }
}

// ---- Friend codes

export const friendCode = (p: PlayerProfile): string => encodeFriend(p)

function codeFromText(text: string): string | null {
  const m = /#\/add\/([^?\s]+)/.exec(text)
  if (!m) return text
  try {
    return decodeURIComponent(m[1])
  } catch {
    return null
  }
}

export function parseFriendCode(text: string): PlayerProfile | null {
  if (typeof text !== 'string' || text.length > 2000) return null
  const code = codeFromText(text)
  return code === null ? null : decodeFriend(code)
}

export function friendUrl(p: PlayerProfile): string {
  let base = 'http://localhost/'
  try {
    base = globalThis.location?.href.split('#')[0] ?? base
  } catch { /* keep default */ }
  return `${base}#/add/${friendCode(p)}`
}

export function friendFromUrl(url: string): PlayerProfile | null {
  if (typeof url !== 'string' || !url.includes('#/add/')) return null
  return parseFriendCode(url)
}
