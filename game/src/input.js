// Inkbound Atlas — mouse + keyboard input. Translates clicks and keys into
// game actions; all rules live in main.js, this file only reads the pointer.

import { BOARD_X, BOARD_Y, TILE, VIEW_H, VIEW_W } from './config.js';

/** Convert a mouse event on the canvas to a board tile (or null). */
export function tileFromEvent(canvas, event) {
  const rect = canvas.getBoundingClientRect();
  const scaleX = VIEW_W / rect.width;
  const scaleY = VIEW_H / rect.height;
  const x = (event.clientX - rect.left) * scaleX;
  const y = (event.clientY - rect.top) * scaleY;
  const tx = Math.floor((x - BOARD_X) / TILE);
  const ty = Math.floor((y - BOARD_Y) / TILE);
  if (tx < 0 || tx >= 12 || ty < 0 || ty >= 9) return null;
  return { x: tx, y: ty };
}

/** Convert a mouse event to logical canvas coordinates (for buttons). */
export function pointFromEvent(canvas, event) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: (event.clientX - rect.left) * (VIEW_W / rect.width),
    y: (event.clientY - rect.top) * (VIEW_H / rect.height),
  };
}

/**
 * Wire the canvas and the keyboard to the game. `game` is the state object
 * from main.js; `actions` is the set of verbs main.js exposes.
 */
export function attachInput(canvas, game, actions) {
  canvas.addEventListener('mousemove', (event) => {
    const tile = tileFromEvent(canvas, event);
    game.hover = tile;
    const p = pointFromEvent(canvas, event);
    game.mouse = p;
  });
  canvas.addEventListener('mouseleave', () => {
    game.hover = null;
    game.mouse = null;
  });
  canvas.addEventListener('click', (event) => {
    const p = pointFromEvent(canvas, event);
    const tile = tileFromEvent(canvas, event);
    actions.click(p, tile);
  });
  window.addEventListener('keydown', (event) => {
    if (event.repeat) return;
    const k = event.key;
    if (k === 'Tab') { event.preventDefault(); actions.cycleUnit(); }
    else if (k === ' ') { event.preventDefault(); actions.endTurn(); }
    else if (k === 'Escape') { actions.cancel(); }
    else if (k === 'Enter') { actions.confirm(); }
    else if (k === 'm' || k === 'M') { actions.toggleMute(); }
    else if (k === 'r' || k === 'R') { actions.restart(); }
    else if (k === 'ArrowUp' || k === 'ArrowDown' || k === 'ArrowLeft' || k === 'ArrowRight') {
      event.preventDefault();
      actions.moveCursor(k);
    }
  });
}
