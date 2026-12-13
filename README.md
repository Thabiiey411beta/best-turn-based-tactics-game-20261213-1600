# best-turn-based-tactics-game-20261213-1600

[![make.fun · best-turn-based-tactics-game-20261213-1600](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)
[![rank](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/Thabiiey411beta/best-turn-based-tactics-game-20261213-1600/rank.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)
[![reward](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/Thabiiey411beta/best-turn-based-tactics-game-20261213-1600/reward.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)

## Ashen Banner

A single-player, turn-based tactics campaign in the browser. Command five
heroes — Rowan the knight, Sella the spearman, Wren the archer, Odo the mage
and Mira the cleric — through three battles: the ford at dusk, an ambush in
the pines, and the ruined keep of the horned warlord Vex.

Every unit, hero and enemy alike, acts once per round in initiative order
(fastest first), shown as chips along the top of the screen. Heroes persist
across battles: hit points carry over (with a small recovery between
battles, and the fallen returning at half strength), and experience levels
them up. The enemy AI scores every tile it can reach — expected damage,
kill bonuses, focusing the wounded, hunting your cleric, counterattack risk
and terrain cover — before it moves.

Terrain matters: forests and forts grant defence and avoid, hills extend
ranged weapons and add attack, villages and forts restore health each
round, and the river can only be crossed at the bridge. Combat is forecast
before you commit — damage, strikes from a speed lead, hit and crit chances,
lethal warnings and the counterattack you will take.

All artwork is baked once at load into PixiJS sprites (hooded figures per
weapon class, detailed terrain, panels, particles) and animated with GSAP
tweens. Every tap answers with particles and floating text, a squash or
shake, and a synthesised Web Audio cue. No network, no image or audio files;
PixiJS and GSAP are vendored locally.

## How to play

Open `game/index.html` in a desktop browser (or serve the `game/` folder).

- On a hero's turn, blue tiles are reachable (terrain costs apply; allies
  can be passed through, enemies block). Click one to move along the path.
- Red foes are in weapon range; green allies can be healed by Mira. Click
  one to see the combat or healing forecast, then Attack/Heal or Cancel.
- **Wait** ends the turn; **Undo move** takes the move back.
- Keys: arrow keys + Enter for the cursor, `W` wait, `Esc` cancel/undo,
  `Tab` inspect the next unit, `M` mute, `R` restart the battle.
- Rout the enemy force in each battle. Victory is rated with up to three
  stars for survivors and speed. Defeat lets you retry the battle with your
  company exactly as it entered.

Combat rules: hit chance is 85 + (skill − speed) × 4 − terrain avoid,
clamped to 30–100; crit chance is skill − 4 (clamped 0–40) for triple
damage; damage is attack (+1 from a hill) minus defence and terrain, and
magic ignores armour; a speed lead of 4 or more strikes twice; a surviving
defender counterattacks if the attacker is in its range. All rolls use a
seeded generator, so battles are reproducible.

## Modules

| File | Role |
| --- | --- |
| `game/index.html` | Page shell; loads vendored PixiJS/GSAP and the game module |
| `game/style.css` | Dark navy/teal page frame around the 1280×748 stage |
| `game/src/game.js` | Turn flow, rendering, input, combat animation, AI turns, screenshot staging |
| `game/src/board.js` | Pure logic: Dijkstra movement, ranges, forecasts, enemy AI scoring |
| `game/src/data.js` | Terrain table, heroes, enemy roster, three 11×8 battle maps |
| `game/src/textures.js` | Bakes every sprite once via PIXI.Graphics + generateTexture |
| `game/src/audio.js` | Web Audio synthesised sound effects, no audio files |
| `game/src/rng.js` | Seeded mulberry32 generator for reproducible battles |
| `game/vendor/` | Vendored PixiJS 7.4.2 and GSAP 3.12.5 (minified) |
| `main.ts` | Copies `game/` + `screenshots/` to the output dir, writes `dossier.json` |
| `vendor/makefun-game.ts` | make.fun dossier library (vendored) |
| `screenshots/` | Four staged renders of the game (`?shot=1..4`) |
