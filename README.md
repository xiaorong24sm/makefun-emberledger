# EMBERLEDGER — Spend Momentum, Redraw the Battlefield

[![make.fun bounty](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600)
[![rank](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/xiaorong24sm/makefun-emberledger/rank.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600)
[![reward](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/xiaorong24sm/makefun-emberledger/reward.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600)

A turn-based tactics game where the battlefield itself is a resource.
Earn shared **Momentum** from kills, ley tiles and rallies, then spend it
mid-battle to **RAISE** walls (-3), **FLOOD** tiles (-3) and **IGNITE**
forests (-2). Hovering a tile shows its reshape price chip and a ghost of the
new terrain;
every attack shows hit %, damage, counterattack and a KILL marker before
you commit. Red dashed arrows forecast every foe attack next phase in
order — upkeep included (shields drop, fire burns 3, slow ticks), and
forecast damage and counterattacks land, so later foes retarget the
fallen, walk through counter-kills, and lethal chains are marked (every
intent chip shows damage and hit %; the chain assumes hits land, so a
miss reroutes later foes) — and
corner badges forecast foe specials (ignite, flood, raise, heal) on the
exact tile, with a line back to the foe who will cast it — move, wall
or flood to break the plan. Allies stand on gold ellipses, foes in red
diamonds, the escort under a triangle, so sides read by shape, not
colour alone. Battle 1 coaches in the log until your first reshape. Undo a move, toggle 1x/2x battle speed,
and if a sealed battle stalls for 3 turns the ledger offers a hint and
surrender instead of a softlock. Beat par with no losses for three stars.
The campaign atlas scouts each battle before you commit — a route-preview
mini-map (spawns, foes, objective) plus counter tips for its foes — and
reads your squad's synergy (ranged count, healer, cheap reshapes,
Momentum engine) as you pick six. Codex entries for foes carry counters.

## The numbers (all real, all in `game/src/data.js`)

- **12 battles** — rout, seize, defend, escort and survive objectives,
  each with a par turn count and 3-star rating.
- **24 unit types** = 12 player classes (each with a Momentum ability)
  + 12 enemy types (each with a distinct AI behaviour: kiting slingers,
  wound-hunting hounds, wall-raising sappers, healing shamans, a boss).
- **84 collection** = 24 codex entries (field classes, defeat foes)
  + 24 relics (draft 1 of 3 after victories, all with real effects)
  + 36 medals (lifetime stat goals with progress bars).
- Plus a date-seeded **Daily Ledger** and an **Endless Margin** wave mode,
  both feeding the same collection. Completion % is shown on every screen.

12 battles · 24 unit types · 84 = 24 + 24 + 36. The equation balances.

## How it plays

- 10x8 grid, 2 AP per unit (move + attack / ability / move twice).
- Terrain matters: forest cover (-20% to be hit), high ground (+10% hit,
  +1 damage), water (+40% to be hit, slows, douses fire, conducts
  lightning), burning tiles (3 damage per turn), walls block sight.
- Momentum: start 4 (6 in battles 1-3, 10 and 12), cap 10, +2 per
  kill, +1 per ally on a ley tile.
  Max 2 reshapes per turn — spend it where it redraws the fight.
- All 24 unit types are procedural canvas characters (distinct
  silhouettes, weapons, facing, idle/walk animation); terrain is
  textured and animated. Keyboard and mouse, synthesized WebAudio
  (no assets; sparse menu music, layered battle music), reduced-motion
  respected, fuzz-safe save.

## Run it

Static files, no build, no dependencies: serve `game/` and open
`index.html`. `node main.ts` (with `MAKEFUN_OUTPUT_DIR` set) assembles
the make.fun dossier from `game/` + `screenshots/`.

## Layout

- `game/src/data.js` — terrain, 24 unit types, 12 battles, 24 relics, 36 medals
- `game/src/sim.js` — movement, line of sight, previews, reshaping, objectives
- `game/src/ai.js` — twelve enemy behaviours, enemy phase, intent forecast
- `game/src/render.js` — board, right info rail, action bar, spec strip, screens
- `game/src/save.js` — profile, collection accounting, medal awards, draft
- `game/src/audio.js` — synthesized sfx + layered menu/battle D-minor music
- `game/src/main.js` — input, screen flow, animation, screenshot staging

MIT licensed. Original code, names and art; no external assets or libraries.
