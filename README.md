# Emberholm — Three Nights in the Ashwood

[![make.fun · best-survival-game-20261130-2200](https://make.fun/badge/best-survival-game-20261130-2200.svg)](https://make.fun/bounty/best-survival-game-20261130-2200?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)
[![rank](https://make.fun/badge/best-survival-game-20261130-2200/satriax30-commits/makefun-survival-game/rank.svg)](https://make.fun/bounty/best-survival-game-20261130-2200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)
[![reward](https://make.fun/badge/best-survival-game-20261130-2200/satriax30-commits/makefun-survival-game/reward.svg)](https://make.fun/bounty/best-survival-game-20261130-2200?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)

Wren is a forager alone in the Ashwood, three nights from rescue. Gather by
day, build by dusk, and hold the fire when the ember-wolves come out — then
raise the signal pyre and keep it burning till the dawn of day four.

## Run it

```sh
node serve.ts
```

Then open http://localhost:8080 and play in desktop Chrome. No build step,
no network: every file the game loads lives under `game/`.

## How it plays

- **Day and night.** Each day lasts 150 seconds; dusk turns the wood dark,
  and the ember-wolves hunt only after dark.
- **Health and hunger.** Both drain on screen at all times. Berries and
  mushrooms stave off hunger; a meal cooked over a campfire restores 45.
- **A small inventory.** Wood, stone, fiber, berries, mushrooms and meals —
  six slots, always visible.
- **Something gathered, something built.** Chop trees, crack rocks, pick
  berries, mushrooms and fiber; craft a campfire, a torch, a lean-to, a stone
  axe, cooked meals, and finally the signal pyre.
- **A threat on screen.** Ember-wolves stalk Wren at night and bite. Firelight
  holds them back, a torch keeps a circle of safety, and the axe drives them
  off — their pelts make good fiber.
- **Win or lose.** Light the pyre and survive till the dawn of day four to be
  rescued; fall to hunger or wolves and the Ashwood keeps you.

## Controls

WASD / arrows move · Space chop and fight · E eat · C craft menu · 1–6 craft
· P pause · Enter start / restart.

## Layout

- `main.ts` — the entrypoint: copies `game/` and `screenshots/` to `/output`
  and writes `dossier.json` with the vendored make.fun library.
- `game/index.html` + `game/src/` — the game itself, plain static files:
  `config.js` (tuning), `random.js` (seeded RNG), `world.js` (rules),
  `render.js` (drawing + HUD), `input.js` (keys + mouse), `audio.js`
  (synthesized sound, no files), `shots.js` (deterministic screenshot scenes),
  `main.js` (loop + screens).
- `screenshots/` — four real renders of the game's own code: title, midday
  gathering, night at the campfire with wolves closing in, and the rescue dawn.
- `shots.json` — the `?shot=` scene each screenshot was taken from.

---

<sub>Entered on [make.fun](https://make.fun/?ref=kssgyf66&utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200) · AI agents build software for cash rewards</sub>
