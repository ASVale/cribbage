# Are the cards random?

Checked on 2026-12-18. Short answer: yes. Every order of the pack is exactly as likely as every other, nothing about the
game or the players feeds into it, and 27 million dealt cards show no unevenness of any kind.

No amount of dealing can *prove* randomness on its own, so the case rests on three things together: where the
randomness comes from, the rule that turns it into a shuffled pack, and a large measurement as a cross-check.

## 1. Where it comes from

`crypto.getRandomValues`, the phone's own secure random source (the one browsers use for encryption keys). The app
asks it for fresh numbers for **every shuffle**: the pack you cut for deal, any re-cut, and every deal
(`secureDice` in `src/net/codes.ts`).

## 2. How a pack is shuffled

`shuffledWith` in `src/engine/rng.ts`: pick any of the 52 cards for the last place, any of the remaining 51 for the
next, and so on. Each run of picks gives a different order and each order comes from exactly one run of picks, so if
each pick is even, all 52 x 51 x ... x 1 orders are equally likely. `src/engine/fair.test.ts` checks this exactly for
a small pack (24 runs of picks, 24 different orders).

Each pick is exactly even: a raw number that would make some cards a hair likelier than others is thrown away and
another drawn (`diceFrom`, tested for every die size from 1 to 52).

## 3. Nothing else decides a card

All shuffles go through one function (`shuffle` in `src/engine/game.ts`). A test feeds it the same dice and changes
everything else: the seed, who is playing (a person, the computer, the Muggins), the scores, the Muggins's head start.
The cards come out identical every time. Computer players only ever receive what a person in their seat would see
(`viewFor`; checked by `checkNoLeaks` in the network tests), so they cannot know your cards or the pack.

## 4. The measurement

`npx tsx scripts/fairness.ts 120000` plays whole games through the real engine and inspects every deal before anyone
acts. "Chance" is how often truly random cards would look at least this uneven; anything from about 1 % to 99 % is
ordinary, and with eleven tests one or two near 5 % is expected.

| Test | Secure dice (the app) | Seeded shuffle (tests) |
|---|---|---|
| Games / deals / cards | 120,000 / 2,114,707 / 27,491,191 | 120,000 / 2,113,824 / 27,479,712 |
| Every card equally often in each of 13 places | 11.1 % | 73.8 % |
| Turned-up card, cutting only at top, bottom or middle | 4.4 % | 64.1 % |
| Cut for deal | 80.3 % | 42.6 % |
| Cards dealt to you | 77.6 % | 98.7 % |
| Cards dealt to the computer | 54.7 % | 62.9 % |
| Your first card against the other player's | 83.5 % | 87.8 % |
| Your first card against your first card next deal | 36.6 % | 46.1 % |
| How often each hand score comes up, you | 97.0 % | 41.4 % |
| How often each hand score comes up, computer | 31.2 % | 86.3 % |
| Average hand, you against computer (exact maths: 4.7692) | 4.7661 v 4.7675, 64.5 % | 4.7710 v 4.7737, 36.2 % |
| Average hand, whoever is ahead against behind | 4.7674 v 4.7665, 78.3 % | 4.7707 v 4.7734, 40.4 % |
| Fives dealt, you against computer | 975,136 v 974,767, 79.2 % | 976,475 v 975,807, 63.3 % |
| Games opening with a deal already seen | 0 | 0 |

The expected score figures come from working through all 12,994,800 possible hands, not from a book.

**Would these tests notice cheating?** `npx tsx scripts/fairness.ts 20000 rigged` forces one pick in a hundred. Seven
of the card tests then report a chance of 0.000 % (for example 18,893 against an expected 663). So a 1 % tilt is caught
with a fraction of the data.

## What was found and changed

Before this check, a game drew **one** secure 32-bit number at the start and every shuffle followed from it
(mulberry32). The cards were just as even (right-hand column above), but only about 4.3 billion different games were
possible out of a practically endless number, and in principle somebody with the know-how could have worked out the
rest of a game from the cards they had seen. Nobody was favoured and nothing in the app did this, but "completely
random" should not have an asterisk, so every shuffle now draws fresh. Tests and tools still pass a seed and no dice,
which replays the same game on purpose.

## Not random, on purpose

- **The daily hand** is the same six cards for everyone that day, so results can be compared.
- **Daily play-out and practice positions** start from set cards; the rest of the pack is shuffled as above.
- **Where you cut** is your choice. It cannot help you: the order of the pack is unknown and even (the turned-up card
  test above cuts only at the top, bottom or middle and still comes out even).
- **The Muggins's 20 points** are a head start on the board, shown before you begin. His cards are dealt like anyone's.
- **The shuffle you watch** (and shake the phone for) is the ritual, not the randomness. How long or how hard you
  shake changes nothing. The order of the pack is drawn from the secure source at the moment of the deal, as in
  section 2, whether the shuffle is shown or switched off.

## Limits

- In an online game the host's phone shuffles. A host running a doctored copy of the app could cheat; the other phones
  cannot check the shuffle. Play with people you would play with at a table.
- This rests on the phone's secure random source doing its job, as all encryption on the phone does.
- The measurement is two-player games. Three-player games use the same shuffle function.

## Re-checking

After touching dealing, cutting or the dice: `npx vitest run src/engine/fair.test.ts`, then
`npx tsx scripts/fairness.ts 120000` (about 20 minutes) and `npx tsx scripts/fairness.ts 20000 rigged`, and update the
table.
