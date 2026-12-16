import { defineConfig } from '@playwright/test'

const PORT = 5183

// Uses the installed Chrome (no browser download). Starts the Vite dev server and stops it afterwards.
export default defineConfig({
  testDir: 'e2e',
  timeout: 120_000,
  reporter: 'list',
  use: { channel: 'chrome', baseURL: `http://localhost:${PORT}` },
  webServer: {
    command: `npx vite --port ${PORT} --strictPort`,
    url: `http://localhost:${PORT}/e2e/relay-check.html`,
    reuseExistingServer: false,
    timeout: 60_000,
  },
})
