// data.js — the whole rulebook as data: unit classes, terrain, and the
// three battles of the Ashen Banner campaign. No logic lives here; board.js
// reads these tables, so a new battle is a new map string, not new code.

export const COLS = 11;
export const ROWS = 8;

// Terrain: move = movement points to enter, def = damage soaked while
// standing there, avoid = hit-chance penalty for attackers, heal = HP
// restored at the start of the unit's turn, rangeBonus = extra attack
// range for ranged classes standing there.
export const TERRAIN = {
  '.': { name: 'Plain',   move: 1, def: 0, avoid: 0,  heal: 0, rangeBonus: 0 },
  'F': { name: 'Forest',  move: 2, def: 1, avoid: 20, heal: 0, rangeBonus: 0 },
  'H': { name: 'Hill',    move: 2, def: 1, avoid: 10, heal: 0, rangeBonus: 1 },
  '~': { name: 'River',   move: 99, def: 0, avoid: 0, heal: 0, rangeBonus: 0 },
  'B': { name: 'Bridge',  move: 1, def: 0, avoid: 0,  heal: 0, rangeBonus: 0 },
  'T': { name: 'Fort',    move: 2, def: 2, avoid: 15, heal: 4, rangeBonus: 0 },
  'V': { name: 'Village', move: 1, def: 1, avoid: 10, heal: 5, rangeBonus: 0 },
};

// Unit classes. range is [min, max] in Manhattan tiles. spd drives the
// initiative turn order; skl drives hit and crit; mov is movement points.
// kind picks the baked sprite, the attack animation and the sound.
export const CLASSES = {
  knight:   { label: 'Knight',   hp: 30, atk: 11, def: 6, spd: 5, skl: 7, mov: 4, range: [1, 1], kind: 'sword',  blurb: 'Armoured wall. Soaks hits, holds chokes.' },
  spear:    { label: 'Spearman', hp: 26, atk: 10, def: 4, spd: 7, skl: 8, mov: 5, range: [1, 1], kind: 'spear',  blurb: 'Fast feet, long reach, first to the fight.' },
  archer:   { label: 'Archer',   hp: 21, atk: 10, def: 2, spd: 8, skl: 10, mov: 4, range: [2, 3], kind: 'bow',   blurb: 'Strikes from three tiles. Hills extend her.' },
  mage:     { label: 'Mage',     hp: 19, atk: 13, def: 1, spd: 6, skl: 8, mov: 4, range: [1, 2], kind: 'magic',  blurb: 'Ignores armour. Fragile as paper.' },
  cleric:   { label: 'Cleric',   hp: 22, atk: 4,  def: 3, spd: 7, skl: 6, mov: 4, range: [1, 2], kind: 'staff',  blurb: 'Mends 12 HP from two tiles away.' },
  raider:   { label: 'Raider',   hp: 24, atk: 9,  def: 3, spd: 7, skl: 6, mov: 5, range: [1, 1], kind: 'axe',    blurb: 'Ash-raider. Quick, reckless, everywhere.' },
  brute:    { label: 'Brute',    hp: 38, atk: 13, def: 4, spd: 3, skl: 5, mov: 3, range: [1, 1], kind: 'axe',    blurb: 'A walking siege engine. Kite him.' },
  hexer:    { label: 'Hexer',    hp: 20, atk: 11, def: 1, spd: 6, skl: 7, mov: 4, range: [1, 2], kind: 'magic',  blurb: 'Ash-magic that melts armour.' },
  crossbow: { label: 'Crossbow', hp: 22, atk: 10, def: 2, spd: 5, skl: 9, mov: 4, range: [2, 3], kind: 'bow',    blurb: 'Picks at your back line from range.' },
  warlord:  { label: 'Warlord',  hp: 46, atk: 15, def: 7, spd: 6, skl: 9, mov: 4, range: [1, 1], kind: 'sword',  blurb: 'Vex the Ashen. End him, end the war.' },
};

// The five who carry the banner. They persist across battles: HP carries
// over (villages and the cleric matter), and kills earn levels.
export const HEROES = [
  { id: 'rowan', name: 'Rowan', cls: 'knight' },
  { id: 'sella', name: 'Sella', cls: 'spear' },
  { id: 'wren',  name: 'Wren',  cls: 'archer' },
  { id: 'odo',   name: 'Odo',   cls: 'mage' },
  { id: 'mira',  name: 'Mira',  cls: 'cleric' },
];

// Three battles, each a map that ends: rout the enemy force. Deployment
// tiles are [col, row]. Enemy lists name class + tile; the warlord is the
// final battle's boss but the rout rule still applies to his whole force.
export const BATTLES = [
  {
    name: 'Battle I — The Ford at Dusk',
    objective: 'Rout the raiders holding the ford',
    seed: 1201,
    map: [
      '....F..F...',
      '.FF....H.F.',
      '....~~.....',
      '.H..~~..F..',
      '....BB.....',
      '.F..~~..H..',
      '....~~..F..',
      '..V....F.T.',
    ],
    deploy: [[1, 3], [2, 4], [0, 4], [1, 5], [0, 3]],
    enemies: [
      { cls: 'raider', name: 'Raider', at: [7, 4] },
      { cls: 'raider', name: 'Raider', at: [8, 3] },
      { cls: 'crossbow', name: 'Crossbow', at: [9, 5] },
      { cls: 'brute', name: 'Brute', at: [8, 4] },
      { cls: 'raider', name: 'Raider', at: [9, 2] },
    ],
  },
  {
    name: 'Battle II — Pines of the Fallen',
    objective: 'Clear the pinewood ambush',
    seed: 2402,
    map: [
      '.FF..F..FF.',
      'F...F.H...F',
      '..F....F...',
      '.H..TT...H.',
      '....TT..F..',
      '..F....F...',
      'F...H...F.F',
      '.FF..V..FF.',
    ],
    deploy: [[0, 3], [1, 4], [0, 5], [1, 3], [0, 4]],
    enemies: [
      { cls: 'raider', name: 'Raider', at: [6, 3] },
      { cls: 'raider', name: 'Raider', at: [7, 5] },
      { cls: 'hexer', name: 'Hexer', at: [8, 4] },
      { cls: 'crossbow', name: 'Crossbow', at: [9, 3] },
      { cls: 'brute', name: 'Brute', at: [7, 4] },
      { cls: 'raider', name: 'Raider', at: [9, 6] },
    ],
  },
  {
    name: 'Battle III — The Ashen Keep',
    objective: 'Defeat Vex the Ashen and his guard',
    seed: 3603,
    map: [
      '..F..T..F..',
      '.H...T...H.',
      '....FFF....',
      '.F.......F.',
      '....H.H....',
      '.V..F.F..V.',
      '....FFF....',
      '..F.....F..',
    ],
    deploy: [[4, 7], [5, 6], [3, 7], [6, 7], [5, 7]],
    enemies: [
      { cls: 'warlord', name: 'Vex', at: [5, 1] },
      { cls: 'brute', name: 'Brute', at: [4, 2] },
      { cls: 'brute', name: 'Brute', at: [6, 2] },
      { cls: 'hexer', name: 'Hexer', at: [3, 1] },
      { cls: 'hexer', name: 'Hexer', at: [7, 1] },
      { cls: 'crossbow', name: 'Crossbow', at: [2, 3] },
      { cls: 'crossbow', name: 'Crossbow', at: [8, 3] },
    ],
  },
];
