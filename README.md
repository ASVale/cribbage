# Cribbage

A cribbage game for phones. Play friends online, pass one phone round, or play the computer. It is a web page that installs to the home screen, so there is no app store.

**Play:** https://asvale.github.io/cribbage/

## Put it on a phone

**iPhone:** open the link in Safari, tap Share, then Add to Home Screen. Do this before setting your name: the home screen app keeps its own data, apart from Safari.

**Android:** open the link in Chrome, open the three-dot menu, then tap Install app or Add to Home screen.

## On an iPad or tablet

Turn it on its side. The board stands down the left, the table fills the rest of the screen and the cards are larger. Held upright, it looks as it does on a phone.

## Play a friend online

1. One player opens Online and creates a room. Their phone runs the game, so it must stay on and open.
2. They share the link, the QR code or the five-letter room code.
3. The others join. On an iPhone, links open in Safari, so type the code if you use the home screen app.
4. The host starts as soon as one other player is in and ready, or waits for more: a room holds up to six. Nobody chooses a number of players.
5. With four or more in the room the host can switch on pairs, tap two people to swap them, or mix the pairs. Four or six play as partners with a hand each and one score. With five, each pair shares one hand and the fifth player plays alone.

If the host takes someone out of the room, that phone is told and the seat is free for the next person. It is not a ban: Try again on that phone goes back to the same room.

If a phone reloads, drops out or changes network (mobile data to Wi-Fi, say), it rejoins the same game by itself, usually within half a minute. A move made while it was cut off is kept and sent when it is back.

## Use only the board

Playing with real cards? Choose "Just the board" on the Home screen. Drag the pegs, tap +1 or +2 under a name, or tap the name and type the points. It works offline and keeps the score if you close the app. These games are not counted in your stats.

## Play the family

Choose "Play the family" on the Home screen to play the family, run by the computer, one at a time and in order: Jack, Adam, Simon, Rachel, Helena, then Richard. Each is harder than the one before, and none is easy. Only the next one can be played, along with anyone already beaten. Beat all six and somebody new turns up: the hardest of all, who takes any points you miss and starts 20 points ahead. Your progress is saved on the phone and in backups.

How hard each one is was measured, not guessed: see [docs/LADDER.md](docs/LADDER.md).

## The family deck, the shuffle and the cut

The jacks, queens and kings are the family: Jack on the red jacks, Adam on the black jacks, Rachel on the red queens, Helena on the black queens, Simon on the red kings and Richard on the black kings. "Family face cards" under Profile switches back to plain crowns.

Before the cut for deal, and before every deal after the first, the deck is shuffled on screen. When it is your shuffle, shake the phone or tap the deck; other players' shuffles play by themselves. An iPhone has to ask before it lets the app feel the shake, so there the first tap on the deck brings up the question; say yes and shake away. It asks again each time the app has been closed. "Shake to shuffle" under Profile turns the step off. The shuffle is for show: the cards come from the phone's secure dice when they are dealt ([docs/FAIRNESS.md](docs/FAIRNESS.md)).

To cut, hold the deck, slide along it and let go. The cards above your finger are lifted off, set down beside the rest, and the rest goes on top.

There are four shuffles and four cuts. Riffle and the straight cut are there from the start; the others are won with badges and chosen under Profile, where "Try them" lets you play with the ones you have:

| | How to win it |
|---|---|
| Overhand shuffle | Win a game |
| Wash shuffle | Get skunked |
| Bridge shuffle | Win 10 games |
| Three piles cut | Win a three-player game |
| Running cut | Play the daily hand 7 days in a row |
| Swing cut | Beat every member of the family |

Online, everyone watches the dealer's own shuffle: each phone tells the others which one its owner chose, also when it is changed in the middle of a game. The cut is seen only by the person cutting. The family and the computer players each shuffle in a way of their own. Shaking shuffles for as long as you keep it up. To add one, see `src/ui/game/deckMoves.ts`.

To change who is on which card, edit `courtPerson` in `src/ui/cards/court.tsx`. The faces come from `src/ui/kit/people.tsx`, so a change to someone's picture changes their cards too. How hard a shake has to be is set at the top of `src/ui/game/shake.ts`, with tests beside it.

## Christmas

From 1 December to 5 January the app dresses up by itself, going by the phone's own date: a Santa hat on every person's picture, a Christmas board, wrapped cards, festive pegs and a little snow. One switch under Profile, "Christmas", turns all of it off.

- **Christmas Cup:** a tournament for 3 to 8 people, as a league with a final or a knockout. Play each game on this phone, on "Just the board" with real cards, or anywhere else and type the result in. The rest of the year it is the "Family cup", on the Home screen.
- **Crackers:** pull one after each game for a joke. One player wins a paper crown to wear in the next game.
- **Snow and sprouts:** snow and presents fall on the winner, sprouts on the loser. Beans still fall when Alex plays.
- **Father Christmas:** a guest in "Play the family". Beat him to keep a Santa hat on your picture all year. It shows on your own phone.
- **Twelve days of cribbage:** one small challenge a day from 25 December to 5 January. A missed day can be caught up until 5 January.

## Badges, looks and the trophy

- **Badges:** 27 to earn, under Profile or Stats. Some unlock new card backs and pegs, which you choose under Profile.
- **Family trophy:** under Friends. A table for each month from the games on this phone. A win is 2 points, a skunk 3, a double skunk 4. You need three games in the month to hold the trophy.
- **Hand of the game:** the result screen shows the biggest hand. Replay the count, or tap Share to send a picture of it.

## Good to know

- Pegging scores itself as each card is played. If no card fits, press Can't go. When nobody can go on, the last player to lay a card presses Done for 1.
- To cut the deck, hold it, slide along it and let go.
- The daily hand has an Explain button: it shows why the best throw beats yours, by fifteens, pairs, runs, flush and his nob, in the hand and in the crib.
- Aces are low: they count 1 and run with 2 and 3, never with a king.
- Two to six can play, on one phone, against the computer or online, alone or in pairs from four.
- Hands and cribs do not count themselves. Tap the cards that score, then Score, then Done. His heels are the exception: the dealer's two are pegged as the jack is turned.
- Call it the crib or the box: choose under Profile, Play. It changes the words on that phone only.
- The host picks what happens to points missed in the count: a warning, points lost, or muggins.
- Games, friends and stats are stored on each phone. Profile has backup and restore.
- There is no game server. Free public relays help phones find each other, then they talk directly.
- Some mobile networks block direct connections. Switch to Wi-Fi, or enter a TURN relay under Profile, Advanced.
- The host's phone holds the deck. The app never shows it, but someone who altered the app could look.

---

# Upkeep

Read `.ai/context.md` and `docs/PLAN.md` before changing anything.

Two checks to run again after touching the cards or anything that could slow the app: the proof that the cards are random ([docs/FAIRNESS.md](docs/FAIRNESS.md), `scripts/fairness.ts`) and the speed lab ([docs/SPEED.md](docs/SPEED.md), `scripts/speed.ts`).

## Run it

```
npm ci
npm run dev
```

Node 20.12 works. Do not move to Vite 7 or Vitest 4 without a newer Node.

## Check a change

| Command | What it checks |
|---|---|
| `npm test` | Rules, scoring, computer players, daily hand, networking, saved data |
| `npm run build` | Types and the production build |
| `npm run e2e:quick` | Every screen, and online rooms, in a real browser, without the 12 tests that play long games. For small changes. Needs Chrome and internet |
| `npm run e2e` | The same and the long games too. For changes to the rules, online play or the number of players |
| `npx tsx scripts/verify-scoring.ts` | Every possible hand against the published score distribution |
| `npx tsx scripts/simulate.ts` | Thousands of random games against the rules |

Browser tests run up to five at a time, and those that open online rooms up to two. The number depends on how busy the computer is when they start, and is printed first; a game or a video open at the same time makes them slower. `WORKERS=1` runs them one by one. A test that fails is run once more; if it then passes it is listed as flaky. Read that list: a test that is flaky again and again has a cause.

If the tests cannot clear the `test-results` folder (OneDrive can lock it), add `-- --output` and a folder outside the project.

To test a built copy or the live site, set `BASE_URL` to its address before `npm run e2e`. `e2e/live.spec.ts` checks installing and offline use, and runs only with `BASE_URL`.

## Publish a change

Push to `main`. GitHub Actions runs the tests, builds and publishes. Open phones look for a new version when the app comes back into view, at most every 15 minutes, and switch when no game is running.

## Google sign-in

Off since 17 December 2026: it only filled in a name and photo, and people expect it to keep their stats. The Google Cloud project named Cribbage is still set up, so to turn it back on do step 6 with the client ID from its Clients page, and put the Google section back in `public/privacy.html` (it is in the git history, commit 5862b40). The other steps are for setting it up from scratch.

To turn it off again:

```
gh variable delete GOOGLE_CLIENT_ID --repo ASVale/cribbage
gh workflow run deploy.yml --repo ASVale/cribbage
```

The button appears only when a Google client ID is set. Without one the app works the same, with a name and avatar.

1. In the Google Cloud console, open Google Auth Platform and register the app. Choose External users.
2. Under Clients, create a client of type Web application.
3. Add `https://asvale.github.io` as an authorised JavaScript origin, with no path. A redirect address is not needed.
4. Under Branding, add the home page `https://asvale.github.io/cribbage/` and the privacy policy `https://asvale.github.io/cribbage/privacy.html`. Google will not publish without them. Leave the logo empty: adding one means Google has to review the app.
5. Under Audience, set the publishing status to In production so any Google account can sign in.
6. Save the client ID, then publish again:

```
gh variable set GOOGLE_CLIENT_ID --repo ASVale/cribbage --body "YOUR_CLIENT_ID"
gh workflow run deploy.yml --repo ASVale/cribbage
```

Google says changes can take from five minutes to a few hours. The client ID is public. Google also creates a client secret; the app does not use it, so never store it.

Keep `public/privacy.html` true: update it and its date whenever the app starts to store or send something new.

Signing in fills in the name and photo and gives the same player identity on every phone. It does not copy games or stats between phones, because there is no server to hold them.

## Things that catch people out

- To see the app on another date, open the browser console on the app's page and run `localStorage.setItem('cribbage.clock', '2026-12-25')`, then reload. Remove it with `localStorage.removeItem('cribbage.clock')`. Christmas dates are in `src/store/season.ts`, the jokes in `src/ui/game/jokes.ts`, the twelve challenges in `src/store/twelve.ts`.
- Browser tests are pinned to a summer day in `playwright.config.ts`, so they see the same app all year. Tests of the Christmas things set their own date (`e2e/christmas.spec.ts`).
- If you change a network message, raise `PROTOCOL` in `src/net/types.ts`, so old and new versions refuse each other cleanly.
- If you change saved data, keep reading the old shape. The storage key is `cribbage.data.v1`.
- The daily hand comes from the date. Changing its generator changes every past hand.
- Regenerate the crib averages with `npx tsx scripts/gen-crib-tables.ts`, and the icons with `npx tsx scripts/make-icons.ts`.
- Run browser tests against a built copy while editing. The dev server reloads games in progress.
- The game screen (`.gs`) must fill the width of the page. When they shrank to fit their contents, the cards shook.
