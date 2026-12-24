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
  /** A chequered floor, two squares each way, made to be tinted. */
  checker: ({ fill, noise }) => { fill('#e0e0e0'); fill('#6c6c6c', 0, 0, 32, 32); fill('#6c6c6c', 32, 32, 32, 32); noise(60, 0.1); },
  /** Riveted steel floor plates, two each way. */
  plate: ({ fill, noise }) => { fill('#c8c8cc'); noise(160, 0.16); for (const at of [0, 32]) { fill('#585860', at, 0, 1, 64); fill('#585860', 0, at, 64, 1); } for (let x = 3; x < 64; x += 8) for (const y of [3, 28, 35, 60]) { fill('#f0f0f4', x, y, 2, 2); fill('#66666c', x, y + 2, 2, 1); } },
  /** Big painted blocks in staggered courses. */
  blockwork: ({ rng, fill, noise }) => { fill('#565660'); for (let y = 0; y < 4; y++) for (let x = y % 2 ? -16 : 0; x < 64; x += 32) { const v = rng.int(170, 215); fill(`rgb(${v},${v},${v + 6})`, x + 1, y * 16 + 1, 30, 14); } noise(150, 0.22); },
  /** Black lacquer panels framed in gold, as they were between the wars. */
  deco: ({ fill, noise }) => {
    fill('#171412'); noise(60, 0.12); const gold = '#a8843c';
    for (const [x, y, w, h] of [[6, 5, 52, 40], [6, 50, 52, 10]]) { fill(gold, x, y, w, 1); fill(gold, x, y + h, w + 1, 1); fill(gold, x, y, 1, h); fill(gold, x + w, y, 1, h); }
    fill(gold, 0, 47, 64, 1); fill(gold, 0, 1, 64, 1);
  },
} satisfies Record<string, Tile>;
