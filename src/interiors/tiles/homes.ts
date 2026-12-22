import type { Tile } from '../../render/tile';

/**
 * Extra 64px surfaces for these rooms. Each one costs 16 KB of video memory, so add one only when tinting an existing tile won't do.
 * All are painted in light greys and take their colour from the room.
 */
export const HOME_TILES = {
  /** Two cupboard doors under two drawers. */
  cabinet: ({ fill, noise }) => {
    fill('#e8e8e8'); noise(70, 0.08);
    for (const x of [1, 33]) { for (const [y, h] of [[1, 13], [16, 47]]) { fill('#9a9a9a', x, y, 30, h); fill('#f2f2f2', x + 1, y + 1, 28, h - 2); } fill('#c4c4c4', x + 5, 22, 20, 35); fill('#dedede', x + 6, 23, 18, 33); fill('#6a6a6a', x + 11, 7, 8, 2); }
    fill('#6a6a6a', 27, 20, 2, 8); fill('#6a6a6a', 35, 20, 2, 8);
  },
  curtain: ({ fill, noise }) => { for (let x = 0; x < 64; x++) { const v = Math.round(200 + 45 * Math.sin(x * 0.59)); fill(`rgb(${v},${v},${v})`, x, 0, 1, 64); } noise(80, 0.08); fill('rgba(0,0,0,.25)', 0, 0, 64, 4); fill('rgba(0,0,0,.2)', 0, 60, 64, 4); },
  /** Striped paper with small flowers, above a skirting board. */
  wallpaper: ({ fill, noise }) => {
    fill('#dcdad4'); for (let x = 0; x < 64; x += 16) { fill('#eeece6', x, 0, 8, 64); for (let y = 0; y < 56; y += 14) { const v = y + (x % 32 ? 7 : 0); fill('#b8b2a8', x + 11, v + 1, 3, 1); fill('#b8b2a8', x + 12, v, 1, 3); } }
    noise(120, 0.06); fill('#c4beb2', 0, 57, 64, 7); fill('#8a8478', 0, 56, 64, 1);
  },
  rug: ({ fill, noise }) => {
    fill('#8a8a8a'); fill('#f0f0f0', 3, 3, 58, 58); fill('#b0b0b0', 7, 7, 50, 50); fill('#dcdcdc', 10, 10, 44, 44);
    for (let y = 0; y < 22; y++) { const w = 22 - Math.abs(y - 11) * 2; fill(y % 5 < 2 ? '#f8f8f8' : '#8c8c8c', 32 - w / 2, 21 + y, w, 1); }
    for (const [x, y] of [[14, 14], [44, 14], [14, 44], [44, 44]]) { fill('#8c8c8c', x, y, 6, 6); fill('#f4f4f4', x + 2, y + 2, 2, 2); } noise(200, 0.12);
  },
  marble: ({ g, rng, fill, noise }) => {
    fill('#efefef'); noise(60, 0.05); for (let i = 0; i < 9; i++) { let x = rng.int(0, 63), y = 0; g.fillStyle = i % 3 ? 'rgba(120,120,130,.28)' : 'rgba(80,80,90,.4)'; while (y < 64) { g.fillRect(x & 63, y, rng.int(1, 2), 2); x += rng.int(-1, 3); y += 2; } }
    fill('#c8c8c8', 0, 0, 64, 1); fill('#c8c8c8', 0, 0, 1, 64);
  },
  /** A framed print: sun over a skyline. */
  art: ({ rng, fill, noise }) => {
    fill('#2c2824'); fill('#f6f4ee', 3, 3, 58, 58); fill('#d8d8d8', 8, 8, 48, 48); fill('#ffffff', 34, 14, 12, 12); fill('#ffffff', 32, 17, 16, 6);
    for (let x = 8; x < 56; x += 6) { const h = rng.int(10, 28); fill(x % 4 ? '#7a7a7a' : '#5a5a5a', x, 56 - h, 6, h); fill('#e8e8e8', x + 2, 59 - h, 1, 2); } noise(80, 0.1);
  },
} satisfies Record<string, Tile>;
