import type { Tile } from '../../render/tile';

/** Extra 64px surfaces for these rooms. Each one costs 16 KB of video memory, so add one only when tinting an existing tile won't do. */
export const SERVICE_TILES = {
  /** Machine control panel: two dials, a readout, lamps and switches. */
  gauges: ({ fill, noise, g }) => {
    fill('#b8bcb8'); noise(90, 0.12); fill('#6c706e', 0, 0, 64, 2); fill('#6c706e', 0, 62, 64, 2); fill('#6c706e', 0, 0, 2, 64); fill('#6c706e', 62, 0, 2, 64);
    for (const [x, a] of [[17, -2.2], [47, -0.7]]) {
      g.fillStyle = '#2c2e30'; g.beginPath(); g.arc(x, 18, 12, 0, 7); g.fill(); g.fillStyle = '#f0ecdc'; g.beginPath(); g.arc(x, 18, 10, 0, 7); g.fill();
      g.strokeStyle = '#c03020'; g.lineWidth = 2; g.beginPath(); g.moveTo(x, 18); g.lineTo(x + Math.cos(a) * 8, 18 + Math.sin(a) * 8); g.stroke();
    }
    fill('#18241c', 7, 36, 28, 10); fill('#60e080', 10, 39, 4, 4); fill('#60e080', 16, 39, 4, 4); fill('#60e080', 24, 39, 7, 4);
    fill('#e04030', 41, 36, 5, 5); fill('#f0b030', 48, 36, 5, 5); fill('#50c060', 55, 36, 5, 5);
    for (let i = 0; i < 6; i++) { fill('#4a4e50', 7 + i * 9, 51, 6, 8); fill('#e0e0dc', 9 + i * 9, i % 2 ? 52 : 55, 2, 3); }
  },
  /** Open breaker board under a warning plate. */
  breakers: ({ fill, noise, rng }) => {
    fill('#8c9498'); noise(80, 0.12); fill('#5c6468', 0, 0, 64, 2); fill('#5c6468', 0, 0, 2, 64); fill('#5c6468', 62, 0, 2, 64); fill('#5c6468', 0, 62, 64, 2);
    fill('#e8bc28', 22, 4, 20, 9); fill('#1c1c1c', 30, 5, 4, 5); fill('#1c1c1c', 30, 11, 4, 1); fill('#2c3032', 8, 16, 48, 43);
    for (let y = 0; y < 7; y++) for (const x of [10, 34]) { fill('#141618', x, 18 + y * 6, 20, 5); fill('#e8e4d8', x + (rng.chance(0.8) ? 12 : 3), 19 + y * 6, 5, 3); fill(rng.chance(0.85) ? '#50c060' : '#e04030', x + 1, 19 + y * 6, 1, 3); }
  },
  /** A bank of twelve letter boxes. Grey, for tinting brass, steel or painted. */
  mailbox: ({ fill, noise }) => {
    fill('#6a6a66');
    for (let y = 0; y < 4; y++) for (let x = 0; x < 3; x++) { const a = 1 + x * 21, b = 1 + y * 16; fill('#d4d2cc', a, b, 20, 14); fill('#f4f2ec', a, b, 20, 1); fill('#94928c', a, b + 13, 20, 1); fill('#3c3c3a', a + 4, b + 3, 12, 2); fill('#f8f6f0', a + 5, b + 7, 7, 3); fill('#54524e', a + 15, b + 8, 2, 3); }
    noise(110, 0.14);
  },
  /** Louvres: vents, plant casings, locker tops. */
  grille: ({ fill, noise }) => { fill('#c4c6c6'); for (let y = 0; y < 8; y++) { fill('#4c5052', 4, 4 + y * 7, 56, 4); fill('#e4e6e6', 4, 8 + y * 7, 56, 1); } noise(70, 0.14); },
  /** Round fan behind a guard. */
  fan: ({ fill, noise, g }) => {
    fill('#b4b8b8'); noise(60, 0.12); g.fillStyle = '#1c2022'; g.beginPath(); g.arc(32, 32, 28, 0, 7); g.fill();
    g.fillStyle = '#70787c'; for (let i = 0; i < 5; i++) { g.beginPath(); g.moveTo(32, 32); g.arc(32, 32, 25, i * 1.257, i * 1.257 + 0.7); g.fill(); }
    g.strokeStyle = '#a4aaac'; g.lineWidth = 1; for (const r of [9, 17, 25]) { g.beginPath(); g.arc(32, 32, r, 0, 7); g.stroke(); } fill('#d0d4d4', 28, 28, 8, 8);
  },
  /** Front-loading washer or dryer. */
  washer: ({ fill, noise, g }) => {
    fill('#ecece8'); noise(60, 0.08); fill('#b4b4b0', 0, 0, 2, 64); fill('#b4b4b0', 62, 0, 2, 64); fill('#34444e', 4, 4, 34, 9); fill('#70d0e0', 7, 6, 10, 5); fill('#d0a030', 43, 5, 5, 7); fill('#4a4a4a', 52, 5, 8, 7); fill('#b8b8b4', 0, 15, 64, 1);
    g.fillStyle = '#a0a4a8'; g.beginPath(); g.arc(32, 39, 20, 0, 7); g.fill(); g.fillStyle = '#1c2830'; g.beginPath(); g.arc(32, 39, 16, 0, 7); g.fill(); g.fillStyle = '#7088a0'; g.beginPath(); g.arc(32, 44, 11, 0.1, 3.04); g.fill(); fill('#c8dce8', 22, 29, 6, 3); fill('#808488', 50, 36, 4, 8);
  },
} satisfies Record<string, Tile>;
