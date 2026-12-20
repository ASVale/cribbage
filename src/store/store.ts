import { useSyncExternalStore } from 'react'
import type { GameRecord, PlayerProfile } from '../engine/types'
import type { DailyPicks } from '../net/types'
import { decodeFriend, encodeFriend } from './friendCode'
import {
  MAX_FRIENDS, MAX_RECORDS, cleanName, compactRecord, emptyData, isCompacted, nameError, presetFor, readData, readPicks,
  readRecord, readSettings, serialize, validAvatar, validDate,
} from './persist'
import { BOSS_ID, GUEST_ID, LADDER, SKUNKS_ID, beatenIn, type OpponentId } from '../ai/family'
import { today } from './season'
import { withTwelve } from './twelve'
import { withBadges } from './badges'
import { afterGame, SMELLY_GAMES } from './skunks'
import type { AppData, DailyResult, FamilyProgress, Settings } from './types'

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
  if (!st) {
    storageOk = false
    return emptyData()
  }
  let raw: string | null
  try {
    raw = st.getItem(KEY)
  } catch {
    storageOk = false
    return emptyData()
  }
  if (raw === null) return emptyData()
  try {
    return compactOld(readData(JSON.parse(raw), true), FULL_RECORDS)
  } catch {
    // Keep what was there; the next save replaces the main key.
    try { st.setItem(CORRUPT_KEY, raw) } catch { /* nothing more to do */ }
    return emptyData()
  }
}

const isFull = (e: unknown) =>
  e instanceof DOMException && (e.name === 'QuotaExceededError' || e.name === 'NS_ERROR_DOM_QUOTA_REACHED' || e.code === 22)

/**
 * Writes the current data. Returns false only if storage exists but refused it. When storage is full, old games
 * lose their full history first; then, if `trim`, the oldest compacted games are dropped until the rest fits.
 */
function persist(trim = true): boolean {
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
    const before: AppData = compactOld(data, EMERGENCY_FULL)
    let next = before
    for (;;) {
      try {
        st.setItem(KEY, serialize(next))
        data = next
        storageOk = true
        return true
      } catch (e) {
        const old: GameRecord[] = trim && isFull(e) ? next.records.filter(isCompacted) : []
        if (!old.length) break
        const drop = new Set(old.slice(0, Math.ceil(old.length / 10)))
        next = { ...next, records: next.records.filter(r => !drop.has(r)) }
      }
    }
    // Dropping games did not help: keep them all in memory.
    data = before
    storageOk = false
    return false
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
    if (raw) next = compactOld(readData(JSON.parse(raw), true), FULL_RECORDS)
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
  // Only one hat fits: putting one on takes the other off.
  const hats = patch.hat ? { boater: false } : patch.boater ? { hat: false } : {}
  let next: Settings
  try {
    next = readSettings({ ...d.settings, ...patch, ...hats })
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
  for (const x of d.records) for (const s of x.seats) for (const p of s.mate ? [s, s.mate] : [s]) if (p.avatar.startsWith('data:')) inRecords.add(p.avatar)
  let room = MAX_RECORD_PHOTOS - inRecords.size
  const cap = <T extends { id: string; avatar: string }>(s: T): T => {
    if (!s.avatar.startsWith('data:') || known.has(s.avatar) || inRecords.has(s.avatar)) return s
    if (room > 0) {
      room--
      inRecords.add(s.avatar)
      return s
    }
    return { ...s, avatar: presetFor(s.id) }
  }
  const seats = rec.seats.map(s => {
    const out = cap(s)
    const mate = s.mate && cap(s.mate)
    return mate === s.mate ? out : { ...out, mate }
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
  if (d.records.some(x => x.id === rec.id)) return
  let kept = d.records
  if (kept.length >= MAX_RECORDS) {
    // At the limit the oldest compacted game makes room.
    const oldest = kept.find(isCompacted)
    if (!oldest) return
    kept = kept.filter(x => x !== oldest)
  }
  rec = capPhotos({ ...d, records: kept }, rec)
  let at = kept.length
  while (at > 0 && kept[at - 1].endedAt > rec.endedAt) at--
  const records = [...kept.slice(0, at), rec, ...kept.slice(at)]
  const family = withBeaten(d.family, beatenIn(rec), rec.endedAt)
  // Beating Father Christmas for the first time puts his hat on straight away. It can be taken off under Profile.
  const hatWon = family.beaten[GUEST_ID] !== undefined && d.family.beaten[GUEST_ID] === undefined
  // Only the owner's own games count, not one they passed the phone round for.
  const skunks = d.profile && rec.seats[rec.mySeat]?.id === d.profile.id ? afterGame(d.skunks, rec) : d.skunks
  // Anybody who beats Cam and Bert gets a hat. House rule. One hat at a time.
  const boaterWon = skunks.beaten !== null && d.skunks.beaten === null
  const settings = hatWon ? { ...d.settings, hat: true, boater: false } : boaterWon ? { ...d.settings, boater: true, hat: false } : d.settings
  const twelve = withTwelve(d.twelve, records, today())
  commit(withBadges(compactOld({ ...d, settings, records, family, skunks, twelve }, FULL_RECORDS), rec.endedAt))
}

/** Marks opponents as beaten. The first time stands; the last opponent only counts once the family has all been beaten. */
function withBeaten(family: FamilyProgress, ids: OpponentId[], at: number): FamilyProgress {
  let next = family
  for (const id of ids) {
    // Cam and Bert are kept on their own (store/skunks.ts).
    if (id === SKUNKS_ID) continue
    if (id === BOSS_ID) {
      if (next.boss === null && bossUnlocked(next)) next = { ...next, boss: at }
    } else if (next.beaten[id] === undefined) next = { ...next, beaten: { ...next.beaten, [id]: at } }
  }
  return next
}

/** The scene in the shop has been watched, or skipped. */
export function skunkSceneSeen() {
  const d = getData()
  if (d.skunks.scene !== null) commit({ ...d, skunks: { ...d.skunks, scene: null } })
}

/** Leaves the shop without beating anybody, and smells for the next few games. Only when they have offered it. */
export function wearItHome() {
  const d = getData()
  if (d.skunks.stunk?.wear) commit({ ...d, skunks: { ...d.skunks, stunk: null, scene: null, smelly: SMELLY_GAMES } })
}

/** True once everyone on the ladder has been beaten: the last opponent can be played. */
export const bossUnlocked = (family: FamilyProgress) => LADDER.every(id => family.beaten[id] !== undefined)

/** Who is next in Play the family: the first on the ladder not beaten yet, then the last opponent, then nobody. */
export function nextRung(family: FamilyProgress): OpponentId | null {
  return LADDER.find(id => family.beaten[id] === undefined) ?? (family.boss === null ? BOSS_ID : null)
}

/** Gives badges already earned by games played before badges existed. Does nothing when there is nothing new. */
export function syncBadges() {
  const d = getData()
  const twelve = withTwelve(d.twelve, d.records, today())
  const next = withBadges(twelve === d.twelve ? d : { ...d, twelve })
  if (next !== d) commit(next)
}

export function deleteRecord(id: string) {
  const d = getData()
  if (!d.records.some(r => r.id === id)) return
  commit({ ...d, records: d.records.filter(r => r.id !== id) })
}

/**
 * The first result for a day stands; a later save may only add how the position was played out.
 * playedOn defaults to today's local date.
 */
export function saveDaily(r: DailyResult) {
  if (!validDate(r.date)) return
  const d = getData()
  const old = d.daily[r.date]
  let next: DailyResult
  if (!old) {
    const now = new Date()
    const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
    next = {
      date: r.date,
      thrown: [r.thrown[0], r.thrown[1]],
      rank: Math.min(15, Math.max(1, Math.round(r.rank))),
      loss: Math.max(0, r.loss),
      playedOut: r.playedOut ?? null,
      playedOn: r.playedOn !== undefined && validDate(r.playedOn) ? r.playedOn : today,
    }
  } else if (old.playedOut === null && r.playedOut) {
    next = { ...old, playedOut: r.playedOut }
  } else return
  commit(withBadges({ ...d, daily: { ...d.daily, [r.date]: next } }))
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
    next = withBadges(compactOld(readData((file as { data?: unknown }).data), FULL_RECORDS))
  } catch {
    return { ok: false, error: 'This backup file is damaged or not valid. Nothing was changed.' }
  }
  const before = data
  data = next
  if (!persist(false)) {
    data = before
    return { ok: false, error: 'There is not enough space on this device. Nothing was changed.' }
  }
  emit()
  return { ok: true }
}

// ---- Data that could not be read

/** Text that could not be read at start, kept aside under its own key. */
export function corruptText(): string | null {
  getData() // loading is what sets it aside
  try {
    return storage()?.getItem(CORRUPT_KEY) ?? null
  } catch {
    return null
  }
}

export function dropCorrupt() {
  try { storage()?.removeItem(CORRUPT_KEY) } catch { /* nothing to remove */ }
  emit()
}

/**
 * Adds what can still be read from the set-aside text: games, friends and daily results not already here, and
 * the profile if there is none. Damaged items are skipped. The set-aside text is removed once this is saved.
 */
export function recoverCorrupt(): { ok: true; added: number } | { ok: false } {
  const raw = corruptText()
  if (raw === null) return { ok: false }
  let old: AppData
  try {
    const v = JSON.parse(raw) as unknown
    if (typeof v !== 'object' || v === null || Array.isArray(v)) return { ok: false }
    try {
      old = readData(v, true)
    } catch {
      // A bad profile or settings should not hide the games.
      old = readData({ ...v, v: 1, profile: null, settings: undefined }, true)
    }
  } catch {
    return { ok: false }
  }
  const d = getData()
  const ids = new Set(d.records.map(r => r.id))
  const newRecords = old.records.filter(r => !ids.has(r.id))
  const room = Math.max(0, MAX_RECORDS - d.records.length)
  const records = [...d.records, ...newRecords.slice(-room)].sort((a, b) => a.endedAt - b.endedAt)
  const friendIds = new Set(d.friends.map(f => f.id))
  const profile = d.profile ?? old.profile
  const newFriends = old.friends.filter(f => !friendIds.has(f.id) && f.id !== profile?.id)
  const friends = [...d.friends, ...newFriends].slice(0, MAX_FRIENDS)
  const daily = { ...old.daily, ...d.daily }
  const added = (records.length - d.records.length) + (friends.length - d.friends.length) + (Object.keys(daily).length - Object.keys(d.daily).length)
  // Progress and badges only ever add up: what either copy has is kept, at its earliest time.
  const first = (a: Record<string, number>, b: Record<string, number>) => {
    const out = { ...a }
    for (const k of Object.keys(b)) out[k] = out[k] === undefined ? b[k] : Math.min(out[k], b[k])
    return out
  }
  const early = (a: number | null, b: number | null) => (a === null ? b : b === null ? a : Math.min(a, b))
  const family: FamilyProgress = {
    beaten: first(d.family.beaten, old.family.beaten),
    boss: early(d.family.boss, old.family.boss),
  }
  commit(withBadges(compactOld({ ...d, profile, records, friends, daily, family, skunks: { ...d.skunks, beaten: early(d.skunks.beaten, old.skunks.beaten), visits: Math.max(d.skunks.visits, old.skunks.visits) }, badges: first(d.badges, old.badges), twelve: first(d.twelve, old.twelve) }, FULL_RECORDS)))
  if (storageOk) dropCorrupt()
  return { ok: true, added }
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
