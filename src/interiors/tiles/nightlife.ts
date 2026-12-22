import type { Tile } from '../../render/tile';

/** Extra 64px surfaces for these rooms. Each one costs 16 KB of video memory, so add one only when tinting an existing tile won't do. */
export const NIGHTLIFE_TILES = {
  /** Lit shelves of bottles. Behind bars, and in drinks fridges. */
  bottles: ({ rng, fill }) => {
    fill('#4a3428');
    for (let y = 0; y < 2; y++) {
      fill('#8a6440', 0, y * 32, 64, 28); fill('#b88a50', 0, y * 32 + 16, 64, 12);
      for (let x = 1; x < 60; x += 7) { const h = rng.int(12, 17), b = y * 32 + 28, c = rng.pick(['#2f6a3c', '#a85a20', '#d8d4c0', '#7a2820', '#3a6a90', '#c8a040', '#26302c']); fill(c, x, b - h, 5, h); fill(c, x + 1, b - h - 6, 3, 6); fill('#e8e0c8', x, b - h + 5, 5, 4); fill('rgba(255,255,255,.35)', x, b - h, 1, h); }
      fill('#2c1e16', 0, y * 32 + 28, 64, 4);
    }
  },
  /** A gig or film poster in pale inks, made to be tinted. */
  poster: ({ g, rng, fill }) => {
    fill('#f4f0e4'); fill('#c8c4b8', 3, 3, 58, 42); g.fillStyle = '#fff'; g.beginPath(); g.arc(32, 22, 15, 0, 7); g.fill();
    fill('#4a4644', 25, 14, 14, 15); fill('#4a4644', 17, 29, 30, 16); fill('#24201e', 24, 11, 16, 6); fill('#f4f0e4', 26, 20, 12, 3);
    fill('#24201e', 6, 48, 52, 6); for (let x = 9; x < 54; x += rng.int(5, 8)) fill('#f4f0e4', x, 48, 1, 6); fill('#77726a', 14, 57, 36, 2);
  },
} satisfies Record<string, Tile>;
