// Draws the board's wood and stone grain once, as pictures, so phones do not have to work it out at the start of each game.
// Run again after changing a grain below: node scripts/make-grain.mjs
import { chromium } from '@playwright/test'
import { writeFileSync } from 'node:fs'

// Board units, as in src/ui/board/layout.ts. The height covers the tallest board (three tracks of 121 on a tall phone).
const W = 400, H = 204, SCALE = 2.5
// Wood streaks run sideways, so they need little detail along the board. Fewer shades make much smaller files.
const GRAINS = {
  walnut: { grain: '#241308', k: 2.4, freq: '0.005 0.2', px: [200, 408] },
  maple: { grain: '#93653a', k: 2.0, freq: '0.006 0.18', px: [200, 408] },
  slate: { grain: '#1a1f22', k: 1.6, freq: '0.045 0.06', px: [480, 245] },
}
const browser = await chromium.launch({ channel: 'chrome' })
const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: SCALE })
for (const [name, g] of Object.entries(GRAINS)) {
  await page.setContent(`<body style="margin:0;background:transparent"><svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" style="display:block">
    <filter id="g" x="0" y="0" width="100%" height="100%">
      <feTurbulence type="fractalNoise" baseFrequency="${g.freq}" numOctaves="3" seed="11" result="n"/>
      <feColorMatrix in="n" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  ${g.k} 0 0 0 -${(g.k * 0.42).toFixed(2)}" result="a"/>
      <feFlood flood-color="${g.grain}"/><feComposite in2="a" operator="in"/>
    </filter><rect width="${W}" height="${H}" filter="url(#g)"/></svg>`)
  const png = (await page.screenshot({ omitBackground: true })).toString('base64')
  const webp = await page.evaluate(async ({ src, px, shades }) => {
    const img = new Image(); img.src = src; await img.decode()
    const c = document.createElement('canvas'); c.width = px[0]; c.height = px[1]
    const ctx = c.getContext('2d')
    ctx.imageSmoothingQuality = 'high'
    ctx.drawImage(img, 0, 0, px[0], px[1])
    const d = ctx.getImageData(0, 0, px[0], px[1])
    for (let i = 3; i < d.data.length; i += 4) d.data[i] = Math.round(Math.round(d.data[i] / 255 * shades) / shades * 255)
    ctx.putImageData(d, 0, 0)
    return c.toDataURL('image/webp', 0.6).split(',')[1]
  }, { src: `data:image/png;base64,${png}`, px: g.px, shades: 24 })
  const out = Buffer.from(webp, 'base64')
  writeFileSync(new URL(`../src/ui/board/grain-${name}.webp`, import.meta.url), out)
  console.log(name, Math.round(out.length / 1024), 'KB')
}
await browser.close()
