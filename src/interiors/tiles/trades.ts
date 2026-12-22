import type { Tile } from '../../render/tile';

/** Surfaces for the newer businesses, shared between their shop floors and the machines players place. */
export const TRADE_TILES = {
  /** Fans and status lights of graphics cards, four to a tile. */
  gpus: ({ g, rng, fill }) => {
    fill('#1c1e22');
    for (let y = 0; y < 4; y++) {
      fill('#34383e', 1, y * 16 + 1, 62, 14); fill(rng.pick(['#3ad080', '#3a90e0', '#e04a5a']), 56, y * 16 + 3, 4, 10);
      for (const x of [11, 28, 45]) { g.fillStyle = '#0c0d10'; g.beginPath(); g.arc(x, y * 16 + 8, 6, 0, 7); g.fill(); fill('#5a6068', x - 5, y * 16 + 7, 10, 2); fill('#5a6068', x - 1, y * 16 + 3, 2, 10); }
    }
  },
  /** A rack of handsets, all awake and all scrolling. */
  phoneGrid: ({ rng, fill }) => {
    fill('#202228');
    for (let y = 0; y < 5; y++) for (let x = 0; x < 8; x++) {
      const u = x * 8 + 1, v = y * 13; fill('#0c0c10', u, v, 6, 12); fill(rng.pick(['#e8f0f8', '#7ac0f0', '#f0a0b0', '#a0e0a0', '#f0e0a0']), u + 1, v + 1, 4, 9); fill('#40485a', u + 1, v + rng.int(3, 7), 4, 2);
    }
  },
  /** Velvet trays of gold and stones. */
  jewels: ({ g, rng, fill }) => {
    fill('#2a1c3c');
    for (let y = 0; y < 3; y++) for (let x = 0; x < 3; x++) {
      const u = x * 21 + 11, v = y * 21 + 9; g.strokeStyle = rng.chance(0.7) ? '#f0c850' : '#dce4ec'; g.lineWidth = 2; g.beginPath(); g.arc(u, v, 6, 0, 7); g.stroke();
      fill(rng.pick(['#a8f0ff', '#ffffff', '#ff90a8']), u - 2, v + 5, 4, 4);
    }
  },
} satisfies Record<string, Tile>;
