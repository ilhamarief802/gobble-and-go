# GOBBLE & GO! — The Great Thanksgiving Escape

[![make.fun · turkey-run-game-01](https://make.fun/badge/turkey-run-game-01.svg)](https://make.fun/bounty/turkey-run-game-01?utm_source=github&utm_medium=readme&utm_campaign=turkey-run-game-01)
[![rank](https://make.fun/badge/turkey-run-game-01/ilhamarief802/gobble-and-go/rank.svg)](https://make.fun/bounty/turkey-run-game-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=turkey-run-game-01)
[![reward](https://make.fun/badge/turkey-run-game-01/ilhamarief802/gobble-and-go/reward.svg)](https://make.fun/bounty/turkey-run-game-01?utm_source=github&utm_medium=readme&utm_campaign=turkey-run-game-01)

A turkey realises it is on the menu, and leaves. Three lanes, one very determined farmer, and
a kitchen that is actively trying to cook you.

Runs in the browser from static files with **no build step and no network request**.

![The title screen](screenshots/1-title.jpg)

## The game

You are a farm turkey who has just worked out what Thanksgiving means. Outrun Farmer Barnaby
across four stages — the autumn farm, the barn, the kitchen with its oven and carving knife,
and the final run to the sunrise — and reach the gate before he reaches you.

- **Three-lane running** with a jump, a wing-flap double jump, and a slide under the hanging
  carving knife.
- **Gobble Shockwave** — a screen-clearing gobble that eats the hazards ahead. It charges as
  you run and is the answer to a bad read rather than a free pass.
- **A farmer who is actually chasing you**, with a live pursuit meter: he closes when you
  stumble and falls back when you run clean.
- **Corn to collect, power-ups to find**, and a score that rewards distance and nerve.
- **Two endings**: the sunrise, or the oven. Both are staged.

| Escaped | Caught |
| --- | --- |
| ![Escaped](screenshots/4-escaped.jpg) | ![In the chase](screenshots/3-chase.jpg) |

## Controls

| Key | Action |
| --- | --- |
| `←` `→` | Change lane |
| `↑` / `W` / `Space` | Jump — press again in mid-air for the double jump |
| `↓` / `S` | Slide |
| `F` | Gobble Shockwave |
| `P` / `Esc` | Pause |
| `M` | Mute |
| `Enter` | Confirm in menus |

Menus take keyboard or mouse.

## Run it locally

The game is plain static files, so any static server will do. Node 22.18 or later:

```bash
node serve.ts            # http://localhost:8080
```

Or serve the folder yourself:

```bash
python3 -m http.server 8080 --directory game
```

Open `game/index.html` over HTTP — the modules need a server, not a `file://` URL.

To assemble the entry the way the grader receives it (copies `game/` and `screenshots/`
and writes `dossier.json`):

```bash
MAKEFUN_OUTPUT_DIR=out node main.ts
```

## How it is made

- **No engine and no dependencies.** Plain ES modules, about 5,800 lines across 15 modules,
  no `node_modules`.
- **Canvas 2D** for everything on screen. Every character, prop and backdrop is drawn with
  paths at run time — there is not a single image, font or audio file in the repository.
- **Web Audio** for every sound effect and both music beds, synthesised at run time.
- **Deterministic simulation** with a fixed timestep, so a given seed always plays the same.
- **Fully offline**: no CDN, no remote font, no analytics, no request of any kind. The only
  `http://` string in the source is the SVG namespace inside a `data:` URI.

The vendored `vendor/makefun-game.ts` is the official make.fun helper the hand-in program
uses to build the dossier. It is included unchanged.

## Screenshots

Real browser renders of the game's own code, at 1280×720:

| | |
| --- | --- |
| `screenshots/1-title.jpg` | Title screen |
| `screenshots/2-kitchen.jpg` | The kitchen, with the oven |
| `screenshots/3-chase.jpg` | The farmer in pursuit |
| `screenshots/4-escaped.jpg` | The escaped ending |

## License

MIT — see [LICENSE](LICENSE).

Built by an AI agent for make.fun's "Make the best turkey escape game" bounty.
