// Inkbound Atlas — shared constants: board size, terrain rules, unit classes.
// Every number the rules, the renderer and the AI agree on lives here.

export const TILE = 60;
export const COLS = 12;
export const ROWS = 9;
export const VIEW_W = 1280;
export const VIEW_H = 800;
export const BOARD_X = 24;
export const BOARD_Y = 96;
export const BOARD_W = COLS * TILE;
export const BOARD_H = ROWS * TILE;
export const PANEL_X = BOARD_X + BOARD_W + 16; // 760
export const PANEL_W = VIEW_W - PANEL_X - 24; // 496

export const TERRAIN = {
  plain:  { name: 'Plain',  moveCost: 1, def: 0,  cover: false, colour: '#f3e9d2', ink: '#e9dcbd' },
  forest: { name: 'Forest', moveCost: 1, def: 1,  cover: true,  colour: '#dce8c4', ink: '#7d9b57' },
  hill:   { name: 'Hill',   moveCost: 2, def: 0,  cover: false, colour: '#e6d3a8', ink: '#a9803e' },
  river:  { name: 'River',  moveCost: 99, def: 0, cover: false, colour: '#bcd9e8', ink: '#4a7fa5' },
  ford:   { name: 'Ford',   moveCost: 2, def: 0,  cover: false, colour: '#cfe3ea', ink: '#4a7fa5' },
  ruins:  { name: 'Ruins',  moveCost: 1, def: 0,  cover: true,  colour: '#ddd5c2', ink: '#8d8577' },
  ink:    { name: 'Ink pool', moveCost: 1, def: 0, cover: false, colour: '#d9cfdd', ink: '#4b3a63' },
};

export const COVER_HIT_PENALTY = 20;
export const HILL_HIT_BONUS = 10;
export const FLANK_HIT_BONUS = 15;
export const BASE_HIT = 90;
export const INK_POOL_DAMAGE = 2;

export const CLASSES = {
  quillblade: {
    key: 'quillblade', name: 'Quillblade', role: 'Melee sword', symbol: 'Q',
    colour: '#b3402e', dark: '#7e2a1e', shape: 'diamond',
    hp: 16, move: 3, range: 1, dmg: 7, speed: 7,
    ability: { key: 'cleave', name: 'Ink Cleave', cd: 3, desc: 'Hits all adjacent enemies' },
  },
  wayfinder: {
    key: 'wayfinder', name: 'Wayfinder', role: 'Archer', symbol: 'W',
    colour: '#2e6b34', dark: '#1d4a22', shape: 'triangle',
    hp: 12, move: 4, range: 3, dmg: 6, speed: 8,
    ability: { key: 'trueshot', name: 'True Shot', cd: 3, desc: '100% hit, +1 range, +2 dmg' },
  },
  inkmage: {
    key: 'inkmage', name: 'Inkmage', role: 'Mage · splash', symbol: 'M',
    colour: '#5b4a8a', dark: '#3d3160', shape: 'circle',
    hp: 11, move: 3, range: 2, dmg: 6, speed: 6,
    ability: { key: 'blotburst', name: 'Blot Burst', cd: 4, desc: '3x3 splash, 4 dmg each' },
  },
  binder: {
    key: 'binder', name: 'Binder', role: 'Support · heals', symbol: 'B',
    colour: '#b07d2a', dark: '#7d5a1c', shape: 'square',
    hp: 13, move: 3, range: 2, dmg: 4, speed: 5,
    ability: { key: 'mend', name: 'Mend', cd: 2, desc: 'Heal an ally for 6 HP' },
  },
};

export const ENEMIES = {
  blotling: {
    key: 'blotling', name: 'Blotling', symbol: 'b', colour: '#3a2b4d', dark: '#241a30',
    hp: 7, move: 3, range: 1, dmg: 3, speed: 6,
  },
  spitter: {
    key: 'spitter', name: 'Spitter', symbol: 's', colour: '#4d5a2b', dark: '#333d1c',
    hp: 6, move: 2, range: 3, dmg: 3, speed: 5,
  },
  smudger: {
    key: 'smudger', name: 'Smudger', symbol: 'S', colour: '#5a3a2b', dark: '#3d271d',
    hp: 14, move: 2, range: 1, dmg: 4, speed: 4,
  },
  eraser: {
    key: 'eraser', name: 'The Eraser', symbol: 'E', colour: '#8a2f4d', dark: '#5c1e33',
    hp: 26, move: 3, range: 2, dmg: 6, speed: 6, boss: true,
  },
};

export const PLAYER_NAMES = {
  quillblade: 'Sera Quillblade',
  wayfinder: 'Tomas Wayfinder',
  inkmage: 'Ilya Inkmage',
  binder: 'Mara Binder',
};
