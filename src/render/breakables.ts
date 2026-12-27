import type { BizKind } from '../world/city';
import { cooler, showcase, machine, type Panel } from './equipment';
import { Rng } from '../core/rng';
import type { Fixture } from '../sim/breaking';
import type { Shape } from './shape';

/** What things that can be smashed look like, see src/sim/breaking.ts. */
export const SIZE: Record<Fixture, { w: number; d: number; h: number }> = {
  cooler: { w: 0.9, d: 0.6, h: 1.7 }, case: { w: 1.1, d: 0.6, h: 1.05 }, screen: { w: 0.9, d: 0.45, h: 1.45 }, jukebox: { w: 0.9, d: 0.6, h: 1.4 },
  machine: { w: 0.9, d: 0.7, h: 1.15 }, chair: { w: 0.7, d: 0.8, h: 1.15 }, mirror: { w: 0.8, d: 0.35, h: 1.7 },
};
/** How much of its height a wrecked one keeps. */
export const STUMP = 0.45;

/** Draws one into its own frame: x along the wall from 0 to w, z out into the room. `stage` is 0 whole, 1 cracked, 2 wrecked. */
export function drawBreakable(s: Shape, kind: Fixture, stage: number, seed: number, biz: BizKind, slot: number) {
  const { w, d, h } = SIZE[kind], rng = new Rng(seed), dead = stage === 2;
  const lit = (color: number) => s.flat(dead ? 0x1c1c20 : color, dead ? s.glow * 0.6 : 1), body = (color: number) => s.flat(dead ? shade(color) : color);
  const top = dead ? h * STUMP : h;
  let panel: Panel | undefined;
  switch (kind) {
    case 'cooler':
      if (!dead) { cooler(s, biz === 'bar'); break; }
      s.box(0, 0, 0, w, top, d, body(0xd8dce0));
      s.face(0.08, 0.2, w - 0.08, top - 0.15, d + 0.01, lit(0));
      break;
    case 'case':
      if (!dead && biz !== 'clicks' && biz !== 'render') { showcase(s, biz, slot); panel = { x: 0.04, y: 0.15, z: 0.604, w: 1.02, h: 0.48 }; break; }
      s.box(0, 0, 0, w, Math.min(top, 0.7), d, body(0x6a4a34));
      if (!dead) { s.box(0.04, 0.7, 0.04, w - 0.04, h, d - 0.04, s.flat(0xa8d0e0, 1)); for (let i = 0; i < 4; i++) s.box(0.12 + i * 0.24, h, 0.2, 0.26 + i * 0.24, h + 0.08, 0.36, s.flat(rng.pick([0xf0c850, 0xe8e8f0, 0xc84860, 0x50a0c8]), 1)); }
      break;
    case 'screen':
      s.box(0.1, 0, 0.05, w - 0.1, Math.min(top, 0.75), d - 0.05, body(0x3a3c42));
      s.box(dead ? 0.15 : 0, dead ? top - 0.12 : 0.78, 0.12, w - (dead ? 0 : 0), dead ? top + 0.1 : h, 0.26, body(0x222226));
      if (!dead) s.face(0.05, 0.83, w - 0.05, h - 0.05, 0.27, lit(0x70c0f0));
      break;
    case 'jukebox':
      s.box(0, 0, 0, w, top, d, body(0x8a3048));
      s.face(0.1, 0.12, w - 0.1, Math.min(top - 0.08, 0.6), d + 0.01, lit(0xe0a050));
      if (!dead) { s.face(0.15, 0.75, w - 0.15, 1.2, d + 0.01, s.tex('covers', 0xffffff, 1.2, 1)); s.box(0.08, h, 0.05, w - 0.08, h + 0.14, d - 0.05, lit(0xf0d060)); }
      break;
    case 'machine':
      if (!dead) { panel = machine(s, biz, slot); if (panel) break; }
      s.box(0, 0, 0, w, top, d, body(0x9aa4ac));
      s.face(0.1, 0.15, w * 0.6, Math.min(top - 0.1, 0.7), d + 0.01, body(0x2c3034));
      if (!dead) for (let i = 0; i < 3; i++) s.face(w * 0.68, 0.45 + i * 0.2, w - 0.08, 0.57 + i * 0.2, d + 0.01, lit([0x50e070, 0xf0c040, 0xe05040][i]));
      break;
    case 'chair':
      s.box(w * 0.35, 0, d * 0.3, w * 0.65, 0.42, d * 0.6, s.flat(0x8a8e94));
      if (dead) s.box(0.05, 0.12, 0.3, w - 0.02, 0.3, d, body(0xa83830));
      else { s.box(0.08, 0.42, 0.1, w - 0.08, 0.6, d - 0.1, body(0xa83830)); s.box(0.1, 0.6, 0.06, w - 0.1, h, 0.22, body(0xa83830)); s.box(0.02, 0.62, 0.2, 0.1, 0.74, d - 0.2, s.flat(0xc8ccd0)); s.box(w - 0.1, 0.62, 0.2, w - 0.02, 0.74, d - 0.2, s.flat(0xc8ccd0)); }
      break;
    case 'mirror':
      s.box(0.05, 0, 0.05, w - 0.05, 0.08, d - 0.05, s.flat(0x5a3c28));
      s.box(0, 0.08, 0.12, w, top, 0.2, body(0x8a6a40));
      if (!dead) s.face(0.07, 0.16, w - 0.07, h - 0.08, 0.21, s.flat(0xc0e0f0, 1));
      break;
  }
  if (stage === 1) {
    // Cracks across the front.
    const z = d + 0.02, ink = s.flat(0x101014, 1), cx = w * (0.3 + rng.next() * 0.4), cy = h * (0.35 + rng.next() * 0.3), front = kind === 'mirror' ? 0.22 : kind === 'screen' ? 0.28 : z;
    const point = (x: number, y: number) => panel ? [panel.x + x / w * panel.w, panel.y + y / h * panel.h, panel.z] : [x, y, front];
    for (let i = 0; i < 6; i++) {
      const a = i * 1.05 + rng.next() * 0.6, len = 0.15 + rng.next() * 0.3, x = Math.max(0.02, Math.min(w - 0.02, cx + Math.cos(a) * len)), y = Math.max(0.05, Math.min(h - 0.05, cy + Math.sin(a) * len)), nx = -Math.sin(a) * 0.012, ny = Math.cos(a) * 0.012;
      s.quad(point(cx - nx, cy - ny), point(x, y), point(x, y + 0.004), point(cx + nx, cy + ny), ink);
    }
  }
  if (dead) {
    // Bits of it on the floor in front, and a bent panel on top of what is left.
    s.box(w * 0.2, top, d * 0.2, w * 0.8, top + 0.07, d * 0.7, s.flat(0x2a2a2e));
    for (let i = 0; i < 10; i++) {
      const x = rng.range(-0.15, w + 0.15), z = rng.range(d, d + 0.45), r = rng.range(0.03, 0.09), y = 0.012 + i * 0.001, p = i % 3 ? s.flat(0xc8e4f0, 1) : s.flat(0x3a3a40);
      s.quad([x - r, y, z], [x, y, z + r * 0.7], [x + r, y, z - r * 0.2], [x, y, z - r], p);
    }
  }
}
const shade = (c: number) => (((c >> 16) * 0.55) << 16) | ((((c >> 8) & 255) * 0.55) << 8) | (((c & 255) * 0.55) | 0);
