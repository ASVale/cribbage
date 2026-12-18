// Speed lab: the built app on a simulated slow phone (Chrome, processor slowed 6 times, phone-sized screen).
// Results and how to read them are in docs/SPEED.md.
//
//   npm run build
//   npx tsx scripts/speed.ts seed speed-data.json     (once: plays a game and saves it 400 times over as test data)
//   npx tsx scripts/speed.ts run dist speed-data.json (prints A first visit, B opening again, C tabs, D a family game)
//
// Run it with nothing else busy on the computer: other work makes every number worse. Compare two builds by building
// each into its own folder (npx vite build --outDir some/folder) and running this on both, one after the other.
// It reads the calendar: at Christmas the snow and hats are on. Service workers are off, so every file comes from the
// little server below, zipped as GitHub Pages would send it.
import { chromium, type Page } from '@playwright/test'
import { createServer } from 'node:http'
import { existsSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { extname, join, resolve } from 'node:path'
import { gzipSync } from 'node:zlib'
import { isOver, step } from '../e2e/driver'

const [mode = 'run', a1, a2] = process.argv.slice(2)
const dist = resolve(mode === 'seed' ? 'dist' : a1 ?? 'dist')
const dataFile = mode === 'seed' ? a1 : a2
if (!existsSync(join(dist, 'index.html'))) throw new Error(`No built app in ${dist}. Run npm run build first.`)
if (mode === 'seed' && !dataFile) throw new Error('Say where to save the test data: npx tsx scripts/speed.ts seed speed-data.json')

const TYPES: Record<string, string> = {
  '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png',
  '.webp': 'image/webp', '.woff2': 'font/woff2', '.json': 'application/json', '.webmanifest': 'application/manifest+json',
}
const zipped = new Map<string, Buffer>()
const server = createServer((req, res) => {
  let path = decodeURIComponent((req.url ?? '/').split('?')[0])
  if (path.endsWith('/')) path += 'index.html'
  const file = join(dist, path)
  if (!file.startsWith(dist) || !existsSync(file) || !statSync(file).isFile()) { res.writeHead(404); res.end(); return }
  const ext = extname(file)
  const head: Record<string, string> = {
    'content-type': TYPES[ext] ?? 'application/octet-stream',
    'cache-control': path.includes('/assets/') ? 'public, max-age=31536000, immutable' : 'no-cache',
  }
  let body: Buffer = readFileSync(file)
  if (['.html', '.js', '.css', '.svg', '.json'].includes(ext)) {
    if (!zipped.has(file)) zipped.set(file, gzipSync(body))
    body = zipped.get(file)!
    head['content-encoding'] = 'gzip'
  }
  res.writeHead(200, head)
  res.end(body)
})
await new Promise<void>(r => server.listen(0, '127.0.0.1', r))
const address = server.address()
const url = `http://127.0.0.1:${typeof address === 'object' && address ? address.port : 0}/`

const SLOW = 6
const phone = { viewport: { width: 393, height: 852 }, deviceScaleFactor: 2.75, hasTouch: true, isMobile: true, serviceWorkers: 'block' as const }
const middle = (xs: number[], p = 0.5) => xs.length ? [...xs].sort((x, y) => x - y)[Math.min(xs.length - 1, Math.floor(xs.length * p))] : 0
const player = (page: Page) => ({ page, name: 'x', errors: [], taps: 0, seen: new Set(), missed: '' }) as unknown as Parameters<typeof step>[0]

/** Runs in the page: notes long frames, how long each tap took, and when the first real screen was drawn. */
function watch() {
  /* eslint-disable @typescript-eslint/no-explicit-any */
  const w = window as any
  w.__p = { frames: [], taps: [], mark: 'start', seen: {} }
  new PerformanceObserver(l => {
    for (const e of l.getEntries() as any[]) w.__p.frames.push({ m: w.__p.mark, d: Math.round(e.duration), block: Math.round(e.blockingDuration) })
  }).observe({ type: 'long-animation-frame', buffered: true })
  new PerformanceObserver(l => {
    for (const e of l.getEntries() as any[]) if (e.interactionId) w.__p.taps.push({ m: w.__p.mark, d: e.duration })
  }).observe({ type: 'event', durationThreshold: 16, buffered: true } as any)
  const look = () => {
    for (const [k, sel] of [['welcome', '#name'], ['home', '.hello h1']]) {
      if (!w.__p.seen[k] && document.querySelector(sel)) {
        w.__p.seen[k] = -1
        requestAnimationFrame(() => setTimeout(() => { w.__p.seen[k] = Math.round(performance.now()) }))
      }
    }
  }
  new MutationObserver(look).observe(document, { childList: true, subtree: true })
}

const browser = await chromium.launch({ channel: 'chrome' })
async function signedIn() {
  const ctx = await browser.newContext(phone)
  const page = await ctx.newPage()
  await page.addInitScript('globalThis.__name = f => f')   // tsx names functions with a helper the page does not have
  await page.addInitScript(watch)
  await page.goto(url)
  await page.locator('#name').fill('Tester')
  await page.locator('button[type=submit]').click()
  await page.waitForSelector('.hello h1')
  return { ctx, page, cdp: await ctx.newCDPSession(page) }
}

if (mode === 'seed') {
  const { page } = await signedIn()
  await page.getByText('Play the computer').click()
  await page.locator('label', { hasText: /^61 points$/ }).first().click()
  await page.getByRole('button', { name: 'Start game' }).click()
  const p = player(page)
  const end = Date.now() + 240_000
  while (Date.now() < end && !(await isOver(p))) if (!(await step(p))) await page.waitForTimeout(40)
  if (!(await isOver(p))) throw new Error('The game did not finish')
  await page.waitForTimeout(1500)
  const data = JSON.parse(await page.evaluate(() => localStorage.getItem('cribbage.data.v1')!))
  const one = data.records[0]
  data.records = Array.from({ length: 400 }, (_, i) => ({ ...one, id: `${one.id}-${i}`, startedAt: one.startedAt - i * 8e7, endedAt: one.endedAt - i * 8e7 }))
  writeFileSync(dataFile!, JSON.stringify(data))
  console.log(`Saved 400 games to ${dataFile}`)
} else {
  // A. First ever visit: slow 4G, slow phone, nothing kept from before.
  const firsts: number[] = [], fetched: number[] = []
  for (let k = 0; k < 3; k++) {
    const ctx = await browser.newContext(phone)
    const page = await ctx.newPage()
    const cdp = await ctx.newCDPSession(page)
    await page.addInitScript('globalThis.__name = f => f')
    await page.addInitScript(watch)
    await cdp.send('Network.enable')
    let got = 0
    cdp.on('Network.loadingFinished', e => { got += e.encodedDataLength })
    await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 150, downloadThroughput: 1.6e6 / 8, uploadThroughput: 750e3 / 8 })
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: SLOW })
    await page.goto(url)
    await page.waitForFunction(() => (window as any).__p.seen.welcome > 0, null, { timeout: 60_000 })
    firsts.push(await page.evaluate(() => (window as any).__p.seen.welcome))
    fetched.push(got)
    await ctx.close()
  }
  console.log(`A  first visit on slow 4G: first screen after ${middle(firsts)} ms (${firsts.join(', ')}), ${Math.round(middle(fetched) / 1024)} kB fetched by then`)

  const { page, cdp } = await signedIn()
  if (dataFile) await page.evaluate(x => localStorage.setItem('cribbage.data.v1', x), readFileSync(dataFile, 'utf8'))
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: SLOW })

  // B. Opening again: the files are already on the phone.
  const opens: number[] = [], busy: number[] = []
  for (let k = 0; k < 7; k++) {
    await page.reload()
    await page.waitForFunction(() => (window as any).__p.seen.home > 0, null, { timeout: 60_000 })
    await page.waitForTimeout(2500)
    const r = await page.evaluate(() => ({ t: (window as any).__p.seen.home, busy: (window as any).__p.frames.reduce((s: number, x: any) => s + x.d, 0) }))
    opens.push(r.t)
    busy.push(r.busy)
  }
  const games = await page.evaluate(() => JSON.parse(localStorage.getItem('cribbage.data.v1')!).records.length)
  console.log(`B  opening again, ${games} saved games: home screen after ${middle(opens)} ms (${opens.join(', ')}); long frames in the first 2.5 s add up to ${middle(busy)} ms`)

  const mark = (m: string) => page.evaluate(x => { (window as any).__p.mark = x }, m)
  // C. Each tab three times.
  for (let k = 0; k < 3; k++) {
    for (const t of ['Daily', 'Friends', 'Stats', 'Profile', 'Home']) {
      await mark('tab ' + t)
      await page.getByRole('link', { name: new RegExp(t) }).last().click()
      await page.waitForTimeout(900)
    }
  }
  // D. A game against the first of the family.
  await mark('open family')
  await page.getByText('Play the family').click()
  await page.waitForTimeout(900)
  await mark('start game')
  await page.getByRole('button', { name: 'Start game' }).click()
  await page.waitForTimeout(1200)
  const p = player(page)
  const end = Date.now() + 70_000
  while (Date.now() < end && !(await isOver(p))) {
    const phase = await page.locator('.gs').first().getAttribute('data-phase').catch(() => null)
    if (phase) await mark('game ' + phase)
    if (!(await step(p))) await page.waitForTimeout(40)
  }
  const r = await page.evaluate(() => (window as any).__p) as { frames: { m: string; d: number; block: number }[]; taps: { m: string; d: number }[] }
  const tabs = r.taps.filter(x => x.m.startsWith('tab')).map(x => x.d)
  const after = r.frames.filter(x => x.m.startsWith('tab') && x.block > 0).map(x => x.d)
  const game = r.taps.filter(x => x.m.startsWith('game')).map(x => x.d)
  console.log(`C  changing tab: tap answered in ${middle(tabs)} ms (worst ${Math.max(0, ...tabs)}); longest freeze while a tab draws ${Math.max(0, ...after)} ms`)
  console.log(`D  family game, ${game.length} taps: typical ${middle(game)} ms, slow ${middle(game, 0.95)} ms, worst ${Math.max(0, ...game)} ms`)
  console.log('   (the test driver itself asks the page a lot of questions during a game, which pads D; compare builds, not the bare number)')
}
await browser.close()
server.close()
