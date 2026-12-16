import type { GameConfig, PlayerProfile } from '../engine/types'
import type { Settings } from '../store/types'
import { normalizeCode } from './codes'
import type { NetDeps } from './session'
import { trysteroConnect, type Connect } from './transport'
import type { Transport } from './types'
import { cleanProfile, isObj, sizeOf } from './validate'

export interface Invite {
  from: PlayerProfile
  code: string
  players: 2 | 3
  target: 121 | 61
  reply: (accepted: boolean) => void
}

/** Each player has an inbox room derived from their id. Friends knock there with a room code. */
export const inboxRoom = (playerId: string) => `inbox:${playerId}`

const PER_PEER_MS = 5_000
const PER_MINUTE = 6
const MAX_INVITE_BYTES = 60_000
const MAX_SENT_AVATAR = 40_000

interface Inbox {
  sync(): void
}
const inboxes = new Set<Inbox>()
let games = 0

/** Sessions call this so open inboxes close during online games (battery, relay load) and reopen after. */
export function setInGame(on: boolean) {
  games = Math.max(0, games + (on ? 1 : -1))
  inboxes.forEach(i => i.sync())
}

/**
 * Listens for invitations. Only friends can invite: `friend` looks an id up in the friends list, and the invitation shows
 * the stored name and picture, never what the sender claims.
 */
export function openInbox(
  profile: PlayerProfile,
  turn: Settings['turn'],
  onInvite: (i: Invite) => void,
  opts: { friend: (id: string) => PlayerProfile | null; connect?: Connect },
): () => void {
  const connect = opts.connect ?? trysteroConnect
  let transport: Transport | null = null
  let stopped = false
  const lastFrom = new Map<string, number>()
  let recent: number[] = []

  const handle = (raw: unknown, peerId: string) => {
    if (!isObj(raw) || raw.t !== 'invite' || sizeOf(raw) > MAX_INVITE_BYTES) return
    const claimed = cleanProfile(raw.from)
    const code = typeof raw.code === 'string' ? normalizeCode(raw.code) : null
    const { players, target } = raw
    if (!claimed || claimed.id === profile.id || !code) return
    const known = opts.friend(claimed.id)
    if (!known) return
    const from: PlayerProfile = { id: known.id, name: known.name, avatar: known.avatar }
    if ((players !== 2 && players !== 3) || (target !== 121 && target !== 61)) return

    const now = Date.now()
    recent = recent.filter(t => now - t < 60_000)
    if (now - (lastFrom.get(peerId) ?? -Infinity) < PER_PEER_MS || recent.length >= PER_MINUTE) return
    lastFrom.set(peerId, now)
    recent.push(now)

    const t = transport
    let answered = false
    onInvite({
      from, code, players, target,
      reply(accepted) {
        if (answered || !t || t !== transport) return
        answered = true
        t.send({ t: 'inviteReply', accepted }, peerId)
      },
    })
  }

  const inbox: Inbox = {
    sync() {
      const want = !stopped && games === 0
      if (want && !transport) {
        transport = connect(inboxRoom(profile.id), turn)
        transport.onMessage(handle)
      } else if (!want && transport) {
        transport.close()
        transport = null
      }
    },
  }
  inboxes.add(inbox)
  inbox.sync()

  return () => {
    stopped = true
    inbox.sync()
    inboxes.delete(inbox)
  }
}

export function sendInvite(
  deps: NetDeps,
  friendId: string,
  code: string,
  config: GameConfig,
  timeoutMs = 30_000,
): Promise<'accepted' | 'declined' | 'no-answer'> {
  const connect = deps.connect ?? trysteroConnect
  const { id, name, avatar } = deps.profile
  const from = { id, name, avatar: avatar.length > MAX_SENT_AVATAR ? '' : avatar }

  return new Promise(resolve => {
    const t = connect(inboxRoom(friendId), deps.turn)
    let done = false
    const finish = (r: 'accepted' | 'declined' | 'no-answer') => {
      if (done) return
      done = true
      clearTimeout(timer)
      t.close()
      resolve(r)
    }
    const timer = setTimeout(() => finish('no-answer'), timeoutMs)
    t.onPeerJoin(peer => t.send({ t: 'invite', from, code, players: config.players, target: config.target }, peer))
    t.onMessage(m => {
      if (isObj(m) && m.t === 'inviteReply' && typeof m.accepted === 'boolean') finish(m.accepted ? 'accepted' : 'declined')
    })
  })
}
