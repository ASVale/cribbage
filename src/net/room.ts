import { joinRoom } from 'trystero'
import type { JsonValue, TurnServerConfig } from 'trystero'
import { APP_ID, MAX_RECEIVE_BYTES, openLater, roomKeys, type Connect } from './transport'
import type { WireMessage } from './types'

/** Loaded on its own by transport.ts: the peer-to-peer library is as large as the rest of the app's own code. */

const randomId = () => Array.from(crypto.getRandomValues(new Uint8Array(8)), b => b.toString(16).padStart(2, '0')).join('')

/**
 * Rooms this page is still leaving. Trystero keeps one room per id in a page, so joining again before the leave has
 * finished hands back the room that is going, and the new session dies with it.
 */
const leaving = new Map<string, Promise<void>>()

/** Opens a room, after any earlier leave of the same room by this page has finished. */
export const openRoom: Connect = (room, turn) => {
  const wait = leaving.get(roomKeys(room).id)
  return wait ? openLater(room, turn, () => wait.then(() => ({ openRoom: joinNow }))) : joinNow(room, turn)
}

/**
 * Transport over Trystero's Nostr strategy. Default STUN servers are kept; a TURN server from settings is added after them.
 * identity 'local' gives each device a persistent signed userId (key pair in IndexedDB) that peers verify on connecting.
 */
const joinNow: Connect = (room, turn) => {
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
      const done: Promise<void> = r.leave().catch(() => {}).then(() => {
        if (leaving.get(keys.id) === done) leaving.delete(keys.id)
      })
      leaving.set(keys.id, done)
    },
  }
}
