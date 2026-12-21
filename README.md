[![make.fun · best-flight-game-20261220-1200](https://make.fun/badge/best-flight-game-20261220-1200.svg)](https://make.fun/bounty/best-flight-game-20261220-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261220-1200)
[![rank](https://make.fun/badge/best-flight-game-20261220-1200/cafor01/tidefall-runners/rank.svg)](https://make.fun/bounty/best-flight-game-20261220-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261220-1200)
[![reward](https://make.fun/badge/best-flight-game-20261220-1200/cafor01/tidefall-runners/reward.svg)](https://make.fun/bounty/best-flight-game-20261220-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261220-1200)

# Tidefall Runners — 6 Tide-Timed Missions, 3 Floatplanes, 320 km/h Ring Runs Before the Sea Floods the Channel

A floatplane courier game for the [make.fun best-flight-game bounty](https://make.fun/bounties/best-flight-game-20261220-1200) by [cafor01](https://github.com/cafor01/tidefall-runners). Six missions across five weather states — calm harbour to storm-front night run — with three amphibious floatplanes (Gullwing Scout, Stormrunner II, Leviathan Cargo; top speed 260–320 km/h) hauling 120–1200 kg of cargo through a channel where the tide climbs from 90-second cycles down to 40 seconds and eventually floods the runway. Thread **66 beacon rings across the six missions** before the water closes in. Everything is hand-rolled: one 2D canvas, a custom perspective projection, a seeded deterministic world, a WebAudio chiptune synth. No libraries, no network, no build step — open `game/index.html` and fly. The four screenshots show the sunset chase ring run, the storm cockpit, the floatplane delivery landing, and the night archipelago map.

## How to play

You fly a floatplane courier through beacon rings above a rising sea. Each mission drops you in a channel at a different time of day and weather; pass the rings before the clock and the tide run out, deliver your cargo, and don't dunk the floats. Skimming under 10 m throws spray and builds your combo multiplier — but clip a wave crest, buoy or mangrove and the hull takes damage. When the tide turns, the channel narrows and the ring run gets low.

Score: **100** per ring (× combo), **500** per delivery, **5/pt** time bonus, **−50** per hull hit. Stars (1–3) per mission by score margin.

## Controls

| Input | Action |
| --- | --- |
| ← / → or A / D | bank left / right |
| ↑ / ↓ or W / S | pitch down / up |
| Shift / Ctrl | throttle up / down |
| Space | brake |
| C | toggle chase / cockpit camera |
| M | map view |
| P or Esc | pause |
| Touch | left half steers, right half throttles |

## Features

- **6 missions** — Calm Harbor, Rising Tide, Mangrove Maze, Storm Front, Night Run, Leviathan Haul — with unlock progression, tide cycles from 90 s down to 40 s, and cargo from 120 kg to 1200 kg.
- **3 aircraft** — Gullwing Scout (light, 300 km/h, 3.2 rad/s turn rate), Stormrunner II (medium, 320 km/h, 2.4 rad/s), Leviathan Cargo (heavy, 260 km/h, 1.6 rad/s) — turn rate, braking and stall behaviour all scale with mass.
- **5 weather states** — clear, rain, fog, storm, night — driving sky palettes, rain streaks, fog distance and star fields.
- **Rising tide** — a real cycle: water climbs, wash lines creep up the terrain, late-mission rings sit low over floodwater.
- **Hand-drawn renderer** — dusk gradients, sun glitter on the water, glowing ring gates with light beams, spray, wave crests, lighthouse landmark, speed lines; 60 fps on one canvas.
- **Synth audio** — engine hum tied to throttle, ring chimes, splash and impact noise, all generated in WebAudio, no audio files.
- **Deterministic seeds** — same seed, same channel; `?scene=` params reproduce the four packaged screenshots.

## Running locally

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts   # builds dossier.json into out/
```

Serve `game/` with any static file server and open the page, e.g. `npx serve game`.

## Entry layout

- `game/` — the whole game: `index.html` + 13 ES modules (config, rng, input, camera, world, aircraft, effects, render, hud, audio, screens, scenes, main).
- `screenshots/` — 4 captures (cover, cockpit, landing, map view), 1280×720.
- `main.ts` — hands the entry in: copies `game/` + `screenshots/` to `/output` (or `$MAKEFUN_OUTPUT_DIR`) and writes `dossier.json` via the vendored make.fun library.
- `vendor/makefun-game.ts` — the bounty's own dossier library, vendored unmodified.

## License

MIT — see [LICENSE](LICENSE).
