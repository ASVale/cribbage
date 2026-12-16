import { expect, test, type Page } from '@playwright/test'

/**
 * Proves the real public Nostr relays introduce two separate browsers and that messages flow between them.
 * Needs internet access. Run: npx playwright test e2e/relay.spec.ts
 */

interface RelayState {
  joinedAt: number | null
  peer: string | null
  users: string[]
  rtts: number[]
  big: number | null
  blocked: boolean
  messages: number
}
declare global {
  interface Window {
    startRelay(room: string): void
    relayState: RelayState
    relayPing(): void
    relayBig(n: number): void
    relayClose(): void
    relaySockets(): Record<string, string>
  }
}

const state = (p: Page) => p.evaluate(() => window.relayState)

test('two browsers meet over the public relays and exchange messages', async ({ browser }) => {
  test.setTimeout(120_000)
  const room = `relaycheck-${Math.random().toString(36).slice(2, 10)}`
  const [ca, cb] = await Promise.all([browser.newContext(), browser.newContext()])
  const [a, b] = await Promise.all([ca.newPage(), cb.newPage()])
  await Promise.all([a.goto('/e2e/relay-check.html'), b.goto('/e2e/relay-check.html')])
  await Promise.all([a.waitForFunction(() => typeof window.startRelay === 'function'), b.waitForFunction(() => typeof window.startRelay === 'function')])

  const started = Date.now()
  await a.evaluate(r => window.startRelay(r), room)
  await b.evaluate(r => window.startRelay(r), room)

  await expect.poll(async () => (await state(a)).joinedAt !== null && (await state(b)).joinedAt !== null, { timeout: 60_000, intervals: [250] }).toBe(true)
  const meetMs = Date.now() - started

  for (let i = 0; i < 5; i++) {
    await a.evaluate(() => window.relayPing())
    await b.evaluate(() => window.relayPing())
    await a.waitForTimeout(200)
  }
  await expect.poll(async () => (await state(a)).rtts.length >= 5 && (await state(b)).rtts.length >= 5, { timeout: 15_000 }).toBe(true)

  // A finished game's view with history is tens of kilobytes; check 200 kB gets through in one piece.
  await a.evaluate(() => window.relayBig(200_000))
  await expect.poll(async () => (await state(b)).big, { timeout: 15_000 }).toBe(200_000)

  const [sa, sb] = await Promise.all([state(a), state(b)])

  // Identities: each side sees one verified userId for the other, they differ, and a reload keeps the same one.
  expect(sa.users).toHaveLength(1)
  expect(sb.users).toHaveLength(1)
  expect(sa.users[0]).not.toBe(sb.users[0])
  const bUser = sa.users[0]
  await a.evaluate(() => window.relayClose())
  await a.reload()
  await a.waitForFunction(() => typeof window.startRelay === 'function')
  const again = Date.now()
  await a.evaluate(r => window.startRelay(r), room)
  await expect.poll(async () => (await state(a)).users.length, { timeout: 60_000, intervals: [250] }).toBeGreaterThan(0)
  const rejoinMs = Date.now() - again
  const sa2 = await state(a)
  expect(sa2.users[0]).toBe(bUser)
  await expect.poll(async () => (await state(b)).users, { timeout: 30_000 }).toEqual([sb.users[0]])
  const sockets = await a.evaluate(() => window.relaySockets())
  const failed = Object.entries(sockets).filter(([, s]) => s !== 'open').map(([u, s]) => `${u} ${s}`)
  const report = {
    meetMs,
    rejoinAfterReloadMs: rejoinMs,
    identityStableAcrossReload: (await state(b)).users.length === 1,
    joinedAfterMs: { a: sa.joinedAt, b: sb.joinedAt },
    rttMs: { a: sa.rtts, b: sb.rtts },
    blocked: sa.blocked || sb.blocked,
    relays: Object.keys(sockets).length,
    relaysNotOpen: failed,
  }
  console.log('RELAY REPORT ' + JSON.stringify(report))
  test.info().annotations.push({ type: 'relay', description: JSON.stringify(report) })

  expect(sa.blocked || sb.blocked).toBe(false)
  await a.evaluate(() => window.relayClose())
  await b.evaluate(() => window.relayClose())
  await Promise.all([ca.close(), cb.close()])
})
