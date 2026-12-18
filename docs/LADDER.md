# The family ladder: how hard each one is

Measured on 2026-12-18 with `scripts/ladder.ts`. Source of every number: that script's output, on the styles in `src/ai/family.ts` at that date.

## What is measured

Each opponent plays a fixed yardstick, the plain "Hard" computer player, in games to 121, swapping who sits first every game. The figure is how often the yardstick wins. Lower means the opponent is harder. A figure of 50 means "as good as the Hard computer player".

| Step | Opponent | Yardstick wins | Games | How they differ |
|---|---|---|---|---|
| 1 | Jack | 59.9 % | 6,000 | Slips most often (slip 0.365) |
| 2 | Adam | 58.2 % | 6,000 | slip 0.31 |
| 3 | Simon | 55.8 % | 6,000 | slip 0.25 |
| 4 | Rachel | 54.3 % | 6,000 | slip 0.185 |
| 5 | Helena | 52.0 % | 6,000 | slip 0.105 |
| 6 | Richard | 50.1 % | 6,000 | Never slips |
| 7 | The Muggins | 16.3 % | 2,500 | Never slips, takes missed points, starts 20 ahead |

For comparison, the same yardstick against the plain computer players (300 games each, so rougher): Easy 84 %, Medium 56 %, Hard 52 %. So Jack, the first step, sits a little below Medium and far above Easy.

With 6,000 games a figure is good to about 1.3 points either way, so neighbours on the ladder are close but in the right order. The steps are small on purpose: cribbage has a lot of luck, and the whole distance between a decent player and a perfect one is only about ten points of win rate.

## How the difficulty is made

- Everyone on the ladder knows the best throw and thinks the pegging through to the last card (`deepPlay` in `src/ai/bot.ts`: it pictures 36 hands the other player might hold and plays each one out).
- What changes is one dial, `slip`, set by `rung(slip, mug)` in `src/ai/family.ts`. A player pegs by rule of thumb that share of the time (`hasty`), and settles for a throw that is nearly as good with a looseness of twice that (`loose`).
- Nobody sees cards they should not, and the deal is never fixed.
- The Muggins cannot be made much better than Richard by skill alone, because Richard already never slips. So he gets a head start, `HEAD_START` in `src/ai/family.ts`, shown on the board from the first cut and told to the player before the game.

## Choosing the head start

The yardstick's wins against the Muggins at other head starts (2,500 games each):

| Head start | Yardstick wins |
|---|---|
| 10 | 31.2 % |
| 15 | 22.5 % |
| 20 (chosen) | 16.3 % |
| 25 | 11.3 % |
| 30 | 6.6 % |

At 20, a player as good as the Hard computer player beats him about one game in six. The game engine allows at most a quarter of the game (30 of 121).

## To measure again

After changing any opponent's style or the head start:

```powershell
npx tsx scripts/ladder.ts 6000
```

About 5 minutes per opponent on this computer when nothing else is running, 8 to 9 with four runs side by side. To run them side by side, name the opponents, for example `npx tsx scripts/ladder.ts 6000 jack,adam`. The opponents must come out in order, highest figure first. Then update the tables above.

Things found on the way:
- Thinking the pegging through is worth about 0.1 of a point a deal over the Hard player's shorter look ahead, which is under one point of win rate. Most of the ladder's spread comes from the slips.
- Slips are costly: a slip of 0.7 already loses to the yardstick three games in four.
- Running tests or other heavy work at the same time makes the browser tests that play a whole game run out of time. Measure first, test after.
