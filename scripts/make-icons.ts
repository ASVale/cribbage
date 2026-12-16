/**
 * Draws the app icon once in SVG and renders the PNG sizes with the installed Chrome.
 * Run: npx tsx scripts/make-icons.ts
 */
import { writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { chromium } from '@playwright/test'

const OUT = resolve(import.meta.dirname ?? '.', '..', 'public')

/** A walnut board with three peg tracks and a card tucked behind. `scale` shrinks the art for maskable icons. */
function art(scale = 1) {
  const holes: string[] = []
  for (let c = 0; c < 3; c++)
    for (let r = 0; r < 7; r++) holes.push(`<circle cx="${196 + c * 60}" cy="${132 + r * 44}" r="10" fill="#3a2414"/>`)
  const peg = (x: number, y: number, fill: string, hi: string) =>
    `<g><ellipse cx="${x}" cy="${y + 14}" rx="20" ry="7" fill="#000" opacity=".25"/>` +
    `<circle cx="${x}" cy="${y}" r="21" fill="${fill}"/><circle cx="${x - 6}" cy="${y - 7}" r="7" fill="${hi}" opacity=".7"/></g>`
  return `
  <g transform="translate(256 256) scale(${scale}) translate(-256 -256) translate(-34 4)">
    <g transform="rotate(14 256 256)">
      <rect x="292" y="70" width="150" height="210" rx="18" fill="#fffdf8"/>
      <path d="M404 116 c-12 -18 -36 -8 -29 11 c5 13 29 28 29 28 s24 -15 29 -28 c7 -19 -17 -29 -29 -11z" fill="#c8322b"/>
      <path d="M404 232 c-12 -18 -36 -8 -29 11 c5 13 29 28 29 28 s24 -15 29 -28 c7 -19 -17 -29 -29 -11z" fill="#c8322b" opacity=".18"/>
    </g>
    <g transform="rotate(-10 256 256)">
      <rect x="146" y="86" width="220" height="346" rx="44" fill="#5a3a22"/>
      <rect x="158" y="96" width="196" height="326" rx="36" fill="url(#wood)"/>
      ${holes.join('')}
      ${peg(196, 220, '#e5534b', '#ffb3ad')}
      ${peg(256, 352, '#4f9cf0', '#bcdcff')}
      ${peg(316, 176, '#f0b23e', '#ffe3a8')}
    </g>
  </g>`
}
const defs = `<defs>
  <linearGradient id="wood" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#b97a45"/><stop offset="1" stop-color="#94592f"/></linearGradient>
  <radialGradient id="bg" cx=".35" cy=".25" r="1"><stop offset="0" stop-color="#3b7253"/><stop offset=".55" stop-color="#2f5d43"/><stop offset="1" stop-color="#1c3a29"/></radialGradient>
</defs>`
const svg = (o: { round: boolean; scale?: number }) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">${defs}` +
  `<rect width="512" height="512" rx="${o.round ? 112 : 0}" fill="url(#bg)"/>${art(o.scale)}</svg>`

async function main() {
  writeFileSync(resolve(OUT, 'favicon.svg'), svg({ round: true }))
  const browser = await chromium.launch({ channel: 'chrome' })
  const page = await browser.newPage()
  const shots: [string, number, string][] = [
    ['apple-touch-icon.png', 180, svg({ round: false })],
    ['icon-192.png', 192, svg({ round: true })],
    ['icon-512.png', 512, svg({ round: true })],
    ['icon-maskable-512.png', 512, svg({ round: false, scale: 0.78 })],
  ]
  for (const [name, size, markup] of shots) {
    await page.setViewportSize({ width: size, height: size })
    await page.setContent(`<html><body style="margin:0;background:transparent">${markup.replace('<svg ', `<svg width="${size}" height="${size}" `)}</body></html>`)
    await page.screenshot({ path: resolve(OUT, name), omitBackground: true, clip: { x: 0, y: 0, width: size, height: size } })
  }
  await browser.close()
  console.log('Icons written to', OUT)
}

main().catch(e => { console.error(e); process.exit(1) })
