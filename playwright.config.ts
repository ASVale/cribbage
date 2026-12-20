import { cpus, tmpdir } from 'node:os'
import { join } from 'node:path'
import { defineConfig } from '@playwright/test'

// Uses the installed Chrome (no browser download).
// BASE_URL tests an address that is already running, for example the published site or `vite preview`.
// Otherwise the Vite dev server is started on PORT (default 5183) and stopped afterwards.
const PORT = Number(process.env.PORT ?? 5183)
const BASE = process.env.BASE_URL

// Two groups, run side by side.
// `screens`: tests that stay on one computer. Each has its own browser storage, so they run several at a time.
// `rooms`: tests that open online rooms over the public relays. Fewer at a time, so the relays are not flooded.
// How many run at once depends on how busy the computer is when they start: see workersFor. WORKERS and ROOM_WORKERS
// set it by hand; WORKERS=1 is the old one-at-a-time run.
// Many tests wait for something that is on screen for a second or two. When the computer is busy with other things
// they can miss it, so a failed test is run once more; one that then passes is listed as flaky, not hidden.
// A test that plays a whole game is tagged '@long'. `npm run e2e:quick` leaves those out; `npm run e2e` runs all.
const ROOMS = /(online|lobby|network|relay|recovery)\.spec\.ts$/
const WORKERS = Number(process.env.WORKERS ?? (process.env.WORKERS = String(workersFor(idleShare()))))
const ROOM_WORKERS = Math.min(WORKERS, Number(process.env.ROOM_WORKERS ?? 2))

/** The share of the processor nobody is using, 0 to 1, looked at for a second. */
function idleShare(): number {
  const look = () => cpus().reduce((n, c) => ({ idle: n.idle + c.times.idle, all: n.all + Object.values(c.times).reduce((a, b) => a + b, 0) }), { idle: 0, all: 0 })
  const a = look()
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 1000)
  const b = look()
  return (b.idle - a.idle) / Math.max(1, b.all - a.all)
}
/** Five at a time on a quiet computer, one at a time when a game or a video already fills it. */
function workersFor(idle: number): number {
  const n = idle > 0.7 ? 5 : idle > 0.5 ? 3 : idle > 0.3 ? 2 : 1
  console.log(`Computer ${Math.round((1 - idle) * 100)}% busy: ${n} test${n === 1 ? '' : 's'} at a time (WORKERS=n to choose)`)
  return n
}

export default defineConfig({
  testDir: 'e2e',
  timeout: 120_000,
  workers: WORKERS,
  fullyParallel: true,
  retries: Number(process.env.RETRIES ?? 1),
  projects: [
    { name: 'screens', testIgnore: ROOMS },
    { name: 'rooms', testMatch: ROOMS, workers: ROOM_WORKERS },
  ],
  reporter: 'list',
  use: {
    channel: 'chrome', baseURL: BASE ?? `http://localhost:${PORT}`,
    // Every test starts on a summer day, so the Christmas look does not change what they see in December.
    // The Christmas tests set their own date.
    storageState: { cookies: [], origins: [{ origin: new URL(BASE ?? `http://localhost:${PORT}`).origin, localStorage: [{ name: 'cribbage.clock', value: '2026-07-01' }] }] },
  },
  webServer: BASE ? undefined : {
    command: `npx vite --port ${PORT} --strictPort`,
    url: `http://localhost:${PORT}/e2e/relay-check.html`,
    reuseExistingServer: false,
    env: { VITE_CACHE_DIR: join(tmpdir(), 'cribbage-vite') },
    timeout: 60_000,
  },
})
