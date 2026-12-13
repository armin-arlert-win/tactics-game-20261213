// Inkbound Atlas — game state machine and turn loop. Pure logic here: no DOM
// at import time, so the same module drives the browser game, the screenshot
// scenes and the headless play-test harness.

import { CLASSES, ENEMIES, INK_POOL_DAMAGE, PLAYER_NAMES, TERRAIN } from './config.js';
import { makeRng } from './random.js';
import { MAPS, parseGrid, skirmishMap } from './maps.js';
import {
  abilityTiles, applyAbility, applyDamage, canAttack, hitChance, damageCalc,
  reachableTiles, resolveAttack, terrainAt, unitAt,
} from './combat.js';
import { computeIntent, enemyAct, livingPlayers } from './ai.js';
import { render } from './render.js';
import { attachInput } from './input.js';
import { sfx, toggleMute } from './audio.js';
import { stageShot } from './shots.js';

let uidCounter = 1;

export function makeUnit(side, spec, x, y) {
  const def = side === 'player' ? CLASSES[spec.cls] : ENEMIES[spec.kind];
  const unit = {
    id: uidCounter += 1,
    side,
    cls: side === 'player' ? spec.cls : spec.kind,
    name: side === 'player' ? PLAYER_NAMES[spec.cls] : def.name,
    symbol: def.symbol,
    colour: def.colour,
    dark: def.dark,
    shape: def.shape || 'blob',
    x, y,
    hp: def.hp, maxHp: def.hp,
    move: def.move, range: def.range, dmg: def.dmg, speed: def.speed,
    fx: side === 'player' ? 1 : -1, fy: 0,
    abilityCd: 0, abilityMax: def.ability ? def.ability.cd : 0,
    abilityName: def.ability ? def.ability.name : null,
    abilityDesc: def.ability ? def.ability.desc : null,
    moved: false, acted: false, alive: true,
    boss: !!def.boss,
  };
  return unit;
}

export function createGame(seed = 1) {
  return {
    seed,
    rng: makeRng(seed),
    screen: 'title',
    mode: 'campaign',
    mapIndex: 0,
    map: null,
    tiles: [],
    units: [],
    turnQueue: [],
    turnIndex: 0,
    round: 1,
    selectedId: null,
    hover: null,
    cursor: { x: 1, y: 4 },
    mouse: null,
    abilityMode: null, // null | 'cleave' | 'trueshot' | 'blotburst' | 'mend'
    log: [],
    stats: { turns: 0, unitsLost: 0, damageDealt: 0, kills: 0 },
    frozen: false, // screenshot scenes: render only, never advance
    enemyDelay: 0, // browser pacing for enemy turns
    message: null,
  };
}

export function addLog(game, text) {
  game.log.push(text);
  if (game.log.length > 40) game.log.shift();
}

export function loadMap(game, mapDef) {
  game.map = mapDef;
  game.tiles = parseGrid(mapDef.grid);
  game.units = [];
  for (const p of mapDef.players) game.units.push(makeUnit('player', p, p.x, p.y));
  for (const e of mapDef.enemies) game.units.push(makeUnit('enemy', e, e.x, e.y));
  game.round = 1;
  game.selectedId = null;
  game.abilityMode = null;
  game.log = [];
  addLog(game, `${mapDef.name} — the page is under attack.`);
  addLog(game, 'Defeat every ink creature to turn the page.');
  buildTurnQueue(game);
  startUnitTurn(game);
}

export function startCampaign(game) {
  game.mode = 'campaign';
  game.mapIndex = 0;
  game.stats = { turns: 0, unitsLost: 0, damageDealt: 0, kills: 0 };
  game.screen = 'play';
  loadMap(game, MAPS[0]);
}

export function startSkirmish(game) {
  game.mode = 'skirmish';
  game.mapIndex = 0;
  game.stats = { turns: 0, unitsLost: 0, damageDealt: 0, kills: 0 };
  game.screen = 'play';
  loadMap(game, skirmishMap(game.rng));
}

export function buildTurnQueue(game) {
  const alive = game.units.filter((u) => u.alive);
  alive.sort((a, b) => b.speed - a.speed || a.id - b.id);
  game.turnQueue = alive;
  game.turnIndex = 0;
}

export function currentUnit(game) {
  return game.turnQueue[game.turnIndex] || null;
}

export function selectedUnit(game) {
  return game.units.find((u) => u.id === game.selectedId) || null;
}

function startUnitTurn(game) {
  const unit = currentUnit(game);
  if (!unit) return;
  unit.moved = false;
  unit.acted = false;
  if (unit.side === 'player' && unit.abilityCd > 0) unit.abilityCd -= 1;
  // Ink pools sting at the start of a turn.
  if (terrainAt(game, unit.x, unit.y) === 'ink') {
    const died = applyDamage(game, unit, INK_POOL_DAMAGE);
    addLog(game, `${unit.name} stands in ink — ${INK_POOL_DAMAGE} damage.`);
    if (died) {
      onUnitDeath(game, unit);
      if (checkEnd(game)) return;
      advanceTurn(game); // a unit erased by ink never takes its turn
      return;
    }
  }
  if (unit.side === 'player') {
    game.selectedId = unit.id;
    game.cursor = { x: unit.x, y: unit.y };
  } else {
    game.selectedId = null;
  }
  game.enemyDelay = 0.55;
  checkEnd(game);
}

export function onUnitDeath(game, unit) {
  if (unit.side === 'player') game.stats.unitsLost += 1;
  else game.stats.kills += 1;
  addLog(game, `${unit.name} is erased from the page.`);
}

export function advanceTurn(game) {
  game.stats.turns += 1;
  game.turnIndex += 1;
  game.abilityMode = null;
  if (game.turnIndex >= game.turnQueue.length) {
    game.round += 1;
    buildTurnQueue(game);
  }
  // Skip the dead (a unit may have died since the queue was built).
  let guard = 0;
  while (currentUnit(game) && !currentUnit(game).alive && guard < 20) {
    game.turnIndex += 1;
    guard += 1;
    if (game.turnIndex >= game.turnQueue.length) {
      game.round += 1;
      buildTurnQueue(game);
    }
  }
  if (checkEnd(game)) return;
  startUnitTurn(game);
}

/** Run the current enemy's whole turn synchronously (AI + log + advance). */
export function runEnemyTurn(game) {
  const unit = currentUnit(game);
  if (!unit || unit.side !== 'enemy' || !unit.alive) return;
  const events = enemyAct(game, unit);
  for (const ev of events) describeEvent(game, ev);
  advanceTurn(game);
}

export function describeEvent(game, ev) {
  if (ev.type === 'move') {
    addLog(game, `${ev.attacker.name} creeps to (${ev.to.x + 1}, ${ev.to.y + 1}).`);
    sfx.move();
  } else if (ev.type === 'attack') {
    const a = ev.attacker;
    const t = ev.target;
    if (ev.hit) {
      addLog(game, `${a.name} hits ${t.name} for ${ev.dmg} dmg (${ev.chance}% hit).`);
      sfx.hit();
      if (ev.killed) { addLog(game, `${t.name} falls!`); onUnitDeath(game, t); }
    } else {
      const why = ev.reasons.length > 1 ? ` — ${ev.reasons.slice(1).join(', ')}` : '';
      addLog(game, `${a.name} misses ${t.name} (${ev.chance}% hit${why}).`);
      sfx.miss();
    }
  } else if (ev.type === 'heal') {
    addLog(game, `${ev.attacker.name} mends ${ev.target.name} for ${ev.healed} HP.`);
    sfx.heal();
  }
}

/** Victory / defeat checks. Returns true when the map (or game) ended. */
export function checkEnd(game) {
  if (game.screen !== 'play') return false;
  const players = livingPlayers(game);
  const enemies = game.units.filter((u) => u.alive && u.side === 'enemy');
  if (players.length === 0) {
    game.screen = 'defeat';
    sfx.defeat();
    addLog(game, 'The atlas is lost to the ink.');
    return true;
  }
  if (enemies.length === 0) {
    if (game.mode === 'skirmish') {
      game.screen = 'victory';
      sfx.victory();
    } else if (game.mapIndex >= MAPS.length - 1) {
      game.screen = 'victory';
      sfx.victory();
    } else {
      game.screen = 'mapwin';
      sfx.victory();
    }
    return true;
  }
  return false;
}

export function nextMap(game) {
  game.mapIndex += 1;
  game.screen = 'play';
  loadMap(game, MAPS[game.mapIndex]);
}

// ---- player actions ----

export function tryMove(game, unit, tile) {
  if (!unit || unit.side !== 'player' || unit.moved) return false;
  const reach = reachableTiles(game, unit);
  const dest = reach.find((t) => t.x === tile.x && t.y === tile.y);
  if (!dest) return false;
  unit.fx = Math.sign(tile.x - unit.x) || unit.fx;
  unit.fy = Math.sign(tile.y - unit.y) || unit.fy;
  unit.x = tile.x;
  unit.y = tile.y;
  unit.moved = true;
  game.cursor = { x: tile.x, y: tile.y };
  addLog(game, `${unit.name} moves to (${tile.x + 1}, ${tile.y + 1}).`);
  sfx.move();
  return true;
}

export function tryAttack(game, unit, target) {
  if (!unit || !target || unit.acted) return false;
  if (!canAttack(game, unit, target)) return false;
  const ev = resolveAttack(game, unit, target);
  describeEvent(game, ev);
  unit.acted = true;
  unit.fx = Math.sign(target.x - unit.x) || unit.fx;
  unit.fy = Math.sign(target.y - unit.y) || unit.fy;
  checkEnd(game);
  return true;
}

export function tryAbility(game, unit, tileOrTarget) {
  if (!unit || !unit.abilityName || unit.abilityCd > 0 || unit.acted) return false;
  let target = tileOrTarget;
  if (unit.cls === 'inkmage') {
    target = { x: tileOrTarget.x, y: tileOrTarget.y };
  } else if (unit.cls === 'binder') {
    if (!target || target.side !== 'player') return false;
  } else if (unit.cls === 'wayfinder') {
    if (!target || target.side !== 'enemy') return false;
    if (Math.abs(target.x - unit.x) + Math.abs(target.y - unit.y) > unit.range + 1) return false;
  }
  const events = applyAbility(game, unit, target);
  if (events.length === 0) return false;
  for (const ev of events) describeEvent(game, ev);
  unit.abilityCd = unit.abilityMax;
  unit.acted = true;
  sfx.ability();
  checkEnd(game);
  return true;
}

export function endPlayerTurn(game) {
  const unit = currentUnit(game);
  if (!unit || unit.side !== 'player') return;
  game.selectedId = null;
  game.abilityMode = null;
  sfx.turn();
  advanceTurn(game);
}

// ---- click / key verbs (shared by browser input and tests) ----

export const BUTTONS = {
  endTurn: { x: 760, y: 648, w: 496, h: 44 },
  ability: { x: 760, y: 268, w: 496, h: 40 },
  campaign: { x: 440, y: 520, w: 400, h: 56 },
  skirmish: { x: 440, y: 592, w: 400, h: 56 },
  nextMap: { x: 440, y: 540, w: 400, h: 56 },
  again: { x: 440, y: 540, w: 400, h: 56 },
  title: { x: 440, y: 612, w: 400, h: 56 },
};

function inRect(p, r) {
  return p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h;
}

export function makeActions(game) {
  return {
    click(p, tile) {
      if (game.screen === 'title') {
        if (inRect(p, BUTTONS.campaign)) { startCampaign(game); sfx.select(); }
        else if (inRect(p, BUTTONS.skirmish)) { startSkirmish(game); sfx.select(); }
        return;
      }
      if (game.screen === 'mapwin') {
        if (inRect(p, BUTTONS.nextMap)) { nextMap(game); sfx.select(); }
        return;
      }
      if (game.screen === 'victory' || game.screen === 'defeat') {
        if (inRect(p, BUTTONS.again)) { startCampaign(game); sfx.select(); }
        else if (inRect(p, BUTTONS.title)) { game.screen = 'title'; }
        return;
      }
      if (game.screen !== 'play') return;
      if (inRect(p, BUTTONS.endTurn)) { endPlayerTurn(game); return; }
      const unit = currentUnit(game);
      if (inRect(p, BUTTONS.ability) && unit && unit.side === 'player') {
        toggleAbilityMode(game, unit);
        return;
      }
      if (!tile) return;
      game.cursor = { x: tile.x, y: tile.y };
      const clicked = unitAt(game, tile.x, tile.y);
      // Ability targeting first.
      if (game.abilityMode && unit && unit.side === 'player') {
        if (tryAbility(game, unit, clicked || tile)) {
          game.abilityMode = null;
        }
        return;
      }
      if (clicked && clicked.side === 'player' && clicked === unit) {
        game.selectedId = clicked.id;
        sfx.select();
        return;
      }
      if (clicked && clicked.side === 'enemy' && unit && unit.side === 'player') {
        if (tryAttack(game, unit, clicked)) return;
      }
      if (unit && unit.side === 'player') {
        tryMove(game, unit, tile);
      }
    },
    cycleUnit() {
      if (game.screen !== 'play') return;
      const unit = currentUnit(game);
      if (!unit || unit.side !== 'player') return;
      // Tab: jump to the next living player unit's turn is not possible
      // mid-round, so Tab re-selects the current unit and centres the cursor.
      game.selectedId = unit.id;
      game.cursor = { x: unit.x, y: unit.y };
      sfx.select();
    },
    endTurn() {
      if (game.screen === 'play') endPlayerTurn(game);
    },
    cancel() {
      game.abilityMode = null;
      game.selectedId = currentUnit(game) ? currentUnit(game).id : null;
    },
    confirm() {
      if (game.screen !== 'play') return;
      const unit = currentUnit(game);
      if (!unit || unit.side !== 'player') return;
      const target = unitAt(game, game.cursor.x, game.cursor.y);
      if (game.abilityMode) {
        if (tryAbility(game, unit, target || game.cursor)) game.abilityMode = null;
        return;
      }
      if (target && target.side === 'enemy') tryAttack(game, unit, target);
      else tryMove(game, unit, game.cursor);
    },
    moveCursor(key) {
      const c = game.cursor;
      if (key === 'ArrowUp') c.y = Math.max(0, c.y - 1);
      if (key === 'ArrowDown') c.y = Math.min(8, c.y + 1);
      if (key === 'ArrowLeft') c.x = Math.max(0, c.x - 1);
      if (key === 'ArrowRight') c.x = Math.min(11, c.x + 1);
    },
    toggleMute() { toggleMute(); },
    restart() {
      if (game.screen === 'victory' || game.screen === 'defeat') startCampaign(game);
    },
  };
}

export function toggleAbilityMode(game, unit) {
  if (!unit.abilityName || unit.abilityCd > 0 || unit.acted) return;
  if (unit.cls === 'quillblade') {
    tryAbility(game, unit, unit); // cleave needs no target
    return;
  }
  const mode = unit.cls === 'wayfinder' ? 'trueshot' : unit.cls === 'inkmage' ? 'blotburst' : 'mend';
  game.abilityMode = game.abilityMode === mode ? null : mode;
  sfx.select();
}

/** Forecast for the hovered/cursor enemy while a player unit is selected. */
export function forecastFor(game) {
  const unit = selectedUnit(game) || currentUnit(game);
  if (!unit || unit.side !== 'player' || game.screen !== 'play') return null;
  const tile = game.hover || game.cursor;
  if (!tile) return null;
  const target = unitAt(game, tile.x, tile.y);
  if (!target || target.side !== 'enemy') return null;
  if (game.abilityMode === 'trueshot') {
    const d = Math.abs(target.x - unit.x) + Math.abs(target.y - unit.y);
    if (d > unit.range + 1) return null;
    return { attacker: unit, target, chance: 100, dmg: unit.dmg + 2, kill: target.hp <= unit.dmg + 2, reasons: ['True Shot — cannot miss'], ability: true };
  }
  if (!canAttack(game, unit, target)) return null;
  const hc = hitChance(game, unit, target);
  const dmg = damageCalc(game, unit, target);
  return { attacker: unit, target, chance: hc.chance, dmg, kill: target.hp <= dmg, reasons: hc.reasons, ability: false };
}

/** Intent text for every living enemy (shown above them on the board). */
export function intentsFor(game) {
  const out = new Map();
  for (const u of game.units) {
    if (u.alive && u.side === 'enemy') out.set(u.id, computeIntent(game, u));
  }
  return out;
}

// ---- browser entry point ----

function initBrowser() {
  const canvas = document.getElementById('game');
  const ctx = canvas.getContext('2d');
  const params = new URLSearchParams(window.location.search);
  const seed = Number(params.get('seed') || '1') || 1;
  const game = createGame(seed);
  const actions = makeActions(game);
  attachInput(canvas, game, actions);
  window.onerror = (msg) => { document.title = `ERROR: ${msg}`; };
  const shot = params.get('shot');
  if (shot) {
    stageShot(shot, game);
    game.frozen = true;
  }
  let last = performance.now();
  function frame(now) {
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    if (!game.frozen && game.screen === 'play') {
      const unit = currentUnit(game);
      if (unit && unit.side === 'enemy' && unit.alive) {
        game.enemyDelay -= dt;
        if (game.enemyDelay <= 0) runEnemyTurn(game);
      }
    }
    render(ctx, game);
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}

if (typeof document !== 'undefined') {
  initBrowser();
}
