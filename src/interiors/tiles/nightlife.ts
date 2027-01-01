import type { Tile } from '../../render/tile';

/** Extra 64px surfaces for these rooms. Each one costs 16 KB of video memory, so add one only when tinting an existing tile won't do. */
export const NIGHTLIFE_TILES = {
  /** Lit shelves of bottles. Behind bars, and in drinks fridges. */
  bottles: ({ rng, fill, noise }) => {
    fill('#33221c');
    for (const b of [28, 60]) {
      fill('#715037', 0, b - 26, 64, 26);
      fill('#a87640', 0, b - 20, 64, 20);
      fill('#d19d58', 0, b - 11, 64, 11);
      for (let i = 0; i < 9; i++) {
        const w = rng.pick([4, 5, 6]), x = 4 + i * 7 - w / 2;
        const h = rng.int(11, 17), y = b - h, neck = rng.int(4, 7);
        const c = rng.pick(['#294f39', '#923f1b', '#d1ccb3', '#642821', '#34556a', '#a16a22', '#242d29']);
        const foil = rng.pick(['#e4b151', '#a03123', '#ddd5b7']);
        fill(c, x, y, w, h);
        fill(c, x + 0.5, y - 1, w - 1, 1);
        fill(c, x + w / 2 - 1, y - neck, 2, neck);
        fill(foil, x + w / 2 - 1.5, y - neck, 3, 1.5);
        fill('#eee1bd', x + 0.5, b - 9, w - 1, 6);
        fill(c, x + 1, b - 8, w - 2, 1);
        fill(foil, x + w / 2 - 1, b - 6, 2, 2);
        fill('rgba(255,252,216,.46)', x + 0.5, y, 0.5, h - 1);
        fill('rgba(0,0,0,.32)', x + w - 1, y, 1, h);
      }
      fill('#a37a52', 0, b, 64, 1);
    }
    noise(120, 0.08);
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
  blockwork: ({ rng, fill, noise }) => {
    fill('#696970');
    for (let y = 0; y < 64; y += 16) for (let x = (y / 16 % 2) * 16; x < 64; x += 32) {
      const v = rng.int(176, 204);
      for (let a = x; a > -32; a -= 64) {
        fill(`rgb(${v},${v},${v + 6})`, a + 0.5, y + 0.5, 31, 15);
        fill('rgba(255,255,255,.26)', a + 1, y + 0.5, 30, 0.5);
        fill('rgba(0,0,0,.17)', a + 0.5, y + 14.5, 31, 1);
      }
    }
    noise(220, 0.24);
  },
  /** Black lacquer panels framed in gold, as they were between the wars. */
  deco: ({ fill, noise }) => {
    fill('#171412'); noise(60, 0.12); const gold = '#a8843c';
    for (const [x, y, w, h] of [[6, 5, 52, 40], [6, 50, 52, 10]]) { fill(gold, x, y, w, 1); fill(gold, x, y + h, w + 1, 1); fill(gold, x, y, 1, h); fill(gold, x + w, y, 1, h); }
    fill(gold, 0, 47, 64, 1); fill(gold, 0, 1, 64, 1);
  },
} satisfies Record<string, Tile>;
