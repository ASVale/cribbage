import { expect } from '@playwright/test'
import { test } from './phones'
import { newPhone } from './driver'

// For a built copy or the published site: BASE_URL=https://asvale.github.io/cribbage/ npx playwright test e2e/live.spec.ts
test.skip(!process.env.BASE_URL, 'Needs a built copy: set BASE_URL')

test('installs, opens offline and keeps the player', async ({ browser, baseURL }) => {
  const p = await newPhone(browser, 'Offline', baseURL!)
  await expect(p.page.getByText('Play the computer')).toBeVisible()
  const manifest = await p.page.evaluate(async () => {
    const href = document.querySelector<HTMLLinkElement>('link[rel=manifest]')!.href
    const m = await (await fetch(href)).json()
    const icons = await Promise.all(m.icons.map(async (i: { src: string }) => (await fetch(new URL(i.src, href))).status))
    return { display: m.display, start: new URL(m.start_url ?? '.', href).href, icons }
  })
  expect(manifest).toMatchObject({ display: 'standalone', icons: [200, 200, 200] })
  expect(manifest.start.startsWith(baseURL!)).toBe(true)
  await p.page.evaluate(() => navigator.serviceWorker.ready.then(() => true))
  await p.page.reload()
  await p.page.waitForFunction(() => !!navigator.serviceWorker.controller)
  await p.page.context().setOffline(true)
  await p.page.reload()
  await p.page.getByText('Play the computer').click()
  await p.page.getByRole('button', { name: 'Start game' }).click()
  await expect(p.page.locator('.gs').first()).toBeVisible()
  expect(p.errors).toEqual([])
})
