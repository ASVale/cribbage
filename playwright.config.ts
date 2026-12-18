import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { defineConfig } from '@playwright/test'

// Uses the installed Chrome (no browser download).
// BASE_URL tests an address that is already running, for example the published site or `vite preview`.
// Otherwise the Vite dev server is started on PORT (default 5183) and stopped afterwards.
const PORT = Number(process.env.PORT ?? 5183)
const BASE = process.env.BASE_URL

export default defineConfig({
  testDir: 'e2e',
  timeout: 120_000,
  workers: 1,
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
