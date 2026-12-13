# best-turn-based-tactics-game-20261213-1600

[![make.fun · best-turn-based-tactics-game-20261213-1600](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)
[![rank](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/Thabiiey411beta/best-turn-based-tactics-game-20261213-1600/rank.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)
[![reward](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/Thabiiey411beta/best-turn-based-tactics-game-20261213-1600/reward.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)

# Ashen Banner

A complete turn-based tactics campaign for the desktop browser. Five heroes —
Rowan the knight, Sella the spearman, Wren the archer, Odo the mage and Mira
the cleric — fight three battles against the Ashen force: the ford at dusk, a
pinewood ambush, and the Ashen Keep itself, where Vex the horned warlord waits.

Every unit acts on an **initiative turn order** (fastest first, shown on the
turn-order bar), moving over an 11×8 grid where terrain is a real decision:
forests cost movement but grant defence and avoid, hills extend ranged units
and add attack, rivers block everything but the bridge, and forts and villages
heal whoever holds them. Blue tiles show where the active hero can move, red
tiles mark foes in range, and every attack opens a **combat forecast** —
damage, strikes, hit and crit chances, lethality, and the counterattack you
are about to eat — before you commit. Speed leads earn follow-up strikes,
magic ignores armour, archers cannot shoot adjacent foes, and Mira mends from
two tiles away. Heroes keep their HP and earn levels between battles, so
bringing everyone home matters; each victory is star-rated on rounds and
survivors.

The enemy AI scores every tile it can reach: expected damage, kill security,
focus on the wounded, hunting your cleric and mage, counterattack risk, and
terrain cover — and Vex holds his keep until you close in.

## Play

Open `game/index.html` in a desktop browser (or serve the `game/` folder with
any static server). No network, no build step.

- **Click** a blue tile to move, a red foe to see the forecast, **Attack** to strike
- **Wait** ends a unit's turn; **Undo move** takes a move back before acting
- **Arrow keys + Enter** play by keyboard; **Tab** inspects units, **W** waits,
  **Esc** cancels, **M** mutes, **R** restarts the battle

## How it is built

Original work, split into clearly-named modules under `game/src/`:

| File | Job |
| --- | --- |
| `game/index.html` | Page shell: masthead, stage, controls |
| `game/style.css` | Layout and page styling |
| `game/src/data.js` | The rulebook as data: classes, terrain, three battle maps |
| `game/src/board.js` | Pure tactics logic: Dijkstra movement, ranges, forecasts, enemy AI scoring |
| `game/src/textures.js` | Every sprite baked once at load via Pixi Graphics `generateTexture` |
| `game/src/audio.js` | Synthesized Web Audio: pitched feedback ladder, no audio files |
| `game/src/rng.js` | Seeded PRNG so battles and AI tie-breaks are reproducible |
| `game/src/game.js` | PixiJS scene, HUD, turn flow, combat animation, screenshot staging (`?shot=1..4`) |
| `game/vendor/` | PixiJS 7.4.2 and GSAP 3.12.5, vendored locally |

All entities render as preloaded PixiJS Sprites with anchor points and
tinting, animated with GSAP tweens. Every player tap fires three feedback
channels together: particles and floating text, squash/stretch and micro-shake,
and a pitched Web Audio sound.

`main.ts` is the competition entry point: it copies `game/` and
`screenshots/` to `MAKEFUN_OUTPUT_DIR` (or `/output`) and writes
`dossier.json` via the kit's `buildDossier` in `vendor/makefun-game.ts`.
Output is deterministic across runs.
