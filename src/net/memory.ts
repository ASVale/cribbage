import type { Connect } from './transport'
import type { Transport, WireMessage } from './types'

/**
 * In-memory network for tests. Every transport in the same room sees the others.
 * Messages go through JSON (like the real wire) after `delay` ms.
 */
export interface MemoryNet {
  connect: Connect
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
  /** Open transports in a room. */
  peers(room: string): string[]
  /** Send a raw value as if it came from `from` (for hostile-input tests). */
  inject(room: string, from: string, to: string, message: unknown): void
}

interface Node {
  id: string
  room: string
  open: boolean
  message: ((m: WireMessage, from: string) => void)[]
  join: ((id: string) => void)[]
  leave: ((id: string) => void)[]
  blocked: (() => void)[]
}

export function memoryNet(): MemoryNet {
  const nodes = new Map<string, Node>()
  const cut = new Set<string>()
  const silent = new Set<string>()
  let next = 1

  const inRoom = (room: string) => [...nodes.values()].filter(n => n.room === room && n.open)
  const linked = (a: Node, b: Node) => a.open && b.open && !cut.has(a.id) && !cut.has(b.id)
  const later = (fn: () => void, ms = 0) => setTimeout(fn, ms)

  const deliver = (from: Node, to: Node, message: unknown) => {
    const ms = typeof net.delay === 'function' ? net.delay(message as WireMessage, from.id, to.id) : net.delay
    const text = JSON.stringify(message)
    later(() => {
      if (!linked(from, to) || silent.has(from.id) || silent.has(to.id)) return
      const copy = JSON.parse(text)
      net.log.push({ room: to.room, from: from.id, to: to.id, message: copy })
      to.message.forEach(h => h(copy, from.id))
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
      if (!linked(a, b)) return
      a.join.forEach(h => h(b.id))
      b.join.forEach(h => h(a.id))
    }, 5)
  }

  const part = (a: Node, b: Node) => {
    later(() => {
      if (a.open) a.leave.forEach(h => h(b.id))
      if (b.open) b.leave.forEach(h => h(a.id))
    })
  }

  const net: MemoryNet = {
    delay: 1,
    drop: () => false,
    blockedRooms: new Set(),
    log: [],
    connect(room) {
      const node: Node = { id: `peer${next++}`, room, open: true, message: [], join: [], leave: [], blocked: [] }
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
    },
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
    peers: room => inRoom(room).map(n => n.id),
    inject(room, from, to, message) {
      const target = nodes.get(to)
      if (!target || target.room !== room || !target.open) return
      const text = JSON.stringify(message)
      later(() => target.message.forEach(h => h(text === undefined ? undefined : JSON.parse(text), from)))
    },
  }
  return net
}
