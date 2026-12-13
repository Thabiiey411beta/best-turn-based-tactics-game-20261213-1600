// board.js — pure tactics logic, no rendering: Dijkstra movement over
// terrain costs, attack-range geometry, combat forecasts, and the enemy
// AI's move scoring. Everything here is deterministic given the seeded
// rng, and unit-testable in Node without a browser.

import { COLS, ROWS, TERRAIN, CLASSES } from './data.js';

export const key = (x, y) => x + ',' + y;
export const inBounds = (x, y) => x >= 0 && y >= 0 && x < COLS && y < ROWS;
export const manhattan = (a, b) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);

export function terrainAt(battle, x, y) {
  return TERRAIN[battle.map[y][x]] || TERRAIN['.'];
}
export function terrainChar(battle, x, y) { return battle.map[y][x]; }

// Effective attack range: hills extend ranged classes by one tile.
export function rangeOf(battle, unit) {
  const [lo, hi] = CLASSES[unit.cls].range;
  const bonus = hi > 1 ? terrainAt(battle, unit.x, unit.y).rangeBonus : 0;
  return [lo, hi + bonus];
}

export function canHitFrom(battle, unit, from, target) {
  const [lo, hi] = rangeOf(battle, { ...unit, x: from.x, y: from.y });
  const d = Math.abs(from.x - target.x) + Math.abs(from.y - target.y);
  return d >= lo && d <= hi;
}

// Dijkstra over terrain move costs. Occupied tiles block passage for
// enemies and stopping for everyone; allies may be passed through.
// Returns a Map of "x,y" -> {x, y, cost, prev} for every tile the unit
// can end its move on (including its start tile at cost 0).
export function reachable(battle, units, unit) {
  const mov = CLASSES[unit.cls].mov;
  const occupied = new Map();
  for (const u of units) if (u.hp > 0 && u !== unit) occupied.set(key(u.x, u.y), u);
  const best = new Map();
  const start = { x: unit.x, y: unit.y, cost: 0, prev: null };
  best.set(key(unit.x, unit.y), start);
  const queue = [start];
  while (queue.length) {
    queue.sort((a, b) => a.cost - b.cost);
    const cur = queue.shift();
    if (best.get(key(cur.x, cur.y)).cost < cur.cost) continue;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const x = cur.x + dx, y = cur.y + dy;
      if (!inBounds(x, y)) continue;
      const step = terrainAt(battle, x, y).move;
      if (step >= 99) continue;
      const blocker = occupied.get(key(x, y));
      if (blocker && blocker.side !== unit.side) continue;
      const cost = cur.cost + step;
      if (cost > mov) continue;
      const seen = best.get(key(x, y));
      if (!seen || cost < seen.cost) {
        const node = { x, y, cost, prev: cur };
        best.set(key(x, y), node);
        queue.push(node);
      }
    }
  }
  // Cannot end a move on an occupied tile (allies included).
  for (const k of [...best.keys()]) if (occupied.has(k)) best.delete(k);
  return best;
}

export function pathTo(reach, x, y) {
  const node = reach.get(key(x, y));
  if (!node) return null;
  const path = [];
  for (let n = node; n; n = n.prev) path.unshift({ x: n.x, y: n.y });
  return path;
}

// Every tile the unit could attack after moving (red overlay), and every
// enemy currently in range from a given tile.
export function threatTiles(battle, units, unit) {
  const reach = reachable(battle, units, unit);
  const [lo, hi] = CLASSES[unit.cls].range;
  const out = new Set();
  for (const tile of reach.values()) {
    const bonus = hi > 1 ? terrainAt(battle, tile.x, tile.y).rangeBonus : 0;
    for (let x = 0; x < COLS; x++) for (let y = 0; y < ROWS; y++) {
      const d = Math.abs(x - tile.x) + Math.abs(y - tile.y);
      if (d >= lo && d <= hi + bonus) out.add(key(x, y));
    }
  }
  return out;
}

export function targetsFrom(battle, units, unit, from) {
  return units.filter((u) => u.hp > 0 && u.side !== unit.side && canHitFrom(battle, unit, from, u));
}

// Combat forecast — the numbers the player sees before committing.
// Magic ignores armour; terrain def and avoid protect the defender.
// A speed lead of 4+ earns a follow-up strike. Crits triple damage.
export function forecast(battle, attacker, defender, from = attacker) {
  const a = CLASSES[attacker.cls], d = CLASSES[defender.cls];
  const magic = a.kind === 'magic';
  const terr = terrainAt(battle, defender.x, defender.y);
  const atkBonus = terrainAt(battle, from.x, from.y).name === 'Hill' ? 1 : 0;
  const raw = attacker.atk + atkBonus - (magic ? 0 : defender.def + terr.def);
  const dmg = Math.max(1, raw);
  const hit = Math.max(30, Math.min(100, 85 + (attacker.skl - defender.spd) * 4 - terr.avoid));
  const crit = Math.max(0, Math.min(40, attacker.skl - 4));
  const strikes = attacker.spd - defender.spd >= 4 ? 2 : 1;
  return { dmg, hit, crit, strikes, magic };
}

export function healAmount() { return 12; }

// Enemy AI: score every reachable tile by the best attack available from
// it (expected damage, kill bonus, focus on the wounded and the fragile),
// plus terrain safety, minus exposure to player threat. If nothing can be
// attacked, advance toward the nearest hero while preferring cover.
// Returns { to: {x,y}, target: unit|null }.
export function chooseEnemyMove(battle, units, unit, rng) {
  const reach = reachable(battle, units, unit);
  const heroes = units.filter((u) => u.hp > 0 && u.side === 'player');
  let best = null;
  for (const tile of reach.values()) {
    const terr = terrainAt(battle, tile.x, tile.y);
    const targets = targetsFrom(battle, units, unit, tile);
    let score = terr.def * 2.2 + terr.avoid * 0.06 + terr.heal * 0.8;
    score -= tile.cost * 0.15;
    let target = null;
    for (const t of targets) {
      const f = forecast(battle, unit, t, tile);
      const expected = f.dmg * f.strikes * (f.hit / 100) * (1 + f.crit / 100);
      let s = expected * 3;
      if (f.dmg * f.strikes >= t.hp) s += 60;               // secure the kill
      s += (1 - t.hp / t.maxHp) * 14;                        // focus the wounded
      if (CLASSES[t.cls].kind === 'staff') s += 10;          // hunt the healer
      if (CLASSES[t.cls].kind === 'magic' || CLASSES[t.cls].kind === 'bow') s += 6;
      // Counterattack risk: standing in range of a strong reply hurts.
      if (canHitFrom(battle, t, t, tile)) {
        const back = forecast(battle, t, { ...unit, x: tile.x, y: tile.y });
        s -= back.dmg * back.strikes * (back.hit / 100) * 1.6;
      }
      if (!target || s > target.score) target = { unit: t, score: s };
    }
    if (target) score += 100 + target.score;
    else {
      const nearest = Math.min(...heroes.map((h) => Math.abs(h.x - tile.x) + Math.abs(h.y - tile.y)));
      score -= nearest * 4;
      // The warlord holds his keep until heroes close in.
      if (unit.cls === 'warlord' && nearest > 5) score -= tile.cost * 6;
    }
    score += rng.range(0, 1.5); // seeded tie-break, keeps AI from mirroring
    if (!best || score > best.score) best = { to: { x: tile.x, y: tile.y }, target: target ? target.unit : null, score };
  }
  return best;
}

// Initiative order: fastest first; ties broken by side then name so the
// order is stable and readable on the turn-order bar.
export function initiative(units) {
  return units
    .filter((u) => u.hp > 0)
    .slice()
    .sort((a, b) => b.spd - a.spd || (a.side === b.side ? a.name.localeCompare(b.name) : a.side === 'player' ? -1 : 1));
}
