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
- Hands, cribs and his heels score only from a `claim` action (a player's tap, or a bot). Pegging scores itself as each card is played: a seat that holds cards but none that fits presses Can't go (action `go`), and when nobody can go on the seat that laid the last card presses Done for 1 (action `last`). 31 scores 2 and starts the next series at once. Seats with no cards are skipped.
- The UI reads `GameView.pegAction` (`'play' | 'go' | 'last' | null`) and never works it out itself. `GameState.gone` holds who has said go this series. States saved by an older version pass through `upgradeState`, which runs inside `reduce`, `viewFor` and `waitingFor`; the old `pegClaim` phase exists only for that.
- The board is one continuous track shaped like a real board (`ui/board/layout.ts`): out along one edge, round the far end, back along the other edge, a tight turn, and home up the middle to the finish. Keep the `BoardLayout` shape if the geometry changes; three screens draw from it.
- Losing the connection: a guest leaves and rejoins the room while it cannot hear the host, and the host does the same when it can hear no player. Do not rely on leave events or on `online` and `visibilitychange`: a phone changing network fires none of them. Trystero reuses one peer id for every room a page joins, so a fresh room is the only reliable cure. A guest's action counts as delivered only when a `view` arrives whose `acted` covers it. In unit tests `memoryNet().offline(user, on)` is a network change. In Chrome, Playwright's `setOffline` does not end a WebRTC connection; `e2e/network.spec.ts` closes them itself.
- The deck is cut by holding it and sliding (`ui/game/CutSpread.tsx`), for the cut for deal and the starter. The same deck stays up for the next player in pass and play, so it must never latch after one cut.
- An online room always has three seats (`roomConfig` in `screens/Online.tsx`). `start()` in `net/session.ts` needs two filled, ready seats; an empty one is closed with `resize()`, so the game's `config.players` is settled at the start, not in the room. Do not bring back a Players choice in the room.
- Removing a guest (`removeSeat`, or `resize` when seats go) records them in `removed`. A hello with `again: true` from someone in it is refused "kicked"; a fresh hello clears the mark. Keep both halves: without the first a removed phone takes its seat back, without the second removal becomes a ban.
- Somebody else's count holds up the cards of the combination just scored (`useJustScored` in `CountPanel`). It works from the growth of `claim.claimed`, so it needs no new event.
- Shuffling (`ui/game/ShufflePanel.tsx`) is shown before the cut for deal and before each deal after the first. It lives only in `GameScreen` state (`shuf`): no action, no event, nothing on the wire, and it must never touch a card. The deal's cards fly out when it ends (`dealWaiting`, `dealOut`). It is off when `Settings.shuffle` is off, for reduced motion, and where the browser cannot animate (unit tests). `ui/game/shake.ts` decides what a shake is; change the numbers there only with `shake.test.ts`. Shaking has no limit on passes. Whose shuffle is drawn is `shuffleOf` in `ui/game/model.ts`: a computer player's own, or the one a person chose on their own phone (`SeatInfo.shuffle`, sent with the seat); with neither (an older phone, pass and play) the watching phone's own.
- The ways to shuffle and cut are in `ui/game/deckMoves.ts`, one function each, for show only. Which ones a player may pick is in `store/badges.ts` (`SHUFFLE_CHOICES`, `CUT_CHOICES`), like card backs and pegs. The cut and the pegs are per phone and never sent. The shuffle is the one look that is: it sits on the player's seat, the host keeps it current (`setShuffle` in `net/session.ts`; a guest's hello and `style` message, the host's own on the tick), and it is not part of the game's moves.
- The cut (`CutSpread`) plays its animation first and calls `onCut` when it ends; while it plays the deck ignores touches. Anything that drives the game by taps (the browser test driver) must allow for that pause.
- The decks in the shuffle and the cut are real three-dimensional stacks (`.d3-*`, `.cut-table`): cards one above another in depth on a table tipped back with `rotateX`. An element with `transform-style: preserve-3d` must not get `overflow`, `opacity` or a filter, or it goes flat.
- Court cards: `ui/cards/court.tsx` draws the family deck from the people in `ui/kit/people.tsx` (`courtPerson(rank, suit)` says who). A change to someone's face there changes their cards too. The head positions come from `HEADS` in `ui/kit/festive.tsx`.
- User-facing text: short, plain, sentence case. No em dashes.
- Three dependencies at runtime beyond React (trystero, qrcode, @mediapipe/tasks-vision) plus the font. Keep tasks-vision at 0.10.35: 1.4.0 sends usage data to Google. Do not add more without a reason.

- Keep it smooth: animate only `transform` and `opacity` (never filters, shadows, sizes or backgrounds); keep drawings memoised and pass them the same objects and handlers; load heavy libraries when first needed; put start-up work in `whenIdle`. An element moved by a big transform needs a clipping parent (`overflow: clip`), or the screen can scroll sideways.
- Keep it lean: only Welcome and Home are in the file the app starts from. Every other screen is loaded by `screenOf` in `ui/App.tsx` (fetched ahead when idle if it is a usual one), so a new screen must be added there, not imported at the top. Do not import a screen's file from Home, Welcome or the kit, or it lands back in the start-up file; check with `npm run build` (the main `index-*.js` should stay near 160 kB zipped). The invitation listener, and with it the online code and relays, starts only when there is at least one friend. Icons and non-English letter sets are not pre-downloaded by the service worker. Measure before and after with `scripts/speed.ts` (see `docs/SPEED.md`); never judge speed while tests or simulations are running.
- A new board style goes in four places: `Settings['board']` (`store/types.ts`), `readSettings` (`store/persist.ts`), `THEMES` (`ui/board/Board.tsx`) and `BOARD_STYLES` (`ui/scoreboard/model.ts`), with its label in `ui/board/BoardStyles.tsx`.
- A new card back or peg shape goes in: `Settings['cardBack']` or `Settings['peg']` (`store/types.ts`), `CARD_BACKS` or `PEG_STYLES` (`store/persist.ts`), `CARD_BACK_CHOICES` or `PEG_CHOICES` with the badge that unlocks it (`store/badges.ts`), and its drawing (`.pc-back-*` in `ui/cards/cards.css`, or `PEG_PATHS` in `ui/board/Board.tsx`).
- A new badge is one entry in `BADGES` plus its rule in `evaluateBadges` (`store/badges.ts`). Badges are sticky: never remove an id that phones may have saved, and unknown ids are dropped on load.
- Cards: every shuffle goes through `shuffle` in `engine/game.ts`. Real games pass `secureDice` (secure random source, exactly even) to `createGame` and `reduce`; tests and tools pass nothing and get the repeatable seeded shuffle. Nothing else may decide a card: not scores, seats, or earlier deals. `engine/fair.test.ts` holds that line, and `scripts/fairness.ts` with `docs/FAIRNESS.md` is the large statistical check to re-run after touching dealing, cutting or the dice.
- Play the family is a ladder: `LADDER` in `ai/family.ts` is the order (youngest first, Alex is not on it), `nextRung` in `store/store.ts` says who can be played, and each opponent's `Style` sets how often they slip. The last opponent also gets `HEAD_START` points, applied by `headStart(seats)` when a local game or rematch is created (`createGame(..., { start })`). After changing any style or the head start, run `npx tsx scripts/ladder.ts` and update `docs/LADDER.md`: the ladder must stay in order.
- A new family opponent is an entry in `OPPONENTS` (`ai/family.ts`), a drawn preset with the same id (`ui/kit`) and lines in every table in `ui/game/voices.ts`. A computer seat is a family opponent when its picture is `preset:<id>`; that is how the bot finds its style. The lines are public: first names only, kind, nothing private.
- Anything seasonal asks `store/season.ts` (`today()`, `seasonOf`) or `ui/festive.ts` (`useFestive`, `isFestive`), never `new Date()`, so tests can pin the date with `setClock` or the `cribbage.clock` localStorage entry. The Christmas look only changes what this phone draws: it never changes saved settings and nothing about it is sent to other phones.
- Small things that are not part of a backup have their own keys: `cribbage.board.v1` (Just the board), `cribbage.cup.v1` (the Cup), `cribbage.crown.v1` (who wears the paper crown).
- Family progress and badges (`AppData.family`, `AppData.badges`) are kept apart from the saved games on purpose, so deleting games or reaching the storage limit never takes them away.
- The count: a crib must never look like the hand before it. `CountPanel` gives it its own tray, colour and announcement, and `GameScreen` asks before a hand or crib with nothing scored is given up (`bare`, `ASK_MS`). The check is in the screen, not the rules, and must not depend on whether points exist.
- Do not name two files the same apart from capitals (`bestHand.ts` beside `BestHand.tsx`): Windows treats them as one.

## Interfaces between modules
See `.ai/interfaces.md`.
