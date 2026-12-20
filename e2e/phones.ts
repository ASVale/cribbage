import { test as base } from '@playwright/test'

/**
 * The same `test` as Playwright's, which also closes every phone a test opened for itself. Otherwise they stay open,
 * with their games and rooms still going, until the whole run ends, and slow down every test after them.
 */
export const test = base.extend<{ closePhones: void }>({
  closePhones: [async ({ browser }, use) => {
    await use()
    await Promise.all(browser.contexts().map(c => c.close().catch(() => {})))
  }, { auto: true }],
})
