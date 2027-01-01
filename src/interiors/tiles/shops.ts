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
  covers: ({ rng, fill, noise }) => {
    fill('#322f30');
    for (let row = 0; row < 4; row++) {
      const y = row * 16 + 1;
      for (let col = 0; col < 6; col++) {
        const x = 0.5 + col * 10.5;
        const ink = rng.pick(['#b83a30', '#24507c', '#bf8628', '#3a6a48', '#5a2f6a', '#282637', '#a45270']);
        const paper = rng.pick(['#f0e8c8', '#ffc454', '#9cd7dc']);
        fill(ink, x, y, 10, 13);
        fill('rgba(0,0,0,.38)', x, y, 1, 13);
        fill('rgba(255,255,255,.3)', x + 1, y, 0.5, 13);
        fill(paper, x + 2, y + 1, 7, 1.5);
        fill(paper, x + 2, y + 3, rng.int(3, 6), 0.5);
        if (rng.chance(0.5)) {
          // Portrait silhouette against a light panel.
          fill(paper, x + 2, y + 4.5, 7, 7);
          fill('#302834', x + 4, y + 5.5, 3, 3.5);
          fill('#302834', x + 3, y + 9, 5, 2.5);
        } else {
          for (let j = 0; j < 3; j++) fill(paper, x + 2 + j * 2, y + 8 - j * 1.5, 1.5, 3 + j * 1.5);
        }
        fill('#eee2ca', x + 7, y + 11.5, 2, 1);
      }
      fill('#aaa699', 0, y + 13, 64, 2);
      fill('#514e48', 0, y + 14.5, 64, 0.5);
    }
    noise(95, 0.09);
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
