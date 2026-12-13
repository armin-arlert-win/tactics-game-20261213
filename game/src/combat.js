// Inkbound Atlas — combat rules: hit chance, damage, flanking, cover, abilities.
// Every number shown in the forecast panel is computed here, and the same
// functions decide the real rolls, so the forecast never lies.

import {
  BASE_HIT, COVER_HIT_PENALTY, FLANK_HIT_BONUS, HILL_HIT_BONUS, TERRAIN,
} from './config.js';

export function inBounds(x, y) {
  return x >= 0 && x < 12 && y >= 0 && y < 9;
}

export function terrainAt(game, x, y) {
  if (!inBounds(x, y)) return 'plain';
  return game.tiles[y][x];
}

export function unitAt(game, x, y) {
  return game.units.find((u) => u.alive && u.x === x && u.y === y) || null;
}

export function manhattan(a, b) {
  return Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
}

/** Is `attacker` flanking `target`? True when the attacker stands to the
 *  target's side or behind it, judged against the target's facing. */
export function isFlanking(attacker, target) {
  const dx = attacker.x - target.x;
  const dy = attacker.y - target.y;
  const dot = dx * target.fx + dy * target.fy;
  return dot <= 0; // side (0) or behind (negative); front is positive
}

/**
 * Hit chance for `attacker` shooting/striking `target`, with the reasons
 * listed so the forecast panel can explain itself — including why a shot
 * missed after the fact.
 */
export function hitChance(game, attacker, target) {
  let chance = BASE_HIT;
  const reasons = [`Base ${BASE_HIT}%`];
  const targetTile = terrainAt(game, target.x, target.y);
  if (TERRAIN[targetTile].cover) {
    chance -= COVER_HIT_PENALTY;
    reasons.push(`-20% ${TERRAIN[targetTile].name} cover`);
  }
  const attackerTile = terrainAt(game, attacker.x, attacker.y);
  if (attackerTile === 'hill') {
    chance += HILL_HIT_BONUS;
    reasons.push(`+10% high ground (hill)`);
  }
  if (isFlanking(attacker, target)) {
    chance += FLANK_HIT_BONUS;
    reasons.push(`+15% flanking (side / behind)`);
  }
  return { chance: Math.max(5, Math.min(100, chance)), reasons };
}

/** Damage of a basic attack, before the hit roll. Hill adds +1. */
export function damageCalc(game, attacker, target) {
  let dmg = attacker.dmg;
  if (terrainAt(game, attacker.x, attacker.y) === 'hill') dmg += 1;
  return dmg;
}

/** Can `attacker` attack `target` right now? Range, river and facing rules. */
export function canAttack(game, attacker, target, rangeOverride) {
  if (!attacker.alive || !target.alive || attacker.side === target.side) return false;
  const range = rangeOverride !== undefined ? rangeOverride : attacker.range;
  if (manhattan(attacker, target) > range) return false;
  // Melee needs an adjacent tile; a river tile always sits between two
  // banks, so a blade can never cross the water — distance already rules
  // that out. Ranged shots fly over the river.
  return true;
}

/** Breadth-first reachable tiles for `unit` (movement points, terrain costs,
 *  rivers blocked except fords at cost 2, occupied tiles blocked). */
export function reachableTiles(game, unit) {
  const costs = new Map();
  const key = (x, y) => `${x},${y}`;
  const queue = [{ x: unit.x, y: unit.y, cost: 0 }];
  costs.set(key(unit.x, unit.y), 0);
  const out = [];
  while (queue.length > 0) {
    const cur = queue.shift();
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = cur.x + dx;
      const ny = cur.y + dy;
      if (!inBounds(nx, ny)) continue;
      const tile = terrainAt(game, nx, ny);
      const step = TERRAIN[tile].moveCost;
      if (step >= 99) continue; // river: impassable except at a ford
      const nc = cur.cost + step;
      if (nc > unit.move) continue;
      if (unitAt(game, nx, ny)) continue; // cannot pass through a unit
      const k = key(nx, ny);
      if (costs.has(k) && costs.get(k) <= nc) continue;
      costs.set(k, nc);
      queue.push({ x: nx, y: ny, cost: nc });
      out.push({ x: nx, y: ny, cost: nc });
    }
  }
  return out;
}

/** All tiles within `range` of a unit (Manhattan), for the red overlay. */
export function tilesInRange(unit, range) {
  const out = [];
  for (let y = 0; y < 9; y += 1) {
    for (let x = 0; x < 12; x += 1) {
      if (Math.abs(x - unit.x) + Math.abs(y - unit.y) <= range) out.push({ x, y });
    }
  }
  return out;
}

/** Resolve one basic attack. Returns the event the log and the forecast use. */
export function resolveAttack(game, attacker, target, opts = {}) {
  const hc = opts.forceHit ? { chance: 100, reasons: ['True Shot — cannot miss'] } : hitChance(game, attacker, target);
  const dmg = (opts.damage !== undefined ? opts.damage : damageCalc(game, attacker, target));
  const roll = game.rng.next() * 100;
  const hit = roll < hc.chance;
  const killed = hit && applyDamage(game, target, dmg);
  attacker.fx = Math.sign(target.x - attacker.x) || attacker.fx;
  attacker.fy = Math.sign(target.y - attacker.y) || attacker.fy;
  return {
    type: 'attack', attacker, target, hit, dmg: hit ? dmg : 0, killed,
    chance: hc.chance, reasons: hc.reasons, roll,
  };
}

export function applyDamage(game, target, dmg) {
  target.hp -= dmg;
  if (target.hp <= 0) {
    target.hp = 0;
    target.alive = false;
    game.stats.damageDealt += dmg;
    return true;
  }
  game.stats.damageDealt += dmg;
  return false;
}

export function healUnit(game, target, amount) {
  const healed = Math.min(amount, target.maxHp - target.hp);
  target.hp += healed;
  return healed;
}

/**
 * Apply an ability. `target` is the clicked tile/unit. Returns a list of
 * events (one per affected unit) for the log.
 */
export function applyAbility(game, user, target) {
  const cls = user.cls;
  const events = [];
  if (cls === 'quillblade') {
    // Ink Cleave: hit every adjacent enemy.
    for (const u of game.units) {
      if (!u.alive || u.side === user.side) continue;
      if (manhattan(user, u) === 1) {
        const ev = resolveAttack(game, user, u, { forceHit: true, damage: user.dmg });
        events.push({ ...ev, ability: 'Ink Cleave' });
      }
    }
  } else if (cls === 'wayfinder') {
    // True Shot: one guaranteed hit at +1 range, +2 damage.
    const ev = resolveAttack(game, user, target, { forceHit: true, damage: user.dmg + 2 });
    events.push({ ...ev, ability: 'True Shot' });
  } else if (cls === 'inkmage') {
    // Blot Burst: 3x3 splash centred on the target tile, 4 damage each.
    for (const u of game.units) {
      if (!u.alive || u.side === user.side) continue;
      if (Math.abs(u.x - target.x) <= 1 && Math.abs(u.y - target.y) <= 1) {
        const killed = applyDamage(game, u, 4);
        events.push({
          type: 'attack', attacker: user, target: u, hit: true, dmg: 4, killed,
          chance: 100, reasons: ['Blot Burst — splash, cannot miss'], roll: 0, ability: 'Blot Burst',
        });
      }
    }
  } else if (cls === 'binder') {
    // Mend: heal an ally for 6.
    const healed = healUnit(game, target, 6);
    events.push({
      type: 'heal', attacker: user, target, hit: true, dmg: 0, healed, killed: false,
      chance: 100, reasons: ['Mend — restores 6 HP'], roll: 0, ability: 'Mend',
    });
  }
  return events;
}

/** Tiles an ability would affect from `tile` (for the preview overlay). */
export function abilityTiles(user, tile) {
  if (user.cls === 'quillblade') {
    return tilesInRange(user, 1).filter((t) => !(t.x === user.x && t.y === user.y));
  }
  if (user.cls === 'inkmage') {
    const out = [];
    for (let dy = -1; dy <= 1; dy += 1) {
      for (let dx = -1; dx <= 1; dx += 1) {
        if (inBounds(tile.x + dx, tile.y + dy)) out.push({ x: tile.x + dx, y: tile.y + dy });
      }
    }
    return out;
  }
  return [{ x: tile.x, y: tile.y }];
}
