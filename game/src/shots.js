// Inkbound Atlas — screenshot scenes. Each one plays the real rules forward
// from a seeded start with a simple autopilot (move toward the nearest ink
// creature, strike the weakest in range, spend an ability when it clearly
// pays), so every frame is what a short game really looks like and the same
// seed always gives the same frame.

import { MAPS } from './maps.js';
import {
  abilityTiles, canAttack, manhattan, reachableTiles,
} from './combat.js';
import {
  advanceTurn, checkEnd, createGame, currentUnit, endPlayerTurn, loadMap,
  nextMap, runEnemyTurn, startCampaign, tryAbility, tryAttack, tryMove,
} from './main.js';

function aliveEnemies(game) {
  return game.units.filter((u) => u.alive && u.side === 'enemy');
}

function alivePlayers(game) {
  return game.units.filter((u) => u.alive && u.side === 'player');
}

function nearestEnemy(game, unit) {
  const enemies = aliveEnemies(game);
  if (enemies.length === 0) return null;
  return enemies.slice().sort((a, b) => manhattan(unit, a) - manhattan(unit, b))[0];
}

/** Move `unit` to the reachable tile closest to its prey, preferring cover. */
function stepToward(game, unit, prey) {
  const reach = reachableTiles(game, unit);
  if (reach.length === 0) return false;
  let best = null;
  let bestScore = Infinity;
  for (const t of reach) {
    const d = Math.abs(t.x - prey.x) + Math.abs(t.y - prey.y);
    const tile = game.tiles[t.y][t.x];
    const coverBonus = tile === 'forest' || tile === 'ruins' ? -0.6 : tile === 'hill' ? -0.4 : 0;
    const score = d + coverBonus;
    if (score < bestScore) { bestScore = score; best = t; }
  }
  if (!best) return false;
  return tryMove(game, unit, best);
}

function weakestInRange(game, unit, rangeOverride) {
  const inRange = aliveEnemies(game).filter((e) => canAttack(game, unit, e, rangeOverride));
  if (inRange.length === 0) return null;
  return inRange.slice().sort((a, b) => a.hp - b.hp)[0];
}

/** One full player turn for `unit`, played by the autopilot. */
function autoPlayerTurn(game, unit) {
  if (!unit || !unit.alive || unit.side !== 'player') return;
  // Binder mends a hurt ally first, walking to them when out of range.
  if (unit.cls === 'binder' && unit.abilityCd === 0) {
    const hurt = alivePlayers(game)
      .filter((p) => p.hp < p.maxHp)
      .sort((a, b) => (a.hp / a.maxHp) - (b.hp / b.maxHp))[0];
    if (hurt) {
      if (manhattan(unit, hurt) <= unit.range) {
        tryAbility(game, unit, hurt);
        return;
      }
      stepToward(game, unit, hurt);
      if (manhattan(unit, hurt) <= unit.range) {
        tryAbility(game, unit, hurt);
        return;
      }
    }
  }
  // Inkmage bursts a cluster of two or more.
  if (unit.cls === 'inkmage' && unit.abilityCd === 0) {
    for (let y = 0; y < 9; y += 1) {
      for (let x = 0; x < 12; x += 1) {
        if (manhattan(unit, { x, y }) > unit.range) continue;
        const caught = aliveEnemies(game).filter((e) => Math.abs(e.x - x) <= 1 && Math.abs(e.y - y) <= 1);
        if (caught.length >= 2) {
          tryAbility(game, unit, { x, y });
          return;
        }
      }
    }
  }
  // Quillblade cleaves when two or more stand adjacent.
  if (unit.cls === 'quillblade' && unit.abilityCd === 0) {
    const adjacent = aliveEnemies(game).filter((e) => manhattan(unit, e) === 1);
    if (adjacent.length >= 2) {
      tryAbility(game, unit, unit);
      return;
    }
  }
  // Walk up and strike the weakest in range.
  let prey = nearestEnemy(game, unit);
  if (!prey) return;
  if (!weakestInRange(game, unit)) stepToward(game, unit, prey);
  const target = weakestInRange(game, unit);
  if (target) {
    // Wayfinder spends True Shot on a target a normal arrow would not kill.
    if (unit.cls === 'wayfinder' && unit.abilityCd === 0 && target.hp > unit.dmg) {
      tryAbility(game, unit, target);
      return;
    }
    tryAttack(game, unit, target);
  }
}

/** Advance the game by one turn, whoever's turn it is. */
function autoStep(game) {
  const unit = currentUnit(game);
  if (!unit) return false;
  if (unit.side === 'enemy') {
    runEnemyTurn(game);
  } else {
    autoPlayerTurn(game, unit);
    if (game.screen === 'play' && currentUnit(game) === unit) endPlayerTurn(game);
  }
  return game.screen === 'play';
}

/** Run the autopilot until `stop` says so, or `maxSteps` turns pass. */
function runUntil(game, stop, maxSteps) {
  for (let i = 0; i < maxSteps; i += 1) {
    if (stop(game)) return true;
    if (!autoStep(game)) return false;
    if (checkEnd(game)) return game.screen !== 'play';
  }
  return stop(game);
}

function selectForForecast(game) {
  // Find a player unit whose turn it is (or the current unit) with an enemy
  // in attack range, and point the hover at the weakest such enemy.
  for (let tries = 0; tries < 40; tries += 1) {
    const unit = currentUnit(game);
    if (unit && unit.side === 'player') {
      const target = weakestInRange(game, unit);
      if (target) {
        game.selectedId = unit.id;
        game.hover = { x: target.x, y: target.y };
        game.cursor = { x: target.x, y: target.y };
        return true;
      }
    }
    if (!autoStep(game)) return false;
  }
  return false;
}

/**
 * Set `game` to the named scene and return the screen to draw.
 * start: title over the deployed map 1. play: mid-battle, a unit selected
 * with move/attack overlays and a forecast. ability: map 2, the Inkmage
 * targeting Blot Burst. end: the victory screen after map 3.
 */
export function stageShot(name, game) {
  if (name === 'play') {
    startCampaign(game);
    runUntil(game, (g) => g.round >= 2, 60);
    selectForForecast(game);
    return { screen: 'play' };
  }
  if (name === 'ability') {
    game.mode = 'campaign';
    game.mapIndex = 1;
    game.stats = { turns: 0, unitsLost: 0, damageDealt: 0, kills: 0 };
    game.screen = 'play';
    loadMap(game, MAPS[1]);
    // Play until the Inkmage's turn, then walk her into burst range.
    runUntil(game, (g) => {
      const unit = currentUnit(g);
      if (!unit || unit.side !== 'player' || unit.cls !== 'inkmage') return false;
      const prey = nearestEnemy(g, unit);
      if (!prey) return false;
      if (manhattan(unit, prey) <= unit.range) return true;
      return false;
    }, 120);
    const mage = game.units.find((u) => u.alive && u.cls === 'inkmage');
    const unit = currentUnit(game);
    if (mage && unit === mage && mage.abilityCd === 0) {
      // Step her closer if a burst target is just out of reach.
      const prey = nearestEnemy(game, mage);
      if (prey && manhattan(mage, prey) > mage.range) stepToward(game, mage, prey);
      // Aim the burst at the densest cluster in range.
      let bestTile = null;
      let bestCount = 0;
      for (let y = 0; y < 9; y += 1) {
        for (let x = 0; x < 12; x += 1) {
          if (manhattan(mage, { x, y }) > mage.range) continue;
          const caught = aliveEnemies(game).filter((e) => Math.abs(e.x - x) <= 1 && Math.abs(e.y - y) <= 1);
          if (caught.length > bestCount) { bestCount = caught.length; bestTile = { x, y }; }
        }
      }
      if (bestTile && bestCount > 0) {
        game.selectedId = mage.id;
        game.abilityMode = 'blotburst';
        game.hover = bestTile;
        game.cursor = bestTile;
      }
    }
    return { screen: 'play' };
  }
  if (name === 'end') {
    startCampaign(game);
    for (let i = 0; i < 600 && game.screen !== 'victory'; i += 1) {
      if (game.screen === 'mapwin') { nextMap(game); continue; }
      if (game.screen !== 'play') break;
      autoStep(game);
    }
    return { screen: game.screen };
  }
  // start (default): title screen over the deployed first map.
  game.mode = 'campaign';
  game.mapIndex = 0;
  game.screen = 'play';
  loadMap(game, MAPS[0]);
  game.screen = 'title';
  return { screen: 'title' };
}

// Re-exported for the harness: a full campaign played by the autopilot.
export function playCampaign(game) {
  startCampaign(game);
  for (let i = 0; i < 900 && game.screen !== 'victory' && game.screen !== 'defeat'; i += 1) {
    if (game.screen === 'mapwin') { nextMap(game); continue; }
    if (game.screen !== 'play') break;
    autoStep(game);
  }
  return game.screen;
}

export { abilityTiles };
