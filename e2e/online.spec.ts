import { expect, test } from '@playwright/test'
import { isOver, newPhone, scoresOf, step, type Phone } from './driver'

/** Complete games through the real app and the real public relays, one browser profile per player. */
async function playOnline(phones: Phone[], onTick?: (tick: number) => Promise<void>) {
  let last = '', since = Date.now()
  for (let tick = 0; tick < 6000; tick++) {
    const acted = await Promise.all(phones.map(step))
    if ((await Promise.all(phones.map(isOver))).every(Boolean)) return
    if (process.env.TRACE && tick % 25 === 0) for (const p of phones) {
      const line = await p.page.evaluate(() => {
        const q = (s: string) => document.querySelector<HTMLElement>(s)?.innerText.replace(/\s+/g, ' ') ?? ''
        return [document.querySelector('.gs')?.getAttribute('data-phase'), q('.me-score'), q('.bar-actions'), q('.table-prompt'), q('.count-hint'), q('.gs-banner')].join(' | ')
      }).catch(String)
      console.log(tick, new Date().toISOString().slice(14, 23), p.name, line)
    }
    const now = (await Promise.all(phones.map(p => p.page.locator('.gs').first().innerText().catch(() => '')))).join('#')
    if (now !== last) { last = now; since = Date.now() }
    else if (Date.now() - since > 30_000) {
      for (const p of phones) await p.page.screenshot({ path: test.info().outputPath(`stuck-${p.name}.png`) })
      const moves = await Promise.all(phones.map(p => p.page.evaluate(() => new Promise<string>(done => {
        const out: string[] = []
        const look = () => {
          out.push(['.gs', '.gs-mid', '.gs-hand', '.pile button[data-card]'].map(q => {
            const r = document.querySelector(q)?.getBoundingClientRect()
            return r ? `${r.left.toFixed(1)},${r.top.toFixed(1)} ${r.width.toFixed(1)}x${r.height.toFixed(1)}` : '-'
          }).join(' | '))
          if (out.length < 8) requestAnimationFrame(look); else done(`vis=${document.visibilityState} inner=${innerWidth}x${innerHeight} scale=${visualViewport?.scale}\n` + out.join('\n'))
        }
        look()
      }))))
      console.log(moves.join('\n\n'))
      throw new Error(`Stuck for 30 s. Last failed taps:\n${phones.map(p => `${p.name}: ${p.missed}`).join('\n')}`)
    }
    await onTick?.(tick)
    if (!acted.some(Boolean)) await phones[0].page.waitForTimeout(60)
  }
  throw new Error('The game did not finish')
}

/** A room has a seat for a third player from the start: nothing to set. The host starts with whoever is in. */
async function openRoom(host: Phone) {
  await host.page.goto('./#/online')
  await host.page.getByRole('button', { name: 'Create a room' }).click()
  const code = host.page.locator('.room-code')
  await expect(code).toBeVisible({ timeout: 30_000 })
  const letters = (await code.innerText()).replace(/\s/g, '')
  expect(letters).toMatch(/^[A-Z]{5}$/)
  // Nobody is asked how many will play, and nobody can start alone.
  await expect(host.page.locator('.seat-row.open')).toHaveCount(2)
  await expect(host.page.getByRole('button', { name: 'Start game' })).toBeDisabled()
  await expect(host.page.getByText('3 players', { exact: true })).toHaveCount(0)
  return letters
}

for (const players of [2, 3] as const) {
  test(`${players} players finish an online game, with both a guest and the host reloading`, async ({ browser, baseURL }) => {
    test.setTimeout(600_000)
    const host = await newPhone(browser, 'Hosty', baseURL!, 'Alex')
    const code = await openRoom(host)
    const guests: Phone[] = []
    for (let i = 1; i < players; i++) {
      const t0 = Date.now()
      const g = await newPhone(browser, `Guest${i}`, `${baseURL!.replace(/\/$/, '')}/#join=${code}`, ['Rachel', 'Jack'][i - 1])
      const ready = g.page.getByRole('button', { name: /ready/i }).first()
      await expect(ready).toBeVisible({ timeout: 40_000 })
      console.log(`Guest${i} in the lobby after ${Date.now() - t0} ms`)
      await ready.click()
      guests.push(g)
    }
    const start = host.page.getByRole('button', { name: /^Start (game|with \d players)$/ })
    await expect(start).toBeEnabled({ timeout: 20_000 })
    // With two in, the host may start or wait for a third. With three, the room is full.
    await expect(start).toHaveText(`Start with ${players} players`)
    await expect(host.page.locator('#start-why')).toHaveText(players === 2 ? 'Start now, or wait for a third player.' : 'Everyone is here.')
    await start.click()
    const phones = [host, ...guests]
    const resume = async (p: Phone, what: string) => {
      const t0 = Date.now()
      await p.page.reload()
      const cont = p.page.getByText(/Continue game|Rejoin/i).first()
      await expect(p.page.locator('.gs[data-phase]').or(cont).first()).toBeVisible({ timeout: 60_000 })
      if (await cont.isVisible()) await cont.click()
      await expect(p.page.locator('.gs[data-phase]')).toBeVisible({ timeout: 60_000 })
      console.log(`${what} back in the game after ${Date.now() - t0} ms`)
    }
    let stage = 0
    await playOnline(phones, async tick => {
      if (stage === 0 && tick > 60) { stage = 1; await resume(guests[0], 'Guest') }
      else if (stage === 1 && tick > 140) { stage = 2; await resume(host, 'Host') }
    })
    expect(stage).toBe(2)
    const all = await Promise.all(phones.map(scoresOf))
    console.log('final scores', JSON.stringify(all), 'taps', phones.map(p => p.taps).join('/'), 'phases', [...host.seen].join(','))
    for (const s of all) expect(s).toEqual(all[0])
    expect(Math.max(...all[0])).toBe(121)
    // If a big hand won it, its celebration goes first and the last words follow.
    for (const p of phones) await expect(p.page.locator('.last-words .quip-text').first()).toBeVisible({ timeout: 10_000 })
    const words = await Promise.all(phones.map(p => p.page.locator('.last-words .quip-text').allInnerTexts()))
    console.log('last words', JSON.stringify(words[0]))
    // Everybody at the table is one of the family, so everybody has something to say.
    expect(words[0]).toHaveLength(players)
    for (const w of words) expect(w).toEqual(words[0])
    for (const p of phones) {
      expect(p.errors, `${p.name} console`).toEqual([])
      const records = await p.page.evaluate(() => JSON.parse(localStorage.getItem('cribbage.data.v1') ?? '{}').records?.length)
      expect(records, `${p.name} game saved once`).toBe(1)
    }
  })
}

test('each phone watches the dealer\'s own shuffle, not the one chosen on the phone that is watching', async ({ browser, baseURL }) => {
  test.setTimeout(300_000)
  const base = baseURL!.replace(/\/$/, '')
  /** The shuffle chosen under Looks, set where the phone keeps it. The page is loaded again so the app has it. */
  const choose = async (p: Phone, style: string, url?: string) => {
    await p.page.evaluate(s => {
      const d = JSON.parse(localStorage.getItem('cribbage.data.v1')!)
      localStorage.setItem('cribbage.data.v1', JSON.stringify({ ...d, settings: { ...d.settings, shuffleStyle: s } }))
    }, style)
    if (url) await p.page.goto(url)
    await p.page.reload()
  }
  const host = await newPhone(browser, 'Hosty', baseURL!, 'Simon')
  await choose(host, 'wash')
  const code = await openRoom(host)
  const guest = await newPhone(browser, 'Guest', baseURL!, 'Helena')
  await choose(guest, 'bridge', `${base}/#join=${code}`)
  const ready = guest.page.getByRole('button', { name: /ready/i }).first()
  await expect(ready).toBeVisible({ timeout: 40_000 })
  await ready.click()
  const start = host.page.getByRole('button', { name: /^Start (game|with \d players)$/ })
  await expect(start).toBeEnabled({ timeout: 20_000 })
  await start.click()
  // The deck is shuffled by whoever deals, from the second deal on: play until each phone has watched the other deal.
  const watched = (p: Phone) => [...p.seen].filter(x => x.startsWith('theirShuffle:'))
  const phones = [host, guest]
  for (let i = 0; i < 4000 && !(watched(host).length && watched(guest).length); i++) {
    const acted = await Promise.all(phones.map(step))
    if ((await Promise.all(phones.map(isOver))).some(Boolean)) break
    if (!acted.some(Boolean)) await host.page.waitForTimeout(60)
  }
  expect(watched(host)).toEqual(['theirShuffle:bridge'])
  expect(watched(guest)).toEqual(['theirShuffle:wash'])
  for (const p of phones) expect(p.errors, `${p.name} console`).toEqual([])
})

test('reactions cross to the other phone with the sender\'s face', async ({ browser, baseURL }) => {
  const host = await newPhone(browser, 'Hosty', baseURL!, 'Simon')
  const code = await openRoom(host)
  const guest = await newPhone(browser, 'Guest', `${baseURL!.replace(/\/$/, '')}/#join=${code}`, 'Helena')
  const ready = guest.page.getByRole('button', { name: /ready/i }).first()
  await expect(ready).toBeVisible({ timeout: 40_000 })
  await ready.click()
  const start = host.page.getByRole('button', { name: /^Start (game|with \d players)$/ })
  await expect(start).toBeEnabled({ timeout: 20_000 })
  await start.click()
  // Both phones show the same banter, and it clears by itself.
  const lines = await Promise.all([host, guest].map(async p => {
    await expect(p.page.locator('[data-moment="versus"] .vs-line')).toHaveCount(2, { timeout: 10_000 })
    return p.page.locator('[data-moment="versus"] .vs-line').allInnerTexts()
  }))
  console.log('banter', JSON.stringify(lines))
  expect(lines[0].every(Boolean)).toBe(true)
  expect(lines[1]).toEqual(lines[0])
  for (const p of [host, guest]) await expect(p.page.locator('[data-moment]')).toHaveCount(0, { timeout: 8_000 })
  for (const [from, to, text, id] of [[host, guest, 'Good game', 'gg'], [guest, host, 'Hmm, thinking', 'thinking']] as const) {
    await from.page.getByRole('button', { name: 'Send a reaction' }).click()
    await from.page.getByRole('button', { name: text }).click()
    await expect(to.page.locator(`.seat [data-reaction="${id}"] .has-mood`)).toBeVisible({ timeout: 10_000 })
    await to.page.waitForTimeout(500)
    await to.page.screenshot({ path: test.info().outputPath(`${id}.png`) })
  }
  expect([...host.errors, ...guest.errors]).toEqual([])
})

test('an avatar made in the app is drawn on the other phone, reactions included', async ({ browser, baseURL }) => {
  const host = await newPhone(browser, 'Hosty', baseURL!)
  await host.page.evaluate(() => {
    const d = JSON.parse(localStorage.getItem('cribbage.data.v1')!)
    d.profile.avatar = 'preset:me1-5c000103822'
    localStorage.setItem('cribbage.data.v1', JSON.stringify(d))
  })
  await host.page.reload()
  const code = await openRoom(host)
  const guest = await newPhone(browser, 'Guest', `${baseURL!.replace(/\/$/, '')}/#join=${code}`, 'Adam')
  const ready = guest.page.getByRole('button', { name: /ready/i }).first()
  await expect(ready).toBeVisible({ timeout: 40_000 })
  await ready.click()
  const start = host.page.getByRole('button', { name: /^Start (game|with \d players)$/ })
  await expect(start).toBeEnabled({ timeout: 20_000 })
  await start.click()
  await host.page.getByRole('button', { name: 'Send a reaction' }).click()
  await expect(host.page.locator('.emote-grid .has-mood')).toHaveCount(8)
  await host.page.getByRole('button', { name: 'Nice one' }).click()
  await expect(guest.page.locator('.seat [data-reaction="nice"] .has-mood')).toBeVisible({ timeout: 10_000 })
  await guest.page.waitForTimeout(500)
  await guest.page.screenshot({ path: test.info().outputPath('made.png') })
  expect([...host.errors, ...guest.errors]).toEqual([])
})

test('the host takes someone out of the room: the next person gets the seat, and the one removed can ask again', async ({ browser, baseURL }) => {
  test.setTimeout(240_000)
  const link = (code: string) => `${baseURL!.replace(/\/$/, '')}/#join=${code}`
  const host = await newPhone(browser, 'Hosty', baseURL!, 'Alex')
  const code = await openRoom(host)
  const first = await newPhone(browser, 'Firsty', link(code), 'Jack')
  await expect(first.page.getByRole('button', { name: /ready/i }).first()).toBeVisible({ timeout: 40_000 })
  await expect(host.page.locator('.seat-row').filter({ hasText: 'Firsty' })).toBeVisible({ timeout: 20_000 })

  await host.page.getByRole('button', { name: 'Remove Firsty' }).click()
  await expect(host.page.locator('.seat-row').filter({ hasText: 'Firsty' })).toHaveCount(0)
  await expect(first.page.getByText('Removed from the room')).toBeVisible({ timeout: 20_000 })

  // The person who was meant to have the seat joins, and gets it.
  const second = await newPhone(browser, 'Secondy', link(code), 'Rachel')
  await expect(second.page.getByRole('button', { name: /ready/i }).first()).toBeVisible({ timeout: 40_000 })
  await expect(host.page.locator('.seat-row').filter({ hasText: 'Secondy' })).toBeVisible({ timeout: 20_000 })
  // The removed phone has not crept back in meanwhile.
  await first.page.waitForTimeout(4000)
  await expect(host.page.locator('.seat-row').filter({ hasText: 'Firsty' })).toHaveCount(0)
  await expect(first.page.getByText('Removed from the room')).toBeVisible()

  // Being removed is not a ban: Try again goes straight back to the same room, with nothing to type.
  await first.page.getByRole('button', { name: 'Try again' }).click()
  await expect(first.page.getByRole('button', { name: /ready/i }).first()).toBeVisible({ timeout: 40_000 })
  await expect(host.page.locator('.seat-row').filter({ hasText: 'Firsty' })).toBeVisible({ timeout: 20_000 })
  await expect(host.page.locator('.seat-row.open')).toHaveCount(0)
  for (const p of [host, first, second]) expect(p.errors).toEqual([])
})
