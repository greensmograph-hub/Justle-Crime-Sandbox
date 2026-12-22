import type { Tile } from '../../render/tile';

/** Extra 64px surfaces for these rooms. Each one costs 16 KB of video memory, so add one only when tinting an existing tile won't do. */
export const WORK_TILES = {
  /** A computer screen with a window or two open. Tint it for green terminals or blue desktops. */
  screen: ({ fill, rng }) => {
    fill('#5c6068'); fill('#f4f4f4', 5, 6, 40, 44); fill('#9aa0b0', 5, 6, 40, 5);
    for (let y = 0; y < 8; y++) fill(rng.pick(['#707680', '#8a909a']), 8, 14 + y * 4, rng.int(12, 33), 2);
    fill('#e0e2e8', 34, 28, 26, 24); fill('#7c84a0', 34, 28, 26, 4); for (let x = 0; x < 5; x++) { const h = rng.int(4, 15); fill('#6a7080', 37 + x * 4, 50 - h, 3, h); } fill('#c4c6cc', 0, 58, 64, 6); fill('#7a7e88', 2, 59, 10, 4);
  },
  /** Four steel drawers with handles and label holders. */
  drawers: ({ fill, noise }) => { fill('#d8d8d6'); noise(90, 0.1); for (let y = 0; y < 4; y++) { fill('#8a8a8a', 0, y * 16, 64, 1); fill('#f2f2f0', 1, y * 16 + 1, 62, 1); fill('#a8a8a6', 1, y * 16 + 14, 62, 1); fill('#fbf8e8', 23, y * 16 + 4, 18, 4); fill('#5c5c5e', 22, y * 16 + 10, 20, 2); } fill('#8a8a8a', 0, 0, 1, 64); fill('#8a8a8a', 63, 0, 1, 64); },
  /** Safe deposit boxes, each with two keyholes. */
  deposit: ({ fill, noise }) => { fill('#5a5a5c'); for (let y = 0; y < 8; y++) for (let x = 0; x < 4; x++) { const c = x * 16, r = y * 8; fill('#d4d2cc', c + 1, r + 1, 14, 6); fill('#f4f2ec', c + 1, r + 1, 14, 1); fill('#3a3a3c', c + 10, r + 3, 1, 2); fill('#3a3a3c', c + 12, r + 3, 1, 2); fill('#8c8a84', c + 3, r + 3, 4, 2); } noise(120, 0.12); },
  /** A board somebody has been presenting on. Tinted blue it passes for a technical drawing. */
  board: ({ fill, g, rng }) => {
    fill('#a4a6a8'); fill('#f6f6f4', 2, 2, 60, 58); g.strokeStyle = '#30343c'; g.lineWidth = 1; g.beginPath(); g.moveTo(8.5, 10); g.lineTo(8.5, 34.5); g.lineTo(36, 34.5); g.stroke();
    g.strokeStyle = '#c03a30'; g.beginPath(); g.moveTo(9, 31); g.lineTo(16, 25); g.lineTo(22, 28); g.lineTo(34, 11); g.stroke();
    for (let y = 0; y < 5; y++) fill(y % 2 ? '#3a5a98' : '#4a4e56', 41, 10 + y * 5, rng.int(8, 18), 1); for (let y = 0; y < 3; y++) fill('#4a4e56', 9, 41 + y * 5, rng.int(18, 46), 1); g.strokeStyle = '#3a5a98'; g.strokeRect(42.5, 38.5, 13, 12);
  },
  /** A cork board full of notices. */
  cork: ({ fill, noise, rng }) => { fill('#7a5a3a'); fill('#b58a58', 3, 3, 58, 58); noise(260, 0.16); for (let y = 0; y < 3; y++) for (let x = 0; x < 4; x++) if (rng.chance(0.85)) { const a = 5 + x * 14 + rng.int(0, 3), b = 5 + y * 18 + rng.int(0, 4), h = rng.int(9, 14); fill(rng.pick(['#f4f0e0', '#f0e08a', '#e8b0a0', '#b0d0e0', '#f4f4f4']), a, b, 11, h); for (let i = 3; i < h - 2; i += 3) fill('#8a8478', a + 2, b + i, rng.int(4, 7), 1); fill('#c03028', a + 5, b, 2, 2); } },
  /** Yellow and black safety stripes. */
  hazard: ({ fill, noise }) => { for (let y = 0; y < 64; y++) for (let x = -1; x < 3; x++) { fill('#e0b428', x * 32 + (y % 32), y, 16, 1); fill('#26262a', x * 32 + (y % 32) + 16, y, 16, 1); } noise(180, 0.22); },
} satisfies Record<string, Tile>;
