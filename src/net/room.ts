import { joinRoom } from 'trystero'
import type { JsonValue, TurnServerConfig } from 'trystero'
import { APP_ID, MAX_RECEIVE_BYTES, roomKeys, type Connect } from './transport'
import type { WireMessage } from './types'

/** Loaded on its own by transport.ts: the peer-to-peer library is as large as the rest of the app's own code. */

const randomId = () => Array.from(crypto.getRandomValues(new Uint8Array(8)), b => b.toString(16).padStart(2, '0')).join('')

/**
 * Transport over Trystero's Nostr strategy. Default STUN servers are kept; a TURN server from settings is added after them.
 * identity 'local' gives each device a persistent signed userId (key pair in IndexedDB) that peers verify on connecting.
 */
export const openRoom: Connect = (room, turn) => {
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
