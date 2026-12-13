// Inkbound Atlas — all canvas drawing: parchment board, watercolour terrain,
// units, overlays, turn-order bar, side panels, and every screen.

import {
  BOARD_H, BOARD_W, BOARD_X, BOARD_Y, COLS, PANEL_W, PANEL_X,
  ROWS, TERRAIN, TILE, VIEW_H, VIEW_W,
} from './config.js';
import { abilityTiles, reachableTiles, tilesInRange } from './combat.js';
import { pathToward } from './ai.js';
import { BUTTONS, currentUnit, forecastFor, intentsFor, selectedUnit } from './main.js';
import { isMuted } from './audio.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';

const INK = '#2b2620';
const PARCH = '#f3e9d2';
const PARCH_DARK = '#e9dcbd';

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function text(ctx, s, x, y, size, colour = INK, font = 'Georgia, serif', align = 'left', weight = '') {
  ctx.fillStyle = colour;
  ctx.font = `${weight} ${size}px ${font}`;
  ctx.textAlign = align;
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(s, x, y);
}

function tileXY(x, y) {
  return { px: BOARD_X + x * TILE, py: BOARD_Y + y * TILE };
}

function drawTerrain(ctx, game) {
  for (let y = 0; y < ROWS; y += 1) {
    for (let x = 0; x < COLS; x += 1) {
      const key = game.tiles[y][x];
      const t = TERRAIN[key];
      const { px, py } = tileXY(x, y);
      ctx.fillStyle = t.colour;
      ctx.fillRect(px, py, TILE, TILE);
      ctx.strokeStyle = 'rgba(43,38,32,0.16)';
      ctx.lineWidth = 1;
      ctx.strokeRect(px + 0.5, py + 0.5, TILE - 1, TILE - 1);
      if (key === 'forest') {
        ctx.fillStyle = t.ink;
        for (const [ox, oy, r] of [[16, 20, 9], [34, 34, 11], [44, 16, 7]]) {
          ctx.beginPath(); ctx.arc(px + ox, py + oy, r, 0, Math.PI * 2); ctx.fill();
        }
        ctx.fillStyle = '#5d7a3f';
        ctx.beginPath(); ctx.arc(px + 30, py + 28, 4, 0, Math.PI * 2); ctx.fill();
      } else if (key === 'hill') {
        ctx.fillStyle = t.ink;
        ctx.beginPath();
        ctx.moveTo(px + 8, py + 46); ctx.lineTo(px + 30, py + 14); ctx.lineTo(px + 52, py + 46);
        ctx.closePath(); ctx.fill();
        ctx.strokeStyle = '#7a5a28';
        ctx.beginPath(); ctx.moveTo(px + 30, py + 14); ctx.lineTo(px + 30, py + 46); ctx.stroke();
      } else if (key === 'river' || key === 'ford') {
        ctx.strokeStyle = t.ink;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(px + 4, py + 20);
        ctx.bezierCurveTo(px + 20, py + 12, px + 40, py + 28, px + 56, py + 20);
        ctx.moveTo(px + 4, py + 40);
        ctx.bezierCurveTo(px + 20, py + 32, px + 40, py + 48, px + 56, py + 40);
        ctx.stroke();
        if (key === 'ford') {
          ctx.fillStyle = '#8d8577';
          ctx.fillRect(px + 6, py + 24, 48, 4);
          ctx.fillRect(px + 6, py + 34, 48, 4);
          text(ctx, 'FORD', px + 30, py + 56, 9, '#5a5142', 'system-ui, sans-serif', 'center', 'bold');
        }
      } else if (key === 'ruins') {
        ctx.fillStyle = t.ink;
        ctx.fillRect(px + 12, py + 18, 14, 22);
        ctx.fillRect(px + 32, py + 26, 14, 16);
        ctx.fillRect(px + 12, py + 42, 34, 6);
        ctx.strokeStyle = '#6d6557';
        ctx.strokeRect(px + 12, py + 18, 14, 22);
      } else if (key === 'ink') {
        ctx.fillStyle = t.ink;
        ctx.beginPath();
        ctx.ellipse(px + 30, py + 30, 20, 13, 0.3, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.ellipse(px + 44, py + 42, 9, 6, -0.4, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#6d5a8a';
        ctx.beginPath(); ctx.arc(px + 24, py + 26, 3, 0, Math.PI * 2); ctx.fill();
      }
    }
  }
}

function drawUnit(ctx, game, u, isCurrent) {
  const { px, py } = tileXY(u.x, u.y);
  const cx = px + TILE / 2;
  const cy = py + TILE / 2;
  // Shadow + body shape per class.
  ctx.fillStyle = 'rgba(43,38,32,0.25)';
  ctx.beginPath(); ctx.ellipse(cx, py + 50, 18, 5, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = u.colour;
  ctx.strokeStyle = u.dark;
  ctx.lineWidth = 2;
  const r = u.boss ? 24 : 19;
  ctx.beginPath();
  if (u.shape === 'diamond') {
    ctx.moveTo(cx, cy - r); ctx.lineTo(cx + r, cy); ctx.lineTo(cx, cy + r); ctx.lineTo(cx - r, cy);
  } else if (u.shape === 'triangle') {
    ctx.moveTo(cx, cy - r); ctx.lineTo(cx + r, cy + r * 0.8); ctx.lineTo(cx - r, cy + r * 0.8);
  } else if (u.shape === 'square') {
    ctx.rect(cx - r * 0.85, cy - r * 0.85, r * 1.7, r * 1.7);
  } else if (u.side === 'enemy') {
    // Ink blot: wobbly blob.
    for (let i = 0; i <= 10; i += 1) {
      const a = (i / 10) * Math.PI * 2;
      const wob = r * (0.85 + 0.15 * Math.sin(u.id * 7 + i * 2.3));
      const bx = cx + Math.cos(a) * wob;
      const by = cy + Math.sin(a) * wob;
      if (i === 0) ctx.moveTo(bx, by); else ctx.lineTo(bx, by);
    }
  } else {
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
  }
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  // Facing tick.
  ctx.strokeStyle = '#fff';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(cx, cy);
  ctx.lineTo(cx + u.fx * (r + 5), cy + u.fy * (r + 5));
  ctx.stroke();
  // Symbol.
  text(ctx, u.symbol, cx, cy + 7, u.boss ? 24 : 20, '#fff', 'Georgia, serif', 'center', 'bold');
  // HP bar.
  const bw = 40;
  ctx.fillStyle = 'rgba(43,38,32,0.5)';
  ctx.fillRect(cx - bw / 2, py + 4, bw, 6);
  ctx.fillStyle = u.hp / u.maxHp > 0.5 ? '#4a7a3f' : u.hp / u.maxHp > 0.25 ? '#b07d2a' : '#b3402e';
  ctx.fillRect(cx - bw / 2, py + 4, bw * (u.hp / u.maxHp), 6);
  text(ctx, `${u.hp}/${u.maxHp}`, cx, py + 2, 9, INK, 'system-ui, sans-serif', 'center', 'bold');
  if (isCurrent) {
    ctx.strokeStyle = '#d9a441';
    ctx.lineWidth = 3;
    ctx.strokeRect(px + 2, py + 2, TILE - 4, TILE - 4);
  }
  if (u.abilityCd > 0 && u.side === 'player') {
    ctx.fillStyle = 'rgba(43,38,32,0.75)';
    ctx.beginPath(); ctx.arc(px + 50, py + 50, 9, 0, Math.PI * 2); ctx.fill();
    text(ctx, `${u.abilityCd}`, px + 50, py + 53, 11, '#fff', 'system-ui, sans-serif', 'center', 'bold');
  }
}

function drawOverlays(ctx, game) {
  const unit = selectedUnit(game) || currentUnit(game);
  if (!unit || unit.side !== 'player' || game.screen !== 'play') return;
  // Move range: translucent blue, board stays readable.
  if (!unit.moved) {
    const reach = reachableTiles(game, unit);
    ctx.fillStyle = 'rgba(74,127,165,0.35)';
    for (const t of reach) {
      const { px, py } = tileXY(t.x, t.y);
      ctx.fillRect(px + 2, py + 2, TILE - 4, TILE - 4);
    }
  }
  // Attack range: red outline.
  if (!unit.acted) {
    const range = game.abilityMode === 'trueshot' ? unit.range + 1 : unit.range;
    ctx.strokeStyle = 'rgba(179,64,46,0.85)';
    ctx.lineWidth = 2;
    for (const t of tilesInRange(unit, range)) {
      if (t.x === unit.x && t.y === unit.y) continue;
      const { px, py } = tileXY(t.x, t.y);
      ctx.strokeRect(px + 3, py + 3, TILE - 6, TILE - 6);
    }
  }
  // Ability preview.
  if (game.abilityMode && unit.cls === 'inkmage') {
    const tile = game.hover || game.cursor;
    ctx.fillStyle = 'rgba(91,74,138,0.45)';
    for (const t of abilityTiles(unit, tile)) {
      const { px, py } = tileXY(t.x, t.y);
      ctx.fillRect(px + 2, py + 2, TILE - 4, TILE - 4);
    }
  }
  // Path preview on hover.
  if (game.hover && !unit.moved) {
    const reach = reachableTiles(game, unit);
    if (reach.some((t) => t.x === game.hover.x && t.y === game.hover.y)) {
      const path = pathToward(game, unit, game.hover);
      if (path) {
        ctx.fillStyle = 'rgba(43,38,32,0.55)';
        for (const step of path.slice(1)) {
          const { px, py } = tileXY(step.x, step.y);
          ctx.beginPath(); ctx.arc(px + TILE / 2, py + TILE / 2, 4, 0, Math.PI * 2); ctx.fill();
        }
      }
    }
  }
  // Keyboard cursor.
  const { px, py } = tileXY(game.cursor.x, game.cursor.y);
  ctx.strokeStyle = '#2b2620';
  ctx.lineWidth = 2;
  ctx.setLineDash([5, 4]);
  ctx.strokeRect(px + 1, py + 1, TILE - 2, TILE - 2);
  ctx.setLineDash([]);
}

function drawIntents(ctx, game) {
  if (game.screen !== 'play') return;
  const intents = intentsFor(game);
  for (const u of game.units) {
    if (!u.alive || u.side !== 'enemy') continue;
    const { px } = tileXY(u.x, u.y);
    const label = intents.get(u.id) || '';
    ctx.font = 'bold 10px system-ui, sans-serif';
    const w = ctx.measureText(label).width + 10;
    ctx.fillStyle = 'rgba(43,38,32,0.85)';
    rr(ctx, px + TILE / 2 - w / 2, BOARD_Y + u.y * TILE - 20, w, 16, 7);
    ctx.fill();
    text(ctx, label, px + TILE / 2, BOARD_Y + u.y * TILE - 8, 10, '#f3e9d2', 'system-ui, sans-serif', 'center', 'bold');
  }
}

function drawTurnBar(ctx, game) {
  ctx.fillStyle = PARCH_DARK;
  ctx.fillRect(0, 0, VIEW_W, 84);
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(0, 84); ctx.lineTo(VIEW_W, 84); ctx.stroke();
  text(ctx, 'INKBOUND ATLAS', 24, 34, 24, INK, 'Georgia, serif', 'left', 'bold');
  text(ctx, game.map ? `${game.map.name} · Round ${game.round}` : 'The living atlas', 24, 58, 13, '#5a5142');
  // Upcoming order, current highlighted.
  let x = 420;
  text(ctx, 'TURN ORDER', 420, 22, 10, '#5a5142', 'system-ui, sans-serif', 'left', 'bold');
  const order = game.turnQueue.filter((u) => u.alive);
  for (let i = 0; i < order.length; i += 1) {
    const u = order[i];
    const isCurrent = currentUnit(game) === u;
    const past = game.turnQueue.indexOf(u) < game.turnIndex;
    ctx.globalAlpha = past ? 0.4 : 1;
    ctx.fillStyle = u.colour;
    ctx.beginPath(); ctx.arc(x + 14, 52, isCurrent ? 17 : 13, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = isCurrent ? '#d9a441' : u.dark;
    ctx.lineWidth = isCurrent ? 3 : 1.5;
    ctx.stroke();
    text(ctx, u.symbol, x + 14, 52 + 5, 13, '#fff', 'Georgia, serif', 'center', 'bold');
    if (isCurrent) text(ctx, '▼', x + 14, 80, 10, '#d9a441', 'system-ui, sans-serif', 'center', 'bold');
    x += 40;
    if (x > 1180) break;
  }
  ctx.globalAlpha = 1;
  text(ctx, isMuted() ? 'M — sound off' : 'M — sound on', 1240, 34, 11, '#5a5142', 'system-ui, sans-serif', 'right');
}

function drawPanel(ctx, game) {
  const x = PANEL_X;
  ctx.fillStyle = PARCH_DARK;
  rr(ctx, x, BOARD_Y, PANEL_W, BOARD_H, 10);
  ctx.fill();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.5;
  rr(ctx, x, BOARD_Y, PANEL_W, BOARD_H, 10);
  ctx.stroke();
  const unit = selectedUnit(game) || currentUnit(game);
  if (unit) drawUnitCard(ctx, game, unit, x + 16, BOARD_Y + 14);
  drawAbilityButton(ctx, game, unit, x + 16, BOARD_Y + 172);
  drawForecast(ctx, game, x + 16, BOARD_Y + 224);
  drawLog(ctx, game, x + 16, BOARD_Y + 356);
  drawButton(ctx, BUTTONS.endTurn, 'END TURN  (Space)', game.screen === 'play');
}

function drawUnitCard(ctx, game, unit, x, y) {
  text(ctx, unit.name.toUpperCase(), x, y + 18, 17, INK, 'Georgia, serif', 'left', 'bold');
  const role = unit.side === 'player'
    ? `${unit.cls} · ${unit.move} move · ${unit.range} range · ${unit.dmg} dmg`
    : `${unit.cls} · ${unit.move} move · ${unit.range} range · ${unit.dmg} dmg`;
  text(ctx, role, x, y + 38, 12, '#5a5142');
  // HP bar.
  ctx.fillStyle = 'rgba(43,38,32,0.25)';
  ctx.fillRect(x, y + 48, 240, 12);
  ctx.fillStyle = unit.hp / unit.maxHp > 0.5 ? '#4a7a3f' : '#b3402e';
  ctx.fillRect(x, y + 48, 240 * (unit.hp / unit.maxHp), 12);
  text(ctx, `HP ${unit.hp} / ${unit.maxHp}`, x + 250, y + 59, 12, INK, 'system-ui, sans-serif', 'left', 'bold');
  // Terrain under the unit.
  const tile = game.tiles[unit.y] ? game.tiles[unit.y][unit.x] : 'plain';
  const t = TERRAIN[tile];
  text(ctx, `Stands on: ${t.name}${t.def ? ` (+${t.def} defence)` : ''}${tile === 'hill' ? ' (+1 dmg / +1 range)' : ''}${tile === 'ink' ? ' (2 dmg at turn start)' : ''}`, x, y + 80, 11, '#5a5142');
  if (unit.side === 'player') {
    text(ctx, `Moved: ${unit.moved ? 'yes' : 'no'}   Acted: ${unit.acted ? 'yes' : 'no'}`, x, y + 100, 11, '#5a5142');
  }
  // Ability line with cooldown.
  if (unit.abilityName) {
    const cd = unit.abilityCd > 0 ? ` — ready in ${unit.abilityCd} turn${unit.abilityCd > 1 ? 's' : ''}` : ' — READY';
    text(ctx, `${unit.abilityName}${cd}`, x, y + 122, 13, unit.abilityCd > 0 ? '#8a7a5a' : '#2e6b34', 'Georgia, serif', 'left', 'bold');
    text(ctx, unit.abilityDesc, x, y + 140, 11, '#5a5142');
  }
}

function drawAbilityButton(ctx, game, unit, x, y) {
  const r = { x, y, w: PANEL_W - 32, h: 40 };
  const ready = unit && unit.side === 'player' && unit.abilityName && unit.abilityCd === 0 && !unit.acted;
  const active = game.abilityMode !== null;
  ctx.fillStyle = active ? '#5b4a8a' : ready ? '#2e6b34' : '#c9bd9e';
  rr(ctx, r.x, r.y, r.w, r.h, 8);
  ctx.fill();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.5;
  rr(ctx, r.x, r.y, r.w, r.h, 8);
  ctx.stroke();
  const label = !unit || !unit.abilityName ? 'No ability'
    : active ? `Targeting: ${unit.abilityName} — click a target (Esc cancels)`
    : unit.abilityCd > 0 ? `${unit.abilityName} — ${unit.abilityCd} turn${unit.abilityCd > 1 ? 's' : ''} left`
    : `Use ${unit.abilityName}`;
  text(ctx, label, r.x + r.w / 2, r.y + 25, 13, '#fff', 'system-ui, sans-serif', 'center', 'bold');
}

function drawForecast(ctx, game, x, y) {
  text(ctx, 'DAMAGE FORECAST', x, y + 14, 11, '#5a5142', 'system-ui, sans-serif', 'left', 'bold');
  ctx.strokeStyle = 'rgba(43,38,32,0.4)';
  ctx.beginPath(); ctx.moveTo(x, y + 22); ctx.lineTo(x + PANEL_W - 32, y + 22); ctx.stroke();
  const fc = forecastFor(game);
  if (!fc) {
    text(ctx, 'Hover an enemy in range to see the odds.', x, y + 46, 12, '#8a7a5a');
    text(ctx, 'Click a blue tile to move, a red-outlined', x, y + 66, 12, '#8a7a5a');
    text(ctx, 'enemy to attack. Tab cycles units.', x, y + 86, 12, '#8a7a5a');
    return;
  }
  const line = `${fc.dmg} dmg · ${fc.chance}% hit${fc.kill ? ' · KILL' : ''}`;
  text(ctx, line, x, y + 48, 17, fc.kill ? '#b3402e' : INK, 'Georgia, serif', 'left', 'bold');
  text(ctx, `${fc.attacker.name} → ${fc.target.name} (${fc.target.hp} HP)`, x, y + 70, 12, '#5a5142');
  fc.reasons.forEach((reason, i) => {
    text(ctx, `• ${reason}`, x, y + 90 + i * 18, 12, '#5a5142');
  });
  if (fc.chance < 100 && fc.reasons.length > 1) {
    text(ctx, 'Why a shot can miss: cover and flanking change the odds.', x, y + 90 + fc.reasons.length * 18, 11, '#8a7a5a');
  }
}

function drawLog(ctx, game, x, y) {
  text(ctx, 'COMBAT LOG', x, y + 14, 11, '#5a5142', 'system-ui, sans-serif', 'left', 'bold');
  ctx.strokeStyle = 'rgba(43,38,32,0.4)';
  ctx.beginPath(); ctx.moveTo(x, y + 22); ctx.lineTo(x + PANEL_W - 32, y + 22); ctx.stroke();
  const entries = game.log.slice(-6);
  entries.forEach((line, i) => {
    text(ctx, line.length > 62 ? line.slice(0, 59) + '…' : line, x, y + 44 + i * 18, 11, INK, 'system-ui, sans-serif');
  });
}

function drawButton(ctx, r, label, enabled) {
  ctx.fillStyle = enabled ? '#2b2620' : '#c9bd9e';
  rr(ctx, r.x, r.y, r.w, r.h, 8);
  ctx.fill();
  text(ctx, label, r.x + r.w / 2, r.y + 28, 15, '#f3e9d2', 'system-ui, sans-serif', 'center', 'bold');
}

function drawTitle(ctx, game) {
  // Board behind, dimmed, so the title still shows the game.
  ctx.globalAlpha = 0.35;
  drawTerrain(ctx, game);
  for (const u of game.units) drawUnit(ctx, game, u, false);
  ctx.globalAlpha = 1;
  ctx.fillStyle = 'rgba(243,233,210,0.82)';
  ctx.fillRect(0, 84, VIEW_W, VIEW_H - 84);
  text(ctx, 'INKBOUND ATLAS', 640, 220, 64, INK, 'Georgia, serif', 'center', 'bold');
  text(ctx, 'Cartographers against the ink — a turn-based tactics game', 640, 262, 20, '#5a5142', 'Georgia, serif', 'center');
  text(ctx, 'Defend the living atlas across 3 maps. Defeat every ink creature to turn the page.', 640, 292, 15, '#5a5142', 'Georgia, serif', 'center');
  drawButton(ctx, BUTTONS.campaign, 'START CAMPAIGN  (3 maps)', true);
  drawButton(ctx, BUTTONS.skirmish, 'SKIRMISH  (one random map)', true);
  // How to play box.
  const bx = 340; const by = 340; const bw = 600; const bh = 150;
  ctx.fillStyle = PARCH_DARK;
  rr(ctx, bx, by, bw, bh, 10);
  ctx.fill();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.5;
  rr(ctx, bx, by, bw, bh, 10);
  ctx.stroke();
  text(ctx, 'HOW TO PLAY', bx + 20, by + 28, 13, INK, 'system-ui, sans-serif', 'left', 'bold');
  const lines = [
    'Click a cartographer, then a blue tile to move, a red-outlined enemy to attack.',
    'Each unit moves once and acts once per turn. Space ends the turn.',
    'Forest & ruins give cover (−20% to be hit). Hills give +1 damage and +10% hit.',
    'Flanking from the side or behind gives +15% hit. Rivers block movement — use fords.',
    'Tab cycles units · Arrows move the cursor · Enter confirms · Esc cancels · M mutes · R restarts.',
  ];
  lines.forEach((line, i) => text(ctx, line, bx + 20, by + 52 + i * 20, 12, '#5a5142'));
}

function drawEndOverlay(ctx, game, title, lines, showNext) {
  ctx.fillStyle = 'rgba(43,38,32,0.55)';
  ctx.fillRect(0, 84, VIEW_W, VIEW_H - 84);
  const bw = 640; const bh = 320;
  const bx = (VIEW_W - bw) / 2; const by = 200;
  ctx.fillStyle = PARCH;
  rr(ctx, bx, by, bw, bh, 12);
  ctx.fill();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2;
  rr(ctx, bx, by, bw, bh, 12);
  ctx.stroke();
  text(ctx, title, 640, by + 64, 40, INK, 'Georgia, serif', 'center', 'bold');
  lines.forEach((line, i) => text(ctx, line, 640, by + 110 + i * 26, 16, '#5a5142', 'Georgia, serif', 'center'));
  if (showNext) {
    drawButton(ctx, BUTTONS.nextMap, 'NEXT MAP', true);
  } else {
    drawButton(ctx, BUTTONS.again, 'PLAY AGAIN  (R)', true);
    drawButton(ctx, BUTTONS.title, 'BACK TO TITLE', true);
  }
}

function statsLines(game) {
  return [
    `Maps cleared: ${game.mode === 'skirmish' ? '1 skirmish' : `${game.mapIndex + 1} of 3`}`,
    `Turns taken: ${game.stats.turns}   ·   Cartographers lost: ${game.stats.unitsLost}`,
    `Damage dealt: ${game.stats.damageDealt}   ·   Ink creatures erased: ${game.stats.kills}`,
  ];
}

export function render(ctx, game) {
  ctx.fillStyle = PARCH;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  if (game.screen === 'title') {
    drawTurnBar(ctx, game);
    drawTitle(ctx, game);
    return;
  }
  drawTurnBar(ctx, game);
  drawTerrain(ctx, game);
  drawOverlays(ctx, game);
  const cur = currentUnit(game);
  for (const u of game.units) {
    if (u.alive) drawUnit(ctx, game, u, cur === u);
  }
  drawIntents(ctx, game);
  // Board caption: hovered tile.
  if (game.hover) {
    const tile = game.tiles[game.hover.y][game.hover.x];
    const t = TERRAIN[tile];
    text(ctx, `(${game.hover.x + 1}, ${game.hover.y + 1}) ${t.name}${t.cover ? ' — cover, −20% to be hit' : ''}${tile === 'hill' ? ' — +1 dmg, +10% hit' : ''}${tile === 'ink' ? ' — 2 dmg at turn start' : ''}${tile === 'river' ? ' — blocks movement' : ''}${tile === 'ford' ? ' — cross here, costs 2' : ''}`,
      BOARD_X, BOARD_Y + BOARD_H + 26, 13, '#5a5142');
  }
  drawPanel(ctx, game);
  if (game.screen === 'mapwin') {
    drawEndOverlay(ctx, game, `${game.map.name} — CLEARED!`, [
      `The page turns. ${game.mapIndex + 1} of 3 maps done.`,
      `Turns so far: ${game.stats.turns} · Cartographers lost: ${game.stats.unitsLost}`,
    ], true);
  } else if (game.screen === 'victory') {
    drawEndOverlay(ctx, game, 'THE ATLAS IS SAVED!', statsLines(game), false);
  } else if (game.screen === 'defeat') {
    drawEndOverlay(ctx, game, 'THE INK WINS…', [
      'The atlas is swallowed by the dark.',
      `You reached map ${game.mapIndex + 1} of 3 · ${game.stats.turns} turns.`,
      'Press R or Play Again to try once more.',
    ], false);
  }
}
