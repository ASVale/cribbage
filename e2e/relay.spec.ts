import { expect, test, type Page } from '@playwright/test'

/**
 * Proves the real public Nostr relays introduce two separate browsers and that messages flow between them.
 * Needs internet access. Run: npx playwright test e2e/relay.spec.ts
 */

interface RelayState {
  joinedAt: number | null
  peer: string | null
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
  const sockets = await a.evaluate(() => window.relaySockets())
  const failed = Object.entries(sockets).filter(([, s]) => s !== 'open').map(([u, s]) => `${u} ${s}`)
  const report = {
    meetMs,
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
