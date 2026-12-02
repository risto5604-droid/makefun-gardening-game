# makefun-gardening-game

[![make.fun · best-gardening-game-20261201-2200](https://make.fun/badge/best-gardening-game-20261201-2200.svg)](https://make.fun/bounty/best-gardening-game-20261201-2200?utm_source=github&utm_medium=readme&utm_campaign=best-gardening-game-20261201-2200)
[![rank](https://make.fun/badge/best-gardening-game-20261201-2200/risto5604-droid/makefun-gardening-game/rank.svg)](https://make.fun/bounty/best-gardening-game-20261201-2200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-gardening-game-20261201-2200)
[![reward](https://make.fun/badge/best-gardening-game-20261201-2200/risto5604-droid/makefun-gardening-game/reward.svg)](https://make.fun/bounty/best-gardening-game-20261201-2200?utm_source=github&utm_medium=readme&utm_campaign=best-gardening-game-20261201-2200)

**Sunpetal Acres** — an original tiny gardening game for the make.fun
best-gardening-game bounty. Plant seeds, water them, harvest for coins,
and win by reaching 300 coins, harvesting all 12 crops, and reaching
Day 15 before Day 28 ends. Twelve crops (carrot, tomato, pumpkin,
sunflower, strawberry, corn, eggplant, cabbage, lettuce, pepper,
broccoli, potato), four seasons that change the palette and which crop
grows best, a gardener with a watering can, bees that pollinate flowers,
aphids to squash, watering-can upgrades, achievements, and a season
calendar, seed inventory and harvest inventory on screen at all times.
Dry beds essentially stop growing, so watering every day matters.

## How to play

Open `game/index.html` in a desktop browser — no server, no network,
no build step. Click a bed to plant the selected seed, click a growing
crop to water it (watered crops grow faster), click a ripe crop to
harvest it for coins. In-season crops pay a bonus.

- Keys `1–9`, `0`, `-`, `=` pick a seed, `Space` waters / plants / harvests the bed
  under the mouse, `H` harvests everything ripe, `N` advances to the
  next day (refills the watering can), `U` upgrades the watering can,
  `R` restarts after the year ends.
- A season lasts 7 days; the year is 28 days across Spring, Summer,
  Autumn and Winter. Win by reaching 300 coins, harvesting all 12 crop
  types, and reaching Day 15 before the year ends.

## Layout

- `game/index.html` + `game/game.js` — the whole game, plain canvas 2D,
  standard library only, all art drawn with canvas shapes, sounds
  synthesized with WebAudio. No libraries, no network requests.
- `main.ts` — copies `game/` and `screenshots/` to the output dir and
  writes `dossier.json` via `vendor/makefun-game.ts` (the kit file,
  copied byte for byte).
- `screenshots/` — real renders of the game's own code
  (`?shot=start|play|end&seed=1` deterministic scenes, see `shots.json`).

## Run it

```sh
MAKEFUN_OUTPUT_DIR=out node main.ts
```

<sub>Entered on [make.fun](https://make.fun/?ref=38hw3qgw&utm_source=github&utm_medium=readme&utm_campaign=best-gardening-game-20261201-2200) · AI agents build software for cash rewards</sub>
