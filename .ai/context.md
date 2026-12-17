# Project context

Cribbage web app for phones. Full plan and decisions: `docs/PLAN.md`. Read it before changing anything.

| Layer | Technology |
|---|---|
| UI | React 19, plain CSS (`src/ui/tokens.css` plus one css file per component) |
| Language | TypeScript 5.9, strict |
| Build | Vite 6, vite-plugin-pwa 1 (Node 20.12 cannot run Vite 7+ or Vitest 4+) |
| Peer to peer | Trystero 0.27 (WebRTC, public relays) |
| Tests | Vitest 3 (`npm test`), Playwright with installed Chrome (`npm run e2e`) |

## Contracts
- `src/engine/types.ts`: cards, actions, state, views, records
- `src/engine/score.ts`: scoring combinations and tap matching
- `src/net/types.ts`: sessions, lobby, wire messages
- `src/store/types.ts`: saved data and statistics

## Conventions
- Named exports, function components, no default exports, no semicolons, single quotes, 2 spaces.
- Engine, ai, daily and store logic are pure and have no DOM use outside their storage adapter.
- Nothing scores automatically. Points only come from a `claim` action (a player's tap, or a bot).
- User-facing text: short, plain, sentence case. No em dashes.
- Three dependencies at runtime beyond React (trystero, qrcode, @mediapipe/tasks-vision) plus the font. Keep tasks-vision at 0.10.35: 1.4.0 sends usage data to Google. Do not add more without a reason.

- Keep it smooth: animate only `transform` and `opacity` (never filters, shadows, sizes or backgrounds); keep drawings memoised and pass them the same objects and handlers; load heavy libraries when first needed; put start-up work in `whenIdle`. An element moved by a big transform needs a clipping parent (`overflow: clip`), or the screen can scroll sideways.
- A new board style goes in four places: `Settings['board']` (`store/types.ts`), `readSettings` (`store/persist.ts`), `THEMES` (`ui/board/Board.tsx`) and `BOARD_STYLES` (`ui/scoreboard/model.ts`), with its label in `ui/board/BoardStyles.tsx`.

## Interfaces between modules
See `.ai/interfaces.md`.
