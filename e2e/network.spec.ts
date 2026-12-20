import { expect, type Browser, type Page } from '@playwright/test'
import { test } from './phones'
import { isOver, step, type Phone } from './driver'

/**
 * A phone loses its network mid game and gets it back, through the real app and the real public relays.
 *
 * What this shows: the game carries on for a guest and for the host after every peer-to-peer connection of that phone
 * is closed and its relay sockets drop, with the browser offline for a while. What it cannot show: a real phone moving
 * from mobile data to Wi-Fi gets a new address and new network paths; here both browsers share one machine and one
 * network, and the connections are closed from inside the page rather than by the network.
 */

/** Test-only: keeps every peer connection and relay socket the page opens, so the test can cut them like a lost network. */
const TRACK = () => {
  const w = window as unknown as { __pcs: RTCPeerConnection[]; __sockets: WebSocket[] }
  w.__pcs = []
  w.__sockets = []
  const PC = window.RTCPeerConnection
  window.RTCPeerConnection = class extends PC {
    constructor(...a: ConstructorParameters<typeof RTCPeerConnection>) {
      super(...a)
      w.__pcs.push(this)
    }
  }
  const WS = window.WebSocket
  window.WebSocket = class extends WS {
    /** Half open, as after an address change: nothing goes out, nothing comes in, and nothing says so. */
    dead = false
    constructor(...a: ConstructorParameters<typeof WebSocket>) {
      super(...a)
      w.__sockets.push(this)
    }
    send(data: Parameters<WebSocket['send']>[0]) {
      if (!this.dead) super.send(data)
    }
    set onmessage(fn: WebSocket['onmessage']) {
      super.onmessage = fn && (e => { if (!this.dead) fn.call(this, e) })
    }
    get onmessage() {
      return super.onmessage
    }
  }
}

/** Like newPhone in driver.ts, with the tracking above installed before the app loads. */
async function trackedPhone(browser: Browser, name: string, url: string, avatar: string): Promise<Phone> {
  const context = await browser.newContext({ viewport: { width: 393, height: 852 }, hasTouch: true, isMobile: true })
  await context.addInitScript(TRACK)
  const page = await context.newPage()
  const phone: Phone = { page, name, errors: [], taps: 0, seen: new Set(), missed: '' }
  page.on('pageerror', e => phone.errors.push(String(e)))
  page.on('console', m => { if (m.type() === 'error' && !/WebSocket|ERR_|Failed to load resource|ICE|RTC/i.test(m.text())) phone.errors.push(m.text()) })
  await page.goto(url)
  await page.locator('input').first().fill(name)
  await page.getByRole('button', { name: avatar, exact: true }).click()
  await page.locator('button[type=submit]').click()
  return phone
}

const pcStates = (page: Page) =>
  page.evaluate(() => (window as unknown as { __pcs: RTCPeerConnection[] }).__pcs.map(pc => pc.connectionState).join(','))

/**
 * Every peer connection and relay socket of the page dies, as when a phone's address changes. `halfOpen`: the sockets
 * stay open but carry nothing, which is what a phone usually sees; otherwise they close.
 */
const cutConnections = (page: Page, halfOpen = false) =>
  page.evaluate(halfOpen => {
    const w = window as unknown as { __pcs: RTCPeerConnection[]; __sockets: (WebSocket & { dead: boolean })[] }
    w.__pcs.forEach(pc => pc.close())
    w.__sockets.forEach(s => { if (halfOpen) s.dead = true; else s.close() })
  }, halfOpen)

/** Host and guest each read the scores from their own screen: mine first, then the other player's. */
async function scores(host: Phone, guest: Phone) {
  const read = (p: Phone) => p.page.evaluate(() => [
    Number(document.querySelector('.me-score')?.textContent),
    Number(document.querySelector('.seat-score')?.textContent),
  ])
  const [h, g] = await Promise.all([read(host), read(guest)])
  return { host: h, guest: [g[1], g[0]] }
}

const dealOf = (host: Phone) =>
  host.page.evaluate(() => JSON.parse(localStorage.getItem('cribbage.net.game') ?? 'null')?.state?.dealNo as number).catch(() => -1)
const banner = (p: Phone) => p.page.locator('.gs-banner', { hasText: 'Reconnecting' })

/** Plays until `done` holds, failing if nothing changes on either screen for 60 s or it takes over `limitMs`. */
async function playUntil(phones: Phone[], done: () => Promise<boolean>, what: string, limitMs = 150_000) {
  let last = '', since = Date.now()
  const t0 = Date.now()
  for (let tick = 0; tick < 4000; tick++) {
    if (await done()) return
    if (Date.now() - t0 > limitMs) throw new Error(`${what}: not done after ${limitMs / 1000} s`)
    const acted = await Promise.all(phones.map(step))
    if ((await Promise.all(phones.map(isOver))).every(Boolean)) return
    const now = (await Promise.all(phones.map(p => p.page.locator('.gs').first().innerText().catch(() => '')))).join('#')
    if (now !== last) { last = now; since = Date.now() }
    else if (Date.now() - since > 60_000) throw new Error(`Stuck for 60 s. Last failed taps:\n${phones.map(p => `${p.name}: ${p.missed}`).join('\n')}`)
    if (!acted.some(Boolean)) await phones[0].page.waitForTimeout(80)
  }
  throw new Error('Did not get there')
}

test('a game survives the guest and then the host losing their network', { tag: '@long' }, async ({ browser, baseURL }) => {
  test.setTimeout(540_000)
  const host = await trackedPhone(browser, 'Hosty', baseURL!, 'Alex')
  await host.page.goto('./#/online')
  await host.page.getByRole('button', { name: 'Create a room' }).click()
  await expect(host.page.locator('.room-code')).toBeVisible({ timeout: 30_000 })
  const code = (await host.page.locator('.room-code').innerText()).replace(/\s/g, '')
  const guest = await trackedPhone(browser, 'Guesty', `${baseURL!.replace(/\/$/, '')}/#join=${code}`, 'Rachel')
  const ready = guest.page.getByRole('button', { name: /ready/i }).first()
  await expect(ready).toBeVisible({ timeout: 40_000 })
  await ready.click()
  const start = host.page.getByRole('button', { name: /^Start (game|with \d players)$/ })
  await expect(start).toBeEnabled({ timeout: 20_000 })
  await start.click()
  const phones = [host, guest]
  await playUntil(phones, async () => (await dealOf(host)) >= 1 && host.taps + guest.taps > 12, 'first deal')

  // Offline for a while, then a new network; last, the host's network changes with no offline or online event at all,
  // as a phone moving from mobile data to Wi-Fi often does.
  for (const [who, other, quiet] of [[guest, host, false], [host, guest, false], [host, guest, true]] as const) {
    const deal = await dealOf(host)
    if (quiet) {
      await cutConnections(who.page, true)
      console.log(`${who.name} switched network without a word`)
    } else {
      const before = await pcStates(who.page)
      await who.page.context().setOffline(true)
      // Does going offline alone end an established peer connection in Chrome? Logged, not assumed.
      await who.page.waitForTimeout(6_000)
      console.log(`${who.name} offline 6 s: peer connections ${before} -> ${await pcStates(who.page)}; other side ${await pcStates(other.page)}`)
      // A new network means a new address: every connection made on the old one is dead.
      await cutConnections(who.page)
      await who.page.waitForTimeout(4_000)
      await who.page.context().setOffline(false)
    }
    const t0 = Date.now()
    const guestBanner = await banner(guest).isVisible()
    // Play on to the next deal; it can only get there through the host.
    const phase = `${who.name} ${quiet ? 'switched network silently' : 'went offline'}`
    await playUntil(phones, async () => (await dealOf(host)) > deal && !(await banner(guest).isVisible()), phase)
    console.log(`${who.name} back: next deal after ${Date.now() - t0} ms (guest showed Reconnecting: ${guestBanner})`)
    await expect.poll(async () => { const s = await scores(host, guest); return JSON.stringify(s.guest) === JSON.stringify(s.host) }, { timeout: 20_000 }).toBe(true)
    console.log(`scores in step after ${who.name}: ${JSON.stringify(await scores(host, guest))}`)
  }
  for (const p of phones) expect(p.errors, `${p.name} console`).toEqual([])
})
