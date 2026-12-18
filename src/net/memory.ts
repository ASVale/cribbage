import type { Connect } from './transport'
import type { Transport, WireMessage } from './types'

/**
 * In-memory network for tests. Every transport in the same room sees the others.
 * Messages go through JSON (like the real wire) after `delay` ms.
 */
export interface MemoryNet {
  /** A transport with a fresh identity each time (like a browser without storage). */
  connect: Connect
  /** Transports of one device: they all share `userId`, as tabs and reloads of one phone do. */
  device(userId: string): Connect
  /** Delivery delay in ms, or a function per message. */
  delay: number | ((m: WireMessage, from: string, to: string) => number)
  /** Return true to lose a message. */
  drop: (m: WireMessage, from: string, to: string) => boolean
  /** Rooms where peers find each other but cannot connect: both sides get onBlocked. */
  blockedRooms: Set<string>
  /** Every delivered message, oldest first. */
  log: { room: string; from: string; to: string; message: WireMessage }[]
  /** Connection lost: others see the peer leave, and it sees them leave. Messages are lost until heal(). */
  cut(id: string): void
  heal(id: string): void
  /** Messages to and from the peer are lost, with no leave events (a frozen phone). */
  silence(id: string, on: boolean): void
  /**
   * The device loses its network, as when a phone moves from mobile data to Wi-Fi. Its open connections go silent for
   * good, with no leave events on either side (their address is gone). Rooms it opens while offline find nobody until
   * it is back online; after that they work as normal.
   */
  offline(userId: string, on: boolean): void
  /** Open transports in a room. */
  peers(room: string): string[]
  /** Send a raw value as if it came from peer `from`; it carries that peer's identity unless `asUser` is given. */
  inject(room: string, from: string, to: string, message: unknown, asUser?: string): void
  /** The identity behind a transport id. */
  userOf(id: string): string | undefined
}

interface Node {
  id: string
  user: string
  room: string
  open: boolean
  message: ((m: WireMessage, from: string, user: string) => void)[]
  join: ((id: string, user: string) => void)[]
  leave: ((id: string) => void)[]
  blocked: (() => void)[]
}

export function memoryNet(): MemoryNet {
  const nodes = new Map<string, Node>()
  const cut = new Set<string>()
  const silent = new Set<string>()
  const offline = new Set<string>()
  let next = 1

  const inRoom = (room: string) => [...nodes.values()].filter(n => n.room === room && n.open)
  const quiet = (n: Node) => silent.has(n.id) || offline.has(n.user)
  const linked = (a: Node, b: Node) => a.open && b.open && !cut.has(a.id) && !cut.has(b.id)
  const later = (fn: () => void, ms = 0) => setTimeout(fn, ms)

  const deliver = (from: Node, to: Node, message: unknown) => {
    const ms = typeof net.delay === 'function' ? net.delay(message as WireMessage, from.id, to.id) : net.delay
    const text = JSON.stringify(message)
    later(() => {
      if (!linked(from, to) || quiet(from) || quiet(to)) return
      const copy = JSON.parse(text)
      net.log.push({ room: to.room, from: from.id, to: to.id, message: copy })
      to.message.forEach(h => h(copy, from.id, from.user))
    }, ms)
  }

  const meet = (a: Node, b: Node) => {
    if (net.blockedRooms.has(a.room)) {
      later(() => {
        a.blocked.forEach(h => h())
        b.blocked.forEach(h => h())
      }, 5)
      return
    }
    later(() => {
      if (!linked(a, b) || offline.has(a.user) || offline.has(b.user)) return
      a.join.forEach(h => h(b.id, b.user))
      b.join.forEach(h => h(a.id, a.user))
    }, 5)
  }

  const part = (a: Node, b: Node) => {
    later(() => {
      if (a.open) a.leave.forEach(h => h(b.id))
      if (b.open) b.leave.forEach(h => h(a.id))
    })
  }

  function open(room: string, user: string): Transport {
    const node: Node = { id: `peer${next++}`, user, room, open: true, message: [], join: [], leave: [], blocked: [] }
    for (const other of inRoom(room)) meet(node, other)
    nodes.set(node.id, node)
    const t: Transport = {
      selfId: node.id,
      send(message: WireMessage, peerId?: string) {
        if (!node.open || cut.has(node.id)) return
        for (const to of inRoom(room)) {
          if (to === node || (peerId && to.id !== peerId) || cut.has(to.id)) continue
          if (net.drop(message, node.id, to.id)) continue
          deliver(node, to, message)
        }
      },
      onMessage: h => void node.message.push(h),
      onPeerJoin: h => void node.join.push(h),
      onPeerLeave: h => void node.leave.push(h),
      onBlocked: h => void node.blocked.push(h),
      close() {
        if (!node.open) return
        const others = inRoom(room).filter(n => n !== node && !cut.has(n.id) && !cut.has(node.id))
        node.open = false
        for (const o of others) later(() => o.open && o.leave.forEach(h => h(node.id)))
      },
    }
    return t
  }

  const net: MemoryNet = {
    delay: 1,
    drop: () => false,
    blockedRooms: new Set(),
    log: [],
    connect: room => open(room, `user${next}`),
    device: user => room => open(room, user),
    userOf: id => nodes.get(id)?.user,
    cut(id) {
      const node = nodes.get(id)
      if (!node || cut.has(id)) return
      for (const o of inRoom(node.room)) if (o !== node && !cut.has(o.id)) part(node, o)
      cut.add(id)
    },
    heal(id) {
      const node = nodes.get(id)
      if (!node || !cut.delete(id)) return
      for (const o of inRoom(node.room)) if (o !== node && !cut.has(o.id)) meet(node, o)
    },
    silence(id, on) {
      if (on) silent.add(id)
      else silent.delete(id)
    },
    offline(user, on) {
      const mine = [...nodes.values()].filter(n => n.user === user && n.open)
      if (on) {
        offline.add(user)
        mine.forEach(n => silent.add(n.id))
        return
      }
      if (!offline.delete(user)) return
      for (const n of mine) {
        if (silent.has(n.id) || cut.has(n.id)) continue
        for (const o of inRoom(n.room)) if (o !== n && !cut.has(o.id) && !quiet(o)) meet(n, o)
      }
    },
    peers: room => inRoom(room).map(n => n.id),
    inject(room, from, to, message, asUser) {
      const target = nodes.get(to)
      if (!target || target.room !== room || !target.open) return
      const text = JSON.stringify(message)
      const user = asUser ?? nodes.get(from)?.user ?? 'nobody'
      later(() => target.message.forEach(h => h(text === undefined ? undefined : JSON.parse(text), from, user)))
    },
  }
  return net
}
