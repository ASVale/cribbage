import type { Card, DealRecord, GameConfig, GameMode, GameRecord, Mate, SeatInfo } from '../engine/types'
import { GUEST_ID, isFamilyId } from '../ai/family'
import { NO_SKUNKS, readSkunks } from './skunks'
import type { AppData, DailyResult, FamilyProgress, Friend, Settings } from './types'

/**
 * Saved form of AppData: validation of anything read from storage or a backup file, plus the compact
 * encoding for old game records. Everything read here is treated as untrusted.
 */

export const DEFAULT_SETTINGS: Settings = {
  sound: true,
  haptics: true,
  speed: 'normal',
  fourColour: false,
  familyDeck: true,
  shuffle: true,
  board: 'walnut',
  shuffleStyle: 'riffle',
  cutStyle: 'straight',
  cardBack: 'green',
  peg: 'classic',
  festive: true,
  hat: false,
  boater: false,
  cribName: 'crib',
  turn: null,
  lastConfig: { players: 2, target: 121, scoring: 'warn' },
}

export const emptyData = (): AppData => ({
  v: 1,
  profile: null,
  settings: { ...DEFAULT_SETTINGS, lastConfig: { ...DEFAULT_SETTINGS.lastConfig } },
  friends: [],
  records: [],
  daily: {},
  family: { beaten: {}, boss: null },
  skunks: NO_SKUNKS,
  badges: {},
  twelve: {},
})

// ---- Names and avatars

const CONTROL = new RegExp('[\\u0000-\\u001f\\u007f-\\u009f\\u2028\\u2029\\u200e\\u200f\\u202a-\\u202e\\u2066-\\u2069]')
const CONTROL_ALL = new RegExp(CONTROL.source, 'g')
const PRESET = /^preset:[a-z0-9_-]{1,32}$/
const PHOTO = /^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/]+={0,2}$/
export const MAX_PHOTO = 200_000

/** Null when the name is acceptable as a profile name. */
export function nameError(name: string): string | null {
  const t = name.trim()
  const n = [...t].length
  if (n < 2 || n > 16) return 'Use 2 to 16 characters.'
  if (CONTROL.test(t)) return 'That name has characters that cannot be used.'
  return null
}

/** Names of other people: strip control characters, trim and shorten rather than refuse. */
export function cleanName(raw: unknown): string | null {
  if (typeof raw !== 'string') return null
  const t = [...raw.replace(CONTROL_ALL, '').trim()].slice(0, 16).join('').trim()
  return t ? t : null
}

export const validAvatar = (v: unknown): v is string =>
  typeof v === 'string' && (PRESET.test(v) || (v.length <= MAX_PHOTO && PHOTO.test(v)))

const FALLBACK_AVATARS = ['fox', 'owl', 'heart', 'club', 'diamond', 'pegs', 'board', 'fan', 'crown']
/** A stable preset for someone whose photo was not sent. */
export function presetFor(id: string): string {
  let h = 0
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) >>> 0
  return 'preset:' + FALLBACK_AVATARS[h % FALLBACK_AVATARS.length]
}

// ---- Checking helpers

class Bad extends Error {}
function bad(what: string): never { throw new Bad(what) }

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)
function obj(v: unknown, what: string): Record<string, unknown> { return isObj(v) ? v : bad(what) }
function int(v: unknown, lo: number, hi: number, what: string): number {
  return typeof v === 'number' && Number.isInteger(v) && v >= lo && v <= hi ? v : bad(what)
}
function num(v: unknown, lo: number, hi: number, what: string): number {
  return typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi ? v : bad(what)
}
function str(v: unknown, max: number, what: string): string {
  return typeof v === 'string' && v.length >= 1 && v.length <= max ? v : bad(what)
}
function bool(v: unknown, what: string): boolean { return typeof v === 'boolean' ? v : bad(what) }
function oneOf<T extends string | number>(v: unknown, options: readonly T[], what: string): T {
  return (options as readonly unknown[]).includes(v) ? (v as T) : bad(what)
}
function list(v: unknown, max: number, what: string): unknown[] { return Array.isArray(v) && v.length <= max ? v : bad(what) }
const ints = (v: unknown, n: number, lo: number, hi: number, what: string) => {
  const a = list(v, n, what)
  if (a.length !== n) bad(what)
  return a.map(x => int(x, lo, hi, what))
}
const cards = (v: unknown, max: number, what: string): Card[] => list(v, max, what).map(c => int(c, 0, 51, what))
const DATE = /^(\d{4})-(\d{2})-(\d{2})$/
export function validDate(s: unknown): s is string {
  if (typeof s !== 'string') return false
  const m = DATE.exec(s)
  return !!m && +m[2] >= 1 && +m[2] <= 12 && +m[3] >= 1 && +m[3] <= 31
}
const MAX_TIME = 4e12

export const MAX_RECORDS = 5000
export const MAX_FRIENDS = 500
const MAX_DAILY = 5000
const MAX_DEALS = 80
const MAX_TEXT = 500

// ---- Small records

export function readConfig(v: unknown): GameConfig {
  const o = obj(v, 'config')
  return {
    players: oneOf(o.players, [2, 3, 4, 5, 6] as const, 'players'),
    target: oneOf(o.target, [121, 61] as const, 'target'),
    scoring: oneOf(o.scoring, ['warn', 'lost', 'muggins'] as const, 'scoring'),
    ...(o.pairs !== undefined && { pairs: bool(o.pairs, 'pairs') }),
  }
}

export const CARD_BACKS = ['green', 'red', 'blue', 'beans', 'skunk', 'gold', 'mask', 'wrap'] as const satisfies readonly Settings['cardBack'][]
export const SHUFFLE_STYLES = ['riffle', 'overhand', 'wash', 'bridge'] as const satisfies readonly Settings['shuffleStyle'][]
export const CUT_STYLES = ['straight', 'three', 'running', 'swing'] as const satisfies readonly Settings['cutStyle'][]
export const PEG_STYLES = ['classic', 'bean', 'heart', 'star', 'crown', 'cane', 'pudding', 'tree'] as const satisfies readonly Settings['peg'][]

export function readSettings(v: unknown): Settings {
  const o = obj(v, 'settings')
  const d = DEFAULT_SETTINGS
  let turn: Settings['turn'] = null
  if (o.turn !== undefined && o.turn !== null) {
    const t = obj(o.turn, 'turn')
    turn = {
      url: typeof t.url === 'string' && t.url.length <= MAX_TEXT ? t.url : bad('turn'),
      username: typeof t.username === 'string' && t.username.length <= MAX_TEXT ? t.username : bad('turn'),
      credential: typeof t.credential === 'string' && t.credential.length <= MAX_TEXT ? t.credential : bad('turn'),
    }
  }
  return {
    sound: o.sound === undefined ? d.sound : bool(o.sound, 'sound'),
    haptics: o.haptics === undefined ? d.haptics : bool(o.haptics, 'haptics'),
    speed: o.speed === undefined ? d.speed : oneOf(o.speed, ['normal', 'fast'] as const, 'speed'),
    fourColour: o.fourColour === undefined ? d.fourColour : bool(o.fourColour, 'fourColour'),
    familyDeck: o.familyDeck === undefined ? d.familyDeck : bool(o.familyDeck, 'familyDeck'),
    shuffle: o.shuffle === undefined ? d.shuffle : bool(o.shuffle, 'shuffle'),
    shuffleStyle: o.shuffleStyle === undefined ? d.shuffleStyle : oneOf(o.shuffleStyle, SHUFFLE_STYLES, 'shuffleStyle'),
    cutStyle: o.cutStyle === undefined ? d.cutStyle : oneOf(o.cutStyle, CUT_STYLES, 'cutStyle'),
    board: o.board === undefined ? d.board : oneOf(o.board, ['walnut', 'maple', 'cherry', 'slate', 'ocean', 'beans', 'jumper'] as const, 'board'),
    cardBack: o.cardBack === undefined ? d.cardBack : oneOf(o.cardBack, CARD_BACKS, 'cardBack'),
    peg: o.peg === undefined ? d.peg : oneOf(o.peg, PEG_STYLES, 'peg'),
    festive: o.festive === undefined ? d.festive : bool(o.festive, 'festive'),
    hat: o.hat === undefined ? d.hat : bool(o.hat, 'hat'),
    boater: o.boater === undefined ? d.boater : bool(o.boater, 'boater'),
    cribName: o.cribName === undefined ? d.cribName : oneOf(o.cribName, ['crib', 'box'] as const, 'cribName'),
    turn,
    lastConfig: o.lastConfig === undefined ? { ...d.lastConfig } : readConfig(o.lastConfig),
  }
}

export function readPicks(v: unknown): Record<string, [number, number]> {
  const o = obj(v, 'picks')
  const keys = Object.keys(o)
  if (keys.length > MAX_DAILY) bad('picks')
  const out: Record<string, [number, number]> = {}
  for (const k of keys) {
    if (!validDate(k)) bad('picks')
    const p = list(o[k], 2, 'picks')
    if (p.length !== 2) bad('picks')
    out[k] = [int(p[0], 0, 51, 'picks'), int(p[1], 0, 51, 'picks')]
  }
  return out
}

function readFriend(v: unknown): Friend {
  const o = obj(v, 'friend')
  return {
    id: str(o.id, 64, 'friend id'),
    name: cleanName(o.name) ?? bad('friend name'),
    avatar: validAvatar(o.avatar) ? o.avatar : bad('friend avatar'),
    addedAt: int(o.addedAt, 0, MAX_TIME, 'addedAt'),
    daily: o.daily === undefined ? {} : readPicks(o.daily),
  }
}

function readDaily(v: unknown, key: string): DailyResult {
  const o = obj(v, 'daily')
  if (o.date !== key) bad('daily date')
  return {
    date: key,
    thrown: [int(list(o.thrown, 2, 'thrown')[0], 0, 51, 'thrown'), int(list(o.thrown, 2, 'thrown')[1], 0, 51, 'thrown')],
    rank: int(o.rank, 1, 15, 'rank'),
    loss: num(o.loss, 0, 100, 'loss'),
    playedOut: o.playedOut === null || o.playedOut === undefined ? null : oneOf(o.playedOut, ['won', 'lost'] as const, 'playedOut'),
    ...(o.playedOn !== undefined && { playedOn: validDate(o.playedOn) ? o.playedOn : bad('playedOn') }),
  }
}

// ---- Game records

type Photos = Record<string, string>

const pair = (v: unknown, what: string): { available: number; taken: number } => {
  const a = list(v, 2, what)
  if (a.length !== 2) bad(what)
  const available = int(a[0], 0, 29, what), taken = int(a[1], 0, 29, what)
  if (taken > available) bad(what)
  return { available, taken }
}
const pairOrNull = (v: unknown, what: string) => (v === null ? null : pair(v, what))
const obj2pair = (v: unknown, what: string) => {
  if (v === null) return null
  const o = obj(v, what)
  return pair([o.available, o.taken], what)
}
const cardOrNull = (v: unknown, what: string): Card | null => (v === null ? null : int(v, 0, 51, what))

function readDeal(v: unknown, n: number): DealRecord {
  const o = obj(v, 'deal')
  const seatLists = (x: unknown, max: number) => {
    const a = list(x, n, 'deal')
    if (a.length !== n) bad('deal')
    return a.map(c => cards(c, max, 'deal'))
  }
  const hands = list(o.hands, n, 'hands')
  if (hands.length !== n) bad('hands')
  return {
    dealer: int(o.dealer, 0, n - 1, 'dealer'),
    dealt: seatLists(o.dealt, 6),
    thrown: seatLists(o.thrown, 2),
    cribExtra: cardOrNull(o.cribExtra ?? null, 'cribExtra'),
    starter: cardOrNull(o.starter ?? null, 'starter'),
    pegged: ints(o.pegged, n, 0, 121, 'pegged'),
    pegMissed: ints(o.pegMissed, n, 0, 121, 'pegMissed'),
    heels: bool(o.heels, 'heels'),
    hands: hands.map(h => obj2pair(h, 'hands')),
    crib: obj2pair(o.crib ?? null, 'crib'),
    muggins: ints(o.muggins, n, 0, 121, 'muggins'),
    ...(o.mugginsFrom !== undefined && { mugginsFrom: ints(o.mugginsFrom, n, 0, 121, 'mugginsFrom') }),
    scoresAfter: list(o.scoresAfter, n, 'scoresAfter').map(s => int(s, 0, 400, 'scoresAfter')),
  }
}

/** [dealer, cribExtra, starter, heels, mineDealt, mineThrown, pegged, pegMissed, hands, crib, muggins, mugginsFrom?] */
function readCompactDeal(v: unknown, n: number, my: number): DealRecord {
  const a = list(v, 12, 'deal')
  if (a.length < 11) bad('deal')
  const hands = list(a[8], n, 'hands')
  if (hands.length !== n) bad('hands')
  const dealt = [] as Card[][], thrown = [] as Card[][]
  for (let i = 0; i < n; i++) {
    dealt.push(i === my ? cards(a[4], 6, 'deal') : [])
    thrown.push(i === my ? cards(a[5], 2, 'deal') : [])
  }
  return {
    dealer: int(a[0], 0, n - 1, 'dealer'),
    dealt,
    thrown,
    cribExtra: a[1] === -1 ? null : int(a[1], 0, 51, 'cribExtra'),
    starter: a[2] === -1 ? null : int(a[2], 0, 51, 'starter'),
    pegged: ints(a[6], n, 0, 121, 'pegged'),
    pegMissed: ints(a[7], n, 0, 121, 'pegMissed'),
    heels: a[3] === 1 ? true : a[3] === 0 ? false : bad('heels'),
    hands: hands.map(h => pairOrNull(h, 'hands')),
    crib: pairOrNull(a[9], 'crib'),
    muggins: ints(a[10], n, 0, 121, 'muggins'),
    ...(a.length === 12 && { mugginsFrom: ints(a[11], n, 0, 121, 'mugginsFrom') }),
    scoresAfter: [],
  }
}

const compacted = new WeakSet<GameRecord>()

function readPerson(s: unknown, photos: Photos): Mate {
  const o = obj(s, 'seat')
  let avatar = o.avatar
  if (typeof avatar === 'string' && avatar.startsWith('@')) {
    avatar = Object.prototype.hasOwnProperty.call(photos, avatar.slice(1)) ? photos[avatar.slice(1)] : bad('avatar ref')
  }
  const person: Mate = {
    id: str(o.id, 64, 'seat id'),
    name: cleanName(o.name) ?? bad('seat name'),
    avatar: validAvatar(avatar) ? avatar : bad('seat avatar'),
    kind: oneOf(o.kind, ['human', 'bot'] as const, 'seat kind'),
  }
  if (person.kind === 'bot' && o.botLevel !== undefined) person.botLevel = oneOf(o.botLevel, ['easy', 'medium', 'hard'] as const, 'botLevel')
  return person
}

/** Two to six seats. A seat may carry a `mate` (a second person on the same hand): a person, never with a mate of their own. */
function readSeats(v: unknown, photos: Photos): SeatInfo[] {
  const a = list(v, 6, 'seats')
  if (a.length < 2) bad('seats')
  return a.map(s => {
    const seat: SeatInfo = readPerson(s, photos)
    const m = (s as Record<string, unknown>).mate
    if (m !== undefined) {
      if (isObj(m) && m.mate !== undefined) bad('mate')
      seat.mate = readPerson(m, photos)
    }
    return seat
  })
}

/** Reads a full record (as the engine makes it) or a compact one (z: 1) from storage or a backup. */
export function readRecord(v: unknown, photos: Photos = {}): GameRecord {
  const o = obj(v, 'record')
  const seats = readSeats(o.seats, photos)
  const n = seats.length
  const config = readConfig(o.config)
  if (config.players !== n) bad('players')
  if (config.pairs && n !== 4 && n !== 6) bad('pairs')
  const mates = seats.filter(x => x.mate).length
  if (mates > 0 && (n !== 3 || config.pairs || mates > 2)) bad('mate')
  const mySeat = int(o.mySeat, 0, n - 1, 'mySeat')
  const isCompact = o.z === 1
  const raw = isCompact ? o.deals : o.history
  const history = list(raw, MAX_DEALS, 'history').map(d => (isCompact ? readCompactDeal(d, n, mySeat) : readDeal(d, n)))
  const startedAt = int(o.startedAt, 0, MAX_TIME, 'startedAt')
  const record: GameRecord = {
    id: str(o.id, 64, 'id'),
    mode: oneOf(o.mode, ['online', 'local', 'bot', 'daily'] as const satisfies readonly GameMode[], 'mode'),
    startedAt,
    endedAt: int(o.endedAt, startedAt, MAX_TIME, 'endedAt'),
    config,
    seats,
    mySeat,
    scores: ints(o.scores, n, 0, 400, 'scores'),
    winner: int(o.winner, 0, n - 1, 'winner'),
    skunks: ints(o.skunks, n, 0, 2, 'skunks') as (0 | 1 | 2)[],
    history,
  }
  if (isCompact) compacted.add(record)
  return record
}

/**
 * Drops what no statistic uses: other seats' cards, the final scores after each deal. Idempotent.
 * Kept: my cards (the discard analysis needs them), dealer, points available and taken, pegging, heels, muggins.
 */
export function compactRecord(r: GameRecord): GameRecord {
  if (compacted.has(r)) return r
  const my = r.mySeat
  const out: GameRecord = {
    ...r,
    history: r.history.map(d => ({
      ...d,
      dealt: d.dealt.map((c, i) => (i === my ? c : [])),
      thrown: d.thrown.map((c, i) => (i === my ? c : [])),
      scoresAfter: [],
    })),
  }
  compacted.add(out)
  return out
}

export const isCompacted = (r: GameRecord) => compacted.has(r)

// ---- Writing

const hashMemo = new Map<string, string>()
/** Short key for a photo so it is stored once however many records use it. */
function photoKey(data: string): string {
  const known = hashMemo.get(data)
  if (known) return known
  let a = 0x811c9dc5, b = 0x9747b28c
  for (let i = 0; i < data.length; i++) {
    const c = data.charCodeAt(i)
    a = Math.imul(a ^ c, 16777619)
    b = Math.imul(b ^ c, 0x85ebca6b) + i | 0
  }
  const key = (a >>> 0).toString(36) + (b >>> 0).toString(36)
  if (hashMemo.size > 200) hashMemo.clear()
  hashMemo.set(data, key)
  return key
}

interface Encoded { json: string; photos: Photos }
const encodedCache = new WeakMap<GameRecord, Encoded>()
const asPair = (h: { available: number; taken: number } | null) => (h ? [h.available, h.taken] : null)

function encodeRecord(r: GameRecord): Encoded {
  const cached = encodedCache.get(r)
  if (cached) return cached
  const photos: Photos = {}
  const shrink = <T extends { avatar: string }>(s: T): T => {
    if (!s.avatar.startsWith('data:')) return s
    const key = photoKey(s.avatar)
    photos[key] = s.avatar
    return { ...s, avatar: '@' + key }
  }
  const seats = r.seats.map(s => {
    const out = shrink(s)
    return s.mate ? { ...out, mate: shrink(s.mate) } : out
  })
  const head = { id: r.id, mode: r.mode, startedAt: r.startedAt, endedAt: r.endedAt, config: r.config, seats, mySeat: r.mySeat, scores: r.scores, winner: r.winner, skunks: r.skunks }
  let body: object
  if (compacted.has(r)) {
    const my = r.mySeat
    body = {
      z: 1,
      ...head,
      deals: r.history.map(d => [
        d.dealer, d.cribExtra ?? -1, d.starter ?? -1, d.heels ? 1 : 0, d.dealt[my] ?? [], d.thrown[my] ?? [],
        d.pegged, d.pegMissed, d.hands.map(asPair), asPair(d.crib), d.muggins, ...(d.mugginsFrom ? [d.mugginsFrom] : []),
      ]),
    }
  } else {
    body = { ...head, history: r.history }
  }
  const e = { json: JSON.stringify(body), photos }
  encodedCache.set(r, e)
  return e
}

/** The text kept in storage and (inside a wrapper) in backup files. */
export function serialize(d: AppData): string {
  const photos: Photos = {}
  const parts: string[] = []
  for (const r of d.records) {
    const e = encodeRecord(r)
    parts.push(e.json)
    Object.assign(photos, e.photos)
  }
  return '{"v":1,"profile":' + JSON.stringify(d.profile) + ',"settings":' + JSON.stringify(d.settings)
    + ',"friends":' + JSON.stringify(d.friends) + ',"daily":' + JSON.stringify(d.daily)
    + (d.google ? ',"google":true' : '')
    + ',"family":' + JSON.stringify(d.family) + ',"skunks":' + JSON.stringify(d.skunks) + ',"badges":' + JSON.stringify(d.badges) + ',"twelve":' + JSON.stringify(d.twelve)
    + ',"avatars":' + JSON.stringify(photos) + ',"records":[' + parts.join(',') + ']}'
}

const when = (v: unknown): number | null => (typeof v === 'number' && Number.isInteger(v) && v >= 0 && v <= MAX_TIME ? v : null)
const plain = (v: unknown): Record<string, unknown> => (typeof v === 'object' && v !== null && !Array.isArray(v) ? v as Record<string, unknown> : {})

/** Progress against the family. Anything that is not understood is left out rather than refused: it is extra, never needed to read the rest. */
export function readFamily(v: unknown): FamilyProgress {
  const o = plain(v)
  const beaten: Record<string, number> = {}
  const from = plain(o.beaten)
  for (const k of Object.keys(from).slice(0, 50)) {
    const at = when(from[k])
    if ((isFamilyId(k) || k === GUEST_ID) && at !== null) beaten[k] = at
  }
  return { beaten, boss: when(o.boss) }
}

/** Twelve days of cribbage. Like badges: extra, so anything not understood is left out. */
export function readTwelve(v: unknown): Record<string, number> {
  const o = plain(v)
  const out: Record<string, number> = {}
  for (const k of Object.keys(o).slice(0, 600)) {
    const at = when(o[k])
    if (/^\d{4}-([1-9]|1[0-2])$/.test(k) && at !== null) out[k] = at
  }
  return out
}

export const MAX_BADGES = 200
export function readBadges(v: unknown): Record<string, number> {
  const o = plain(v)
  const out: Record<string, number> = {}
  for (const k of Object.keys(o).slice(0, MAX_BADGES)) {
    const at = when(o[k])
    if (/^[a-z0-9-]{1,32}$/.test(k) && at !== null) out[k] = at
  }
  return out
}

/** Size in characters of what one record takes in storage, for budgeting. */
export const recordSize = (r: GameRecord) => encodeRecord(r).json.length

// ---- Reading

/**
 * Fully checks the saved form and returns a fresh AppData. Throws Bad (any Error) if anything is wrong.
 * With `lenient` (reading this phone's own storage), a bad friend, daily entry, photo or game record is skipped
 * instead, so one damaged item does not cost everything else. Profile, settings and the overall shape still throw.
 */
export function readData(v: unknown, lenient = false): AppData {
  const each = <T>(read: () => T, keep: (x: T) => void) => {
    let x: T
    try {
      x = read()
    } catch (e) {
      if (lenient) return
      throw e
    }
    keep(x)
  }
  const o = obj(v, 'data')
  if (o.v !== 1) bad('version')
  let profile: AppData['profile'] = null
  if (o.profile !== null && o.profile !== undefined) {
    const p = obj(o.profile, 'profile')
    const name = typeof p.name === 'string' ? p.name.trim() : ''
    if (nameError(name)) bad('profile name')
    profile = { id: str(p.id, 64, 'profile id'), name, avatar: validAvatar(p.avatar) ? p.avatar : bad('profile avatar') }
  }
  const settings = o.settings === undefined ? emptyData().settings : readSettings(o.settings)

  const friends: Friend[] = []
  const seen = new Set<string>()
  for (const f of list(o.friends ?? [], MAX_FRIENDS, 'friends')) {
    each(() => {
      const friend = readFriend(f)
      if (seen.has(friend.id) || friend.id === profile?.id) bad('friend id')
      return friend
    }, friend => {
      seen.add(friend.id)
      friends.push(friend)
    })
  }

  const daily: Record<string, DailyResult> = {}
  const dailyIn = obj(o.daily ?? {}, 'daily')
  const dayKeys = Object.keys(dailyIn)
  if (dayKeys.length > MAX_DAILY) bad('daily')
  for (const k of dayKeys) {
    each(() => (validDate(k) ? readDaily(dailyIn[k], k) : bad('daily key')), r => { daily[k] = r })
  }

  const photoIn = obj(o.avatars ?? {}, 'avatars')
  const photoKeys = Object.keys(photoIn)
  if (photoKeys.length > 2000) bad('avatars')
  const photos: Photos = {}
  for (const k of photoKeys) {
    const val = photoIn[k]
    each(() => (!/^[0-9a-z]{1,24}$/.test(k) || typeof val !== 'string' || !val.startsWith('data:') || !validAvatar(val) ? bad('avatars') : val), x => { photos[k] = x })
  }

  const records: GameRecord[] = []
  const ids = new Set<string>()
  for (const r of list(o.records ?? [], MAX_RECORDS, 'records')) {
    each(() => readRecord(r, photos), rec => {
      if (ids.has(rec.id)) return
      ids.add(rec.id)
      records.push(rec)
    })
  }
  records.sort((a, b) => a.endedAt - b.endedAt)
  const out: AppData = { v: 1, profile, settings, friends, records, daily, family: readFamily(o.family), skunks: readSkunks(o.skunks), badges: readBadges(o.badges), twelve: readTwelve(o.twelve) }
  // Optional and local only; anything other than true (or a missing profile) reads as not set.
  if (o.google === true && profile) out.google = true
  return out
}
