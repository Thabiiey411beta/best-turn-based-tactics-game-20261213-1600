// Pure board logic: terrain lookup, Dijkstra movement over terrain
// costs, weapon ranges, combat forecasts, and the enemy AI scorer.
// Nothing here touches the renderer, so every rule is testable alone.
import { COLS, ROWS, TERRAIN } from './data.js';

export const key = (x, y) => x + ',' + y;
export const inBounds = (x, y) => x >= 0 && y >= 0 && x < COLS && y < ROWS;
export const manhattan = (a, b) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
export const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

export function terrainAt(map, x, y) {
  if (!inBounds(x, y)) return TERRAIN['~'];
  return TERRAIN[map[y][x]] || TERRAIN['.'];
}
export function terrainChar(map, x, y) {
  return inBounds(x, y) ? map[y][x] : '~';
}

export function unitAt(units, x, y) {
  return units.find((u) => u.alive && u.x === x && u.y === y) || null;
}

// Dijkstra over terrain movement costs. Allies may be passed through,
// enemies block entirely, and nobody may stop on an occupied tile.
// Returns a Map of "x,y" -> { x, y, cost, path } including the start.
export function reachableTiles(unit, units, map) {
  const best = new Map();
  const start = { x: unit.x, y: unit.y, cost: 0, path: [{ x: unit.x, y: unit.y }] };
  best.set(key(unit.x, unit.y), start);
  const queue = [start];
  while (queue.length) {
    queue.sort((a, b) => a.cost - b.cost);
    const cur = queue.shift();
    if (cur.cost > (best.get(key(cur.x, cur.y)) || cur).cost) continue;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = cur.x + dx;
      const ny = cur.y + dy;
      if (!inBounds(nx, ny)) continue;
      const terr = terrainAt(map, nx, ny);
      if (terr.move >= 99) continue;
      const occupant = unitAt(units, nx, ny);
      if (occupant && occupant.side !== unit.side) continue;
      const cost = cur.cost + terr.move;
      if (cost > unit.mov) continue;
      const k = key(nx, ny);
      const prev = best.get(k);
      if (!prev || cost < prev.cost) {
        const node = { x: nx, y: ny, cost, path: [...cur.path, { x: nx, y: ny }] };
        best.set(k, node);
        queue.push(node);
      }
    }
  }
  // Occupied tiles are pass-through only (except the unit's own start).
  for (const [k, node] of [...best.entries()]) {
    const occupant = unitAt(units, node.x, node.y);
    if (occupant && occupant !== unit) best.delete(k);
  }
  return best;
}

// Breadth-first distance over passable terrain, ignoring units. The AI
// uses this to advance around rivers and forests instead of hugging
// the nearest bank.
export function distanceField(sources, map) {
  const dist = new Map();
  const queue = [];
  for (const s of sources) {
    dist.set(key(s.x, s.y), 0);
    queue.push({ x: s.x, y: s.y, d: 0 });
  }
  while (queue.length) {
    const cur = queue.shift();
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = cur.x + dx;
      const ny = cur.y + dy;
      if (!inBounds(nx, ny) || dist.has(key(nx, ny))) continue;
      if (terrainAt(map, nx, ny).move >= 99) continue;
      dist.set(key(nx, ny), cur.d + 1);
      queue.push({ x: nx, y: ny, d: cur.d + 1 });
    }
  }
  return dist;
}

// Ranged weapons gain +1 maximum range (and +1 attack) on a hill.
export function effectiveRange(unit, map, fromX = unit.x, fromY = unit.y) {
  const hill = terrainChar(map, fromX, fromY) === 'H';
  const ranged = unit.maxRange > 1;
  return {
    min: unit.minRange,
    max: unit.maxRange + (hill && ranged ? 1 : 0),
    hillBonus: hill ? 1 : 0,
  };
}

export function inWeaponRange(unit, target, map, fromX = unit.x, fromY = unit.y) {
  const r = effectiveRange(unit, map, fromX, fromY);
  const d = Math.abs(fromX - target.x) + Math.abs(fromY - target.y);
  return d >= r.min && d <= r.max;
}

export function targetsFrom(unit, units, map, fromX = unit.x, fromY = unit.y) {
  return units.filter(
    (u) => u.alive && u.side !== unit.side && inWeaponRange(unit, u, map, fromX, fromY),
  );
}

export function healTargetsFrom(unit, units, map, fromX = unit.x, fromY = unit.y) {
  if (!unit.heal) return [];
  return units.filter(
    (u) => u.alive && u.side === unit.side && u.hp < u.maxHp &&
      inWeaponRange(unit, u, map, fromX, fromY),
  );
}

// One side of a combat forecast: damage per strike, strike count from
// the speed lead, hit and crit chances against the defender's tile.
export function strikeForecast(attacker, defender, map, fromX = attacker.x, fromY = attacker.y) {
  const defTerr = terrainAt(map, defender.x, defender.y);
  const hillBonus = terrainChar(map, fromX, fromY) === 'H' ? 1 : 0;
  const ignoresArmour = attacker.weapon === 'magic';
  const armour = ignoresArmour ? 0 : defender.def + defTerr.def;
  const damage = Math.max(1, attacker.atk + hillBonus - armour);
  const strikes = attacker.spd - defender.spd >= 4 ? 2 : 1;
  const hit = clamp(85 + (attacker.skl - defender.spd) * 4 - defTerr.avoid, 30, 100);
  const crit = clamp(attacker.skl - 4, 0, 40);
  const expected = damage * strikes * (hit / 100) * (1 + 2 * (crit / 100));
  return { damage, strikes, hit, crit, expected, lethal: damage * strikes >= defender.hp };
}

export function combatForecast(attacker, defender, map) {
  const atk = strikeForecast(attacker, defender, map);
  const canCounter = inWeaponRange(defender, attacker, map) && defender.weapon !== 'staff';
  const counter = canCounter ? strikeForecast(defender, attacker, map) : null;
  return { atk, counter };
}

// Enemy AI: score every reachable tile. Attacking tiles earn their
// expected damage plus bonuses for a kill, for focusing the wounded,
// and for hunting the cleric, mage and archer; the expected
// counterattack is subtracted. Safe tiles earn terrain cover. With no
// attack available the unit advances along the terrain distance field
// toward the nearest hero. Seeded jitter breaks ties.
export function chooseEnemyAction(unit, units, map, rng) {
  const heroes = units.filter((u) => u.alive && u.side === 'hero');
  if (!heroes.length) return { type: 'wait' };
  // Vex holds his throne until a hero comes within five tiles.
  if (unit.id.startsWith('vex')) {
    const nearest = Math.min(...heroes.map((h) => manhattan(unit, h)));
    if (nearest > 5) return { type: 'wait', hold: true };
  }
  const reach = reachableTiles(unit, units, map);
  const field = distanceField(heroes, map);
  let best = null;
  for (const node of reach.values()) {
    const terr = terrainAt(map, node.x, node.y);
    const cover = terr.def * 2 + terr.avoid / 10 + terr.heal * 1.5;
    const targets = targetsFrom(unit, units, map, node.x, node.y);
    if (targets.length) {
      for (const target of targets) {
        const f = strikeForecast(unit, target, map, node.x, node.y);
        let score = f.expected * 3 + cover;
        if (f.damage * f.strikes >= target.hp) score += 45;
        score += (1 - target.hp / target.maxHp) * 22;
        if (target.weapon === 'staff') score += 16;
        else if (target.weapon === 'magic') score += 11;
        else if (target.weapon === 'bow') score += 8;
        if (inWeaponRange(target, unit, map, target.x, target.y) && target.weapon !== 'staff') {
          const counter = strikeForecast(target, unit, map, target.x, target.y);
          // The counter only lands if this unit fails to kill first.
          const killChance = f.damage * f.strikes >= target.hp ? f.hit / 100 : 0;
          score -= counter.expected * 2.2 * (1 - killChance);
          if (counter.damage * counter.strikes >= unit.hp) score -= 18;
        }
        score += rng.range(0, 1.5);
        if (!best || score > best.score) {
          best = { type: 'attack', score, node, targetId: target.id };
        }
      }
    } else {
      const d = field.get(key(node.x, node.y));
      const advance = d === undefined ? -60 : -d * 6;
      const score = advance + cover * 0.7 + rng.range(0, 1.5);
      if (!best || score > best.score) {
        best = { type: 'move', score, node, targetId: null };
      }
    }
  }
  if (!best) return { type: 'wait' };
  if (best.type === 'move' && best.node.x === unit.x && best.node.y === unit.y) {
    return { type: 'wait', node: best.node };
  }
  return best;
}
