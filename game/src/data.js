// Static campaign data for Ashen Banner: terrain, the five heroes who
// persist across all three battles, the enemy roster, and the maps.
// Maps are 11 columns by 8 rows; one character per tile.

export const COLS = 11;
export const ROWS = 8;
export const TILE = 76;

export const TERRAIN = {
  '.': { name: 'Plain', move: 1, def: 0, avoid: 0, heal: 0, blurb: 'Open ground. No cover.' },
  F: { name: 'Forest', move: 2, def: 1, avoid: 20, heal: 0, blurb: 'Pines grant +1 DEF and +20 avoid.' },
  H: { name: 'Hill', move: 2, def: 1, avoid: 10, heal: 0, blurb: 'High ground: +1 DEF, +10 avoid, +1 ATK and +1 range for ranged weapons.' },
  '~': { name: 'River', move: 99, def: 0, avoid: 0, heal: 0, blurb: 'Swift water. Impassable except at the bridge.' },
  B: { name: 'Bridge', move: 1, def: 0, avoid: 0, heal: 0, blurb: 'A plank bridge over the river. No cover — do not linger.' },
  T: { name: 'Fort', move: 2, def: 2, avoid: 15, heal: 4, blurb: 'Old stonework: +2 DEF, +15 avoid, restores 4 HP each round.' },
  V: { name: 'Village', move: 1, def: 1, avoid: 10, heal: 5, blurb: 'Shelter and supplies: +1 DEF, +10 avoid, restores 5 HP each round.' },
};

// weapon: sword | spear | bow | magic | staff | axe
// kind drives the baked sprite; magic ignores armour; staff heals.
export const HEROES = [
  { id: 'rowan', name: 'Rowan', cls: 'Knight', weapon: 'sword', maxHp: 30, atk: 11, def: 6, spd: 5, skl: 7, mov: 4, minRange: 1, maxRange: 1,
    blurb: 'Captain of the Ashen Banner. A wall of teal and gold who holds the bridge alone.' },
  { id: 'sella', name: 'Sella', cls: 'Spearman', weapon: 'spear', maxHp: 26, atk: 10, def: 4, spd: 7, skl: 8, mov: 5, minRange: 1, maxRange: 1,
    blurb: 'Fastest feet in the company. Her spear finds the gap in any shield wall.' },
  { id: 'wren', name: 'Wren', cls: 'Archer', weapon: 'bow', maxHp: 21, atk: 10, def: 2, spd: 8, skl: 10, mov: 4, minRange: 2, maxRange: 3,
    blurb: 'A pinewood hunter. Deadly from a hilltop, fragile up close — keep her screened.' },
  { id: 'odo', name: 'Odo', cls: 'Mage', weapon: 'magic', maxHp: 19, atk: 13, def: 1, spd: 6, skl: 8, mov: 4, minRange: 1, maxRange: 2,
    blurb: 'His ember magic ignores armour entirely. Brutes and warlords fear him most.' },
  { id: 'mira', name: 'Mira', cls: 'Cleric', weapon: 'staff', maxHp: 22, atk: 4, def: 3, spd: 7, skl: 6, mov: 4, minRange: 1, maxRange: 2, heal: 12,
    blurb: 'Her staff restores 12 HP to a wounded ally. The enemy knows it — guard her.' },
];

export const ENEMY_TYPES = {
  raider: { name: 'Raider', cls: 'Raider', weapon: 'axe', maxHp: 24, atk: 9, def: 3, spd: 7, skl: 6, mov: 5, minRange: 1, maxRange: 1,
    blurb: 'A river-bandit with a notched axe and nothing to lose.' },
  brute: { name: 'Brute', cls: 'Brute', weapon: 'axe', maxHp: 38, atk: 13, def: 4, spd: 3, skl: 5, mov: 3, minRange: 1, maxRange: 1,
    blurb: 'Slow, huge, and hard to shift. Magic and arrows wear him down.' },
  hexer: { name: 'Hexer', cls: 'Hexer', weapon: 'magic', maxHp: 20, atk: 11, def: 1, spd: 6, skl: 7, mov: 4, minRange: 1, maxRange: 2,
    blurb: 'A curse-slinger whose hexes ignore armour. Kill her first.' },
  crossbow: { name: 'Crossbow', cls: 'Crossbowman', weapon: 'bow', maxHp: 22, atk: 10, def: 2, spd: 5, skl: 9, mov: 4, minRange: 2, maxRange: 3,
    blurb: 'A patient shot from the far bank. He cannot answer a blade at arm\u2019s length.' },
  vex: { name: 'Vex', cls: 'Warlord', weapon: 'boss', maxHp: 46, atk: 15, def: 7, spd: 6, skl: 9, mov: 4, minRange: 1, maxRange: 1,
    blurb: 'The horned warlord of the Ashen Keep. He waits on his throne until you come within reach.' },
};

export const BATTLES = [
  {
    name: 'Battle I — The Ford at Dusk',
    short: 'The Ford at Dusk',
    objective: 'Objective: rout the enemy force',
    par: 8,
    seed: 20261213,
    intro: 'Raiders hold the far bank. Cross the bridge, hold the fort, and break them before dark.',
    map: [
      '..F..~..F..',
      '.H...~...H.',
      '...F.~.F...',
      '..V..B..T..',
      '...F.~.F...',
      '.H...~...H.',
      '..F..~..F..',
      '....V~.....',
    ],
    heroes: { rowan: [3, 3], sella: [3, 4], wren: [1, 2], odo: [1, 5], mira: [0, 3] },
    enemies: [
      { type: 'raider', x: 7, y: 2 },
      { type: 'raider', x: 7, y: 5 },
      { type: 'brute', x: 8, y: 3 },
      { type: 'crossbow', x: 9, y: 1 },
      { type: 'raider', x: 8, y: 6 },
    ],
  },
  {
    name: 'Battle II — Pines of the Fallen',
    short: 'Pines of the Fallen',
    objective: 'Objective: rout the enemy force',
    par: 10,
    seed: 20261214,
    intro: 'An ambush among the pines. Use the forest and the old forts; watch for the hexer.',
    map: [
      'F.F..F..F.F',
      '.FF.T..FF..',
      '..F...F..H.',
      'H..FF...F..',
      '.V.F..T.F..',
      '..F..F...F.',
      '.FF...FF.T.',
      'F..H..V..F.',
    ],
    heroes: { rowan: [2, 6], sella: [3, 7], wren: [1, 7], odo: [4, 7], mira: [1, 5] },
    enemies: [
      { type: 'raider', x: 7, y: 3 },
      { type: 'raider', x: 8, y: 5 },
      { type: 'brute', x: 8, y: 2 },
      { type: 'hexer', x: 9, y: 4 },
      { type: 'crossbow', x: 10, y: 1 },
      { type: 'raider', x: 6, y: 1 },
    ],
  },
  {
    name: 'Battle III — The Ashen Keep',
    short: 'The Ashen Keep',
    objective: 'Objective: rout the enemy force — slay Vex',
    par: 12,
    seed: 20261215,
    intro: 'Vex waits above his ruined keep, ringed by brutes, hexers and crossbows. End it.',
    map: [
      'T..F...F..T',
      '..T..V..T..',
      '.F...T...F.',
      '...H...H...',
      '..F..T..F..',
      '.H...V...H.',
      '..F.....F..',
      'T...V...T..',
    ],
    heroes: { rowan: [5, 6], sella: [4, 7], wren: [3, 7], odo: [7, 7], mira: [6, 7] },
    enemies: [
      { type: 'vex', x: 5, y: 0 },
      { type: 'brute', x: 4, y: 2 },
      { type: 'brute', x: 6, y: 2 },
      { type: 'hexer', x: 3, y: 1 },
      { type: 'hexer', x: 7, y: 1 },
      { type: 'crossbow', x: 2, y: 0 },
      { type: 'crossbow', x: 8, y: 0 },
    ],
  },
];
