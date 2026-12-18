# How fast is it?

Measured 2026-12-18 in a lab: Chrome with the processor slowed 6 times (a stand-in for an old, cheap phone), a
phone-sized screen, and a test profile holding 400 saved games. **Not measured on a real phone.** Lab numbers are for
comparing one build with another; a mid-range phone is roughly 3 to 6 times quicker than these.

## Before and after the 2026-12-18 round

| What | Before | After | Note |
|---|---|---|---|
| File the app starts from, zipped | 201 kB | 160 kB | 613 to 478 kB unzipped |
| First ever visit, slow 4G: first screen | 2.1 to 2.3 s | 2.0 s | 217 to 175 kB fetched by then; two runs each |
| Kept on the phone in the background for offline use | 1,401 kB | 1,061 kB | icons and non-English letter sets left out |
| Opening again: home screen drawn | about 0.5 s | about 0.5 s | no real change: 576 against 549 ms taking turns, well inside the run-to-run spread |
| Opening again: busy work in the first 2 s | 571 ms | 349 ms | taking turns, 16 opens each |
| Looking back over every throw for Stats (400 games) | 228 ms | 76 ms | at full speed on a laptop; identical figures |
| Trophy lookup on the home screen (400 games) | 0.46 ms | 0.11 ms | at full speed on a laptop; four times quicker but tiny either way |
| Changing tab: tap answered | 24 ms | 24 ms | already at the floor of one or two frames |
| A tap in a game | 40 ms typical | 40 ms typical | already fine; most of it is the test driver |
| A screen left sitting (home, ladder, game) | next to nothing | next to nothing | 0 to 126 ms of work in 5 s; only Stats works, while it looks back |

## What changed

- **Screens load on their own.** Only Welcome and Home are in the start-up file. Every other screen is its own small
  file (`screenOf` in `src/ui/App.tsx`); the usual ones are fetched as soon as the phone is idle, so a tap does not
  wait. If a screen's file has gone because the site was updated under an open page, the page reloads once
  (`src/main.tsx`).
- **Throw look-back three times faster** (`evalThrows` in `src/ai/discard.ts`): fifteens, pairs and runs are worked
  out once per starter rank (13 times) and the flush and jack added per suit, not scored for all 46 cards. Tested
  equal to the slow way on 4,000 random deals. The computer players and the daily hand use the same code.
- **Trophy lookup** (`src/store/league.ts`) drops other months' games by their time before sorting anything.
- **No listening for invitations without friends** (`src/ui/App.tsx`). Only friends can invite, so with an empty
  friends list the app no longer loads the online code (59 kB zipped), makes keys or opens relay connections at start.
- **Less kept for offline** (`vite.config.ts`): the home-screen icons (only read when installing) and the Cyrillic and
  Vietnamese letter sets (fetched and kept the first time a name needs them).

## Looked at and left alone

- **React itself** is about 60 kB of the 160 kB start-up file. Swapping it would be a rewrite.
- **Reading 400 saved games at start** takes about 20 ms at full speed. Checking each one is what keeps a damaged save
  from breaking the app.
- **The look-back for Stats is kept in memory only**, so it is done again each time the app is opened and Stats is
  visited. Saving it would mean storing more on the phone.
- **Moving the game engine out of the start-up file** would save roughly another 10 kB zipped, but Home needs it to
  continue a saved game.
- **A one-off pause of up to a second the first time a game starts after the browser is launched** shows in the lab
  (not blocking taps; later games do not have it). It appears to be Windows starting its speech voice for the first
  time. Unverified on phones.

## Measuring again

```
npm run build
npx tsx scripts/speed.ts seed speed-data.json
npx tsx scripts/speed.ts run dist speed-data.json
```

To compare two versions, build each into its own folder (`npx vite build --outDir some/folder`) and run the lab on
both, one straight after the other, with nothing else busy on the computer. Single runs of "opening again" vary by a
quarter either way, so do not read anything into less than that. `speed-data.json` is not committed.
