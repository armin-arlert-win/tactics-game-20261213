// Inkbound Atlas — enemy AI: move toward the nearest cartographer, strike when
// in range, prefer the weakest target. Also computes the intent line shown
// above each enemy so the player can read the next move.

import { canAttack, hitChance, manhattan, reachableTiles, resolveAttack, unitAt } from './combat.js';
import { TERRAIN } from './config.js';

/** Shortest path (BFS) from `from` toward `to`, avoiding occupied tiles. */
export function pathToward(game, from, to) {
  const key = (x, y) => `${x},${y}`;
  const prev = new Map();
  const queue = [{ x: from.x, y: from.y }];
  prev.set(key(from.x, from.y), null);
  while (queue.length > 0) {
    const cur = queue.shift();
    if (cur.x === to.x && cur.y === to.y) break;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = cur.x + dx;
      const ny = cur.y + dy;
      if (nx < 0 || nx >= 12 || ny < 0 || ny >= 9) continue;
      const tile = game.tiles[ny][nx];
      if (TERRAIN[tile].moveCost >= 99) continue;
      if (unitAt(game, nx, ny) && !(nx === from.x && ny === from.y)) continue;
      const k = key(nx, ny);
      if (prev.has(k)) continue;
      prev.set(k, cur);
      queue.push({ x: nx, y: ny });
    }
  }
  if (!prev.has(key(to.x, to.y))) return null;
  const path = [];
  let cur = { x: to.x, y: to.y };
  while (cur) {
    path.unshift(cur);
    cur = prev.get(key(cur.x, cur.y));
  }
  return path;
}

/** The living player units, weakest first. */
export function livingPlayers(game) {
  return game.units.filter((u) => u.alive && u.side === 'player');
}

/** Where this enemy would move and whom it would hit, for the intent line. */
export function computeIntent(game, enemy) {
  const players = livingPlayers(game);
  if (players.length === 0) return 'No prey left';
  // Already in range? Strike the weakest in range.
  const inRange = players.filter((p) => canAttack(game, enemy, p));
  if (inRange.length > 0) {
    const prey = inRange.slice().sort((a, b) => a.hp - b.hp)[0];
    const hc = hitChance(game, enemy, prey);
    return `Attack ${prey.name} · ${enemy.dmg} dmg · ${hc.chance}%`;
  }
  const nearest = players.slice().sort((a, b) => manhattan(enemy, a) - manhattan(enemy, b))[0];
  return `Advance on ${nearest.name}`;
}

/**
 * Run one enemy's turn: walk toward the nearest player, then strike the
 * weakest player in range. Returns the events for the log.
 */
export function enemyAct(game, enemy) {
  const events = [];
  const players = livingPlayers(game);
  if (players.length === 0) return events;
  const nearest = players.slice().sort((a, b) => manhattan(enemy, a) - manhattan(enemy, b))[0];
  // Step 1: move as close as the legs allow, stopping just outside attack range.
  const reach = reachableTiles(game, enemy);
  let bestTile = null;
  let bestDist = manhattan(enemy, nearest);
  for (const t of reach) {
    const d = Math.abs(t.x - nearest.x) + Math.abs(t.y - nearest.y);
    if (d < bestDist) { bestDist = d; bestTile = t; }
  }
  if (bestTile) {
    events.push({ type: 'move', attacker: enemy, from: { x: enemy.x, y: enemy.y }, to: bestTile });
    enemy.x = bestTile.x;
    enemy.y = bestTile.y;
    enemy.fx = Math.sign(nearest.x - enemy.x) || enemy.fx;
    enemy.fy = Math.sign(nearest.y - enemy.y) || enemy.fy;
  }
  // Step 2: strike the weakest player in range, if any.
  const inRange = livingPlayers(game).filter((p) => canAttack(game, enemy, p));
  if (inRange.length > 0) {
    const prey = inRange.slice().sort((a, b) => a.hp - b.hp)[0];
    events.push(resolveAttack(game, enemy, prey));
  }
  return events;
}
