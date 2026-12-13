// Inkbound Atlas — the campaign maps and the skirmish generator.
// Legend: . plain  F forest  H hill  R river  f ford  u ruins  I ink pool
// Rows are 12 tiles wide, 9 rows tall. Player squads deploy on the left,
// the ink creatures on the right.

export const MAPS = [
  {
    name: "The First Page",
    sub: 'Map 1 of 3 — drive the blotlings off the page',
    grid: [
      '............',
      '..F....H....',
      '............',
      '...u....F...',
      '............',
      '..H....u....',
      '............',
      '....F....H..',
      '............',
    ],
    players: [
      { cls: 'quillblade', x: 1, y: 3 },
      { cls: 'wayfinder', x: 1, y: 4 },
      { cls: 'inkmage', x: 1, y: 5 },
      { cls: 'binder', x: 0, y: 4 },
    ],
    enemies: [
      { kind: 'blotling', x: 9, y: 2 },
      { kind: 'blotling', x: 10, y: 4 },
      { kind: 'spitter', x: 10, y: 6 },
      { kind: 'blotling', x: 9, y: 7 },
    ],
  },
  {
    name: 'The Flooded Margin',
    sub: 'Map 2 of 3 — cross the river only at the fords',
    grid: [
      '.....R......',
      '..F..R..H...',
      '.....R......',
      '..u..f......',
      '.....R......',
      '.....R..F...',
      '.....f......',
      '..H..R..u...',
      '.....R......',
    ],
    players: [
      { cls: 'quillblade', x: 1, y: 3 },
      { cls: 'wayfinder', x: 1, y: 4 },
      { cls: 'inkmage', x: 1, y: 5 },
      { cls: 'binder', x: 0, y: 4 },
    ],
    enemies: [
      { kind: 'blotling', x: 8, y: 1 },
      { kind: 'spitter', x: 9, y: 3 },
      { kind: 'smudger', x: 10, y: 4 },
      { kind: 'blotling', x: 8, y: 6 },
      { kind: 'spitter', x: 9, y: 7 },
      { kind: 'blotling', x: 10, y: 2 },
    ],
  },
  {
    name: "The Eraser's Desk",
    sub: 'Map 3 of 3 — slay The Eraser and save the atlas',
    grid: [
      '............',
      '..I....u....',
      '....H....F..',
      '...u....I...',
      '............',
      '..F....H....',
      '....I....u..',
      '..H....F....',
      '............',
    ],
    players: [
      { cls: 'quillblade', x: 1, y: 3 },
      { cls: 'wayfinder', x: 1, y: 4 },
      { cls: 'inkmage', x: 1, y: 5 },
      { cls: 'binder', x: 0, y: 4 },
    ],
    enemies: [
      { kind: 'blotling', x: 8, y: 2 },
      { kind: 'spitter', x: 10, y: 3 },
      { kind: 'eraser', x: 10, y: 4 },
      { kind: 'smudger', x: 9, y: 6 },
      { kind: 'blotling', x: 8, y: 7 },
    ],
  },
];

const SKIRMISH_TERRAIN = ['F', 'H', 'u', 'I', 'R'];
const SKIRMISH_ENEMIES = ['blotling', 'blotling', 'spitter', 'smudger', 'blotling', 'spitter'];

/** A single random map for Skirmish mode: same rules, new layout each seed. */
export function skirmishMap(rng) {
  const grid = [];
  for (let y = 0; y < 9; y += 1) {
    let row = '';
    for (let x = 0; x < 12; x += 1) {
      if (x < 3 || x > 8) { row += '.'; continue; }
      const r = rng.next();
      row += r < 0.16 ? rng.pick(SKIRMISH_TERRAIN) : '.';
    }
    grid.push(row);
  }
  // Keep the middle column fordable so the river never walls the map off.
  const enemies = SKIRMISH_ENEMIES.map((kind, i) => ({
    kind, x: 8 + rng.int(3), y: 1 + ((i * 2 + rng.int(2)) % 7),
  }));
  return {
    name: 'Skirmish — A Loose Page',
    sub: 'One random page — clear it to win',
    grid,
    players: [
      { cls: 'quillblade', x: 1, y: 3 },
      { cls: 'wayfinder', x: 1, y: 4 },
      { cls: 'inkmage', x: 1, y: 5 },
      { cls: 'binder', x: 0, y: 4 },
    ],
    enemies,
  };
}

/** Parse a map's string grid into a 2D array of terrain keys. */
export function parseGrid(grid) {
  return grid.map((row) => row.split('').map((ch) => {
    switch (ch) {
      case 'F': return 'forest';
      case 'H': return 'hill';
      case 'R': return 'river';
      case 'f': return 'ford';
      case 'u': return 'ruins';
      case 'I': return 'ink';
      default: return 'plain';
    }
  }));
}
