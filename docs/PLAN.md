# Cribbage app: plan

Written 2026-12-16. Decisions marked **(you)** came from the owner; **(me)** were made on the owner's behalf and can be changed.

## 1. What is being built

A cribbage app for iPhone and Android **(you)**. It opens from a web link, installs to the home screen, and runs full screen. There is no app store and no paid server.

| Requirement | How it is met |
|---|---|
| Local multiplayer | Pass one phone around, with a cover screen between private turns. Two or three phones in the same room can also join by QR code. |
| Online multiplayer, no servers | Phones connect directly (WebRTC). One player's phone hosts and runs the game. Free public relays introduce the phones to each other **(you)**. |
| Throw cards to the crib by tapping | Tap a card to lift it, tap again to put it back, then confirm. Two cards each with 2 players, one each with 3. |
| Tap cards to score, never auto scored | Hands, crib, his heels and his nobs. Pegging scores itself (changed December 2026 at the owner's request); go and last card take one press. |
| 2 or 3 players | Full rules for both, including the extra crib card dealt in a 3-player game. |
| Real board with moving pegs | Three-track, 121-hole board. Each player has two pegs that leapfrog hole by hole. |
| chess.com as the guide | Dark charcoal screens, green main buttons, large play-mode cards, bottom tabs, profile with trend lines. No chess.com artwork is used. |
| Daily hand section | See section 5. |
| Friends with win rate | See section 6. |
| Stats | See section 7. |
| Username and avatar on joining | First screen. Username required; avatar is optional, from a set or a photo. |

Added because chess.com is the guide **(me)**: computer opponents at three levels. They are also needed for "play out the daily hand".

## 2. Missed points **(you: host chooses per game)**

| Mode | When you finish counting with points left |
|---|---|
| Warn me | The app says there is more to find, without saying where. You can keep looking or finish. |
| Points are lost | You peg what you tapped. The app then shows what you missed. |
| Muggins | Opponents tap the missed combinations to take the points. |

How tap scoring works **(me)**:
- Select the cards of one combination and press Score. The selection itself must be a combination: 7+8, a pair, a whole run, a flush.
- Three or four of a kind can be taken in one go. A double run is counted as its separate runs plus the pair, as at a real table. Selecting all five cards never scores everything.
- One selection that is several things at once (4-5-6 is a fifteen and a run) scores all of them.
- A wrong selection costs nothing.
- Pegging scores itself: fifteens, pairs, runs and 31 are pegged as each card is played. A player with no card that fits presses Can't go. When the turn comes back to the player who laid the last card and nobody can go on, that player presses Done for 1 (the go, or last card). 31 scores 2 and starts the next series at once. The scoring modes only apply to counting hands and cribs.

## 3. Rules implemented

- Cut for first deal: lowest card deals, ties cut again. The deal then passes to the left.
- 2 players: 6 cards each, throw 2. 3 players: 5 cards each, throw 1, plus 1 card from the deck to the crib.
- The player to the dealer's left cuts the starter. A jack gives the dealer 2 (his heels).
- Pegging to 31 with fifteens, pairs, runs, 31 for 2, go for 1, last card for 1.
- Counting order: left of dealer first, dealer last, then the crib.
- Four-card flush counts in hand only; the crib needs all five.
- First to 121 wins immediately, even mid-count. Optional short game to 61.
- Skunk: loser below 91. Double skunk: loser below 61. (Short game: skunk below 31.)

## 4. Architecture

TypeScript, React, Vite, installable offline web app, hosted free on GitHub Pages **(you)**.

```
src/engine   pure rules: cards, scoring, game reducer, per-player views. No UI, no network.
src/ai       discard analysis, computer opponents
src/daily    hand of the day
src/net      rooms, host and guest sessions, invites
src/store    profile, friends, game records, statistics, backup
src/ui       design system, board, cards, screens
```

Central idea: the game is `reduce(state, action)`. The host runs it. Every player, local or remote, sends actions and receives a **view** with other players' hidden cards removed. Pass-and-play, bots and online games therefore share one code path.

Connection handling:
- Join by 5-letter room code, link or QR code.
- The host saves the game after every action. If the host's phone locks or reloads, it reopens the same room and continues.
- A guest who drops out rejoins the same seat by player ID. The others see "Reconnecting".
- The screen is kept awake during games where the phone allows it.

## 5. Daily hand

Modelled on dailycribbagehand.org (read in a browser on 2026-12-16): one hand a day, dealer or not, with a game score; choose your discard; see results; browse past days; play the hand out against the computer.

- Everyone gets the same hand each day, worked out from the date, so no server is needed.
- After choosing, all 15 possible throws are ranked by expected points: hand average, crib average, total, and range.
- **Difference from the site:** its community vote percentages need a central server. Instead you see your friends' choices, swapped directly whenever your phones connect, plus a spoiler-free result to share.
- Calendar archive, streak, and accuracy over time.

## 6. Friends

- Add by friend code, link or QR, or with one tap after an online game.
- Per friend: win rate, games, current streak, point difference, skunks, average hands, recent games.
- Pass-and-play seats can be assigned to a friend, so games on one phone count too.
- Challenge a friend: works if they have the app open; otherwise share the link.

## 7. Stats

Filter by opponent type, number of players and period.

- Results: games, wins, losses, win rate, streaks, skunks given and taken, average margin.
- Averages: hand, crib, pegging, as dealer and as non-dealer.
- Skill: points missed while counting, share of points found, discard accuracy against the best throw.
- Bests: highest hand, highest crib, biggest win; counts of 20+ hands.
- Charts: win rate over time, distribution of hand scores.

## 8. Build order and checks

| Stage | Output | Check |
|---|---|---|
| A | Rules and scoring | Unit tests with known hands (29, 28, 0, flushes); all 12,994,800 hand and starter combinations against the published score distribution |
| B | Game flow | Thousands of random full games with 2 and 3 players, checking that cards and points always add up |
| C | Discard analysis and bots | Hard beats easy over many games; analysis agrees with well-known throws |
| D | Screens | Checked at iPhone SE, iPhone 15 and Pixel sizes |
| E | Networking | Two and three separate browsers play complete games through the real public relays, including dropping out and rejoining |
| F | Publishing | Live address loads, installs, and works offline |

## 9. Known limits

- Some mobile networks block direct phone-to-phone connections. With no relay server there is no way round that for those players, except switching to Wi-Fi. Settings has a field for a relay (TURN) server if you ever want one.
- The host's phone holds the deck. The app never shows it, but someone who modified the app could look.
- Everything is stored on each phone. Clearing browser data erases it, so Settings has backup and restore.
- Phones pause web apps in the background. If the host switches away for long, the game waits until they return.
