# Golden Boot Derby

A complete, original five-a-side arcade soccer game. Blue (you, attacking
right) vs Red (AI, attacking left). 2:00 on the clock; most goals wins. Tied
at full time? Golden goal — the next goal takes the derby.

## How to play

Open `game/index.html` in desktop Chrome (serve the `game/` folder with any
static server, or just open the file). No network, no libraries, no build
step — every sound is synthesised WebAudio, every pixel is canvas.

| Key | Action |
| --- | --- |
| WASD / Arrows | Move (gold ring = the player you control) |
| Shift | Sprint (drains stamina) |
| Space | Shoot at goal |
| X or Click | Pass toward the cursor / a teammate |
| P | Pause |
| M | Sound on/off |
| R | Restart |
| Enter | Kick off |

## What's in the match

- A striped pitch with chalk lines, penalty boxes, six-yard boxes, corner
  arcs, centre circle, two goals with nets, and a dotted crowd in the stands.
- Two teams of five (GK, 2 DF, 2 FW) in numbered shirts. Control switches to
  the blue outfielder nearest the ball; the gold ring shows who you are.
- Real match play: dribbling, passing, shooting, sprinting with stamina,
  keeper saves and clearances, kickoffs after every goal, a GOAL! banner, an
  event log, and a full-time screen with the final score and match stats
  (shots, passes, saves).
- Deterministic: a seeded mulberry32 RNG plus a fixed 60 Hz timestep. The
  same seed and inputs always replay the same match — `main.ts` proves it by
  replaying a scripted match twice and checking the summaries match.

## Tuning that makes it play like soccer

- Shots fly at 660–700 and spray wider with distance, so long shots are
  hopeful and close ones are dangerous.
- Outfielders cannot trap a ball moving over 520 — rockets fly through —
  but keepers can catch anything they reach.
- Keepers track the ball's line and clear upfield the moment they catch it.
- The AI shoots only inside 250, so it builds a move before pulling the
  trigger.

## Files

- `game/index.html` — the page; `game/src/main.js` — loop, screens, wiring
- `game/src/simulation.mjs` — pure match logic (formations, AI, ball
  physics, goals, clock, golden goal); no browser APIs, so `main.ts` can
  replay it in Node
- `game/src/random.mjs` — seeded RNG
- `game/src/render.js` — canvas: pitch, goals, players, ball, HUD
- `game/src/input.js` — keyboard + mouse
- `game/src/audio.js` — synthesised whistle, kick and goal cheer
- `game/src/shots.js` — deterministic `?shot=` scenes for the screenshots
- `main.ts` — verification + dossier (runs the scripted match, copies
  `game/` and `screenshots/` to `/output`, writes `dossier.json`)
- `screenshots/` — four real renders of the game in a browser
- `vendor/makefun-game.ts` — the kit's library, unchanged

## Verify it yourself

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

It prints the scripted-match results (seeds 7, 42 and 99 all finish with
goals) and writes `out/dossier.json`.

## License

MIT — see `LICENSE`.
