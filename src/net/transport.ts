import { joinRoom } from 'trystero'
import type { JsonValue, TurnServerConfig } from 'trystero'
import type { Settings } from '../store/types'
import type { Transport, WireMessage } from './types'

export const APP_ID = 'cribbage-asvale-p2p'
/** Largest message accepted from a peer. A finished game's view with full history and two photo avatars fits well inside. */
export const MAX_RECEIVE_BYTES = 512 * 1024

/** Opens a transport for a named room ('game:BCDFG', 'inbox:<player id>'). Tests pass an in-memory one instead. */
export type Connect = (room: string, turn: Settings['turn']) => Transport

/** Room id and password both come from the room name, so anyone with the code can join and relays only see hashes. */
export const roomKeys = (room: string) => ({ id: `crib-${room}`, password: `cribbage/${room}/p2p` })

const randomId = () => Array.from(crypto.getRandomValues(new Uint8Array(8)), b => b.toString(16).padStart(2, '0')).join('')

/**
 * Transport over Trystero's Nostr strategy. Default STUN servers are kept; a TURN server from settings is added after them.
 * identity 'local' gives each device a persistent signed userId (key pair in IndexedDB) that peers verify on connecting.
 */
export const trysteroConnect: Connect = (room, turn) => {
  const keys = roomKeys(room)
  const turnConfig: TurnServerConfig[] | undefined = turn?.url
    ? [{ urls: turn.url, username: turn.username || undefined, credential: turn.credential || undefined }]
    : undefined
  const r = joinRoom(
    { appId: APP_ID, password: keys.password, identity: 'local', maxReceiveBytes: MAX_RECEIVE_BYTES, ...(turnConfig ? { turnConfig } : {}) },
    keys.id,
  )
  const channel = r.makeAction<JsonValue>('m')
  const blocked: (() => void)[] = []
  let closed = false

  r.onError(e => {
    if (e.code === 'peer-connect-failed') blocked.forEach(h => h())
  })

  return {
    selfId: randomId(),
    send(message, peerId) {
      if (closed) return
      channel.send(message as unknown as JsonValue, peerId ? { target: peerId } : undefined).catch(() => {})
    },
    onMessage(handler) {
      channel.onMessage((data, ctx) => {
        if (!closed) handler(data as unknown as WireMessage, ctx.peerId, ctx.userId)
      })
    },
    onPeerJoin(handler) {
      r.onPeerJoin(ctx => {
        if (!closed) handler(ctx.peerId, ctx.userId)
      })
    },
    onPeerLeave(handler) {
      r.onPeerLeave(ctx => {
        if (!closed) handler(ctx.peerId)
      })
    },
    onBlocked(handler) {
      blocked.push(handler)
    },
    close() {
      if (closed) return
      closed = true
      r.leave().catch(() => {})
    },
  }
}
