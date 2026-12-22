import type { Tile } from '../../render/tile';

/** Extra 64px surfaces for these rooms. Each one costs 16 KB of video memory, so add one only when tinting an existing tile won't do. */
export const SHOP_TILES = {
  /** A round washing machine door with its control strip. Also dryers. */
  washer: ({ g, fill, noise }) => {
    fill('#dcdcd8'); noise(60, 0.08); fill('#9a9c9c', 0, 0, 64, 1); fill('#9a9c9c', 0, 0, 1, 64); fill('#b4b6b4', 4, 4, 56, 10); fill('#3a4a5a', 8, 6, 14, 6); fill('#c84a38', 44, 7, 4, 4); fill('#58a060', 52, 7, 4, 4);
    for (const [r, c] of [[21, '#8c9094'], [17, '#4a5258'], [15, '#26323c']] as const) { g.fillStyle = c; g.beginPath(); g.arc(32, 38, r, 0, 7); g.fill(); }
    fill('#5a7a90', 22, 40, 20, 7); fill('#a04a50', 25, 43, 8, 5); fill('#9ab4c0', 24, 28, 7, 3);
  },
  /** Boxes, tapes and blister packs shown face out. */
  covers: ({ rng, fill }) => {
    fill('#4a4640');
    for (let y = 0; y < 4; y++) { for (let x = 0; x < 6; x++) { const X = x * 11 - 1 + (x ? 0 : 1), Y = y * 16 + 1; fill(rng.pick(['#b83a30', '#24507c', '#d8a030', '#3a6a48', '#e0d8c4', '#5a2f6a', '#1c1c22', '#c86a90']), X, Y, 10, 13); fill(rng.pick(['#f0e8c8', '#f0b040', '#80c0d0']), X + 1, Y + 2, rng.int(4, 8), 2); fill(rng.pick(['#e0a890', '#90a0b0', '#30302c']), X + 2, Y + 6, rng.int(3, 6), 5); } fill('#a8a498', 0, y * 16 + 14, 64, 2); }
  },
  /** A letter board or price list. Lines are unreadable at this size, as they are across a real room. */
  menu: ({ rng, fill }) => {
    fill('#1e2422'); fill('#7a5a3a', 0, 0, 64, 3); fill('#7a5a3a', 0, 61, 64, 3); fill('#7a5a3a', 0, 0, 2, 64); fill('#7a5a3a', 62, 0, 2, 64); fill('#e8c050', 14, 7, 36, 5);
    for (const X of [6, 36]) for (let y = 17; y < 57; y += 5) { let x = X; for (let i = rng.int(2, 3); i--;) { const w = rng.int(3, 5); fill('#e4e0d0', x, y, w, 2); x += w + 1; } fill('#e88a50', X + 18, y, 4, 2); }
  },
  /** Tools hung on a board. */
  tools: ({ rng, fill }) => {
    fill('#b89a70'); for (let y = 3; y < 64; y += 6) for (let x = 3; x < 64; x += 6) fill('#80684a', x, y, 1, 1);
    for (let i = 0; i < 7; i++) { const x = 4 + i * 9, h = rng.int(14, 22); fill('#54585c', x, 5, 3, h); fill('#74787c', x - 2, 5, 7, 5); fill(rng.pick(['#b83828', '#2a5a90', '#d0a028']), x, 5 + h, 3, 7); }
    for (let i = 0; i < 5; i++) { const x = 4 + i * 12; fill('#3c4044', x, 40, 8, 8); fill('#b89a70', x + 2, 42, 4, 4); fill('#6a6e72', x + 3, 48, 2, 11); }
  },
} satisfies Record<string, Tile>;
