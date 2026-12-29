import type { ClubKind } from '../sim/data';
import type { Place } from './gaming';
import * as M from './models';
import type { Shape } from './shape';

const at = (x: number, z: number, dx: number, dz: number, seat = 0, y = 0): Place => ({ x, z, dx, dz, seat, y });
/** Where guests and staff go at each piece, in the order they fill up. Dancers face every way. */
export const CLUB_PLACES: Record<ClubKind, { guests: Place[]; staff: Place[]; dancing?: boolean }> = {
  clubbar: { guests: [at(1.05, 1.72, 0, -1, 0.66), at(1.75, 1.72, 0, -1, 0.66), at(0.38, 1.72, 0, -1, 0.66), at(2.42, 1.72, 0, -1, 0.66)], staff: [at(1.4, 0.66, 0, 1)] },
  booth: { guests: [at(0.3, 0.72, 1, 0, 0.45), at(1.6, 0.72, -1, 0, 0.45), at(0.3, 0.3, 1, 0, 0.45), at(1.6, 0.3, -1, 0, 0.45)], staff: [] },
  dancefloor: { guests: [at(0.8, 0.9, 0.6, 0.8), at(1.75, 0.8, -0.7, 0.7), at(1.3, 1.6, 0, -1), at(0.5, 1.9, 0.8, -0.6), at(2.1, 1.85, -0.8, -0.6), at(1.35, 0.4, 0, 1)], staff: [], dancing: true },
  jukebox: { guests: [], staff: [] },
  decks: { guests: [], staff: [at(1.2, 0.36, 0, 1)] },
  stage: { guests: [at(1.1, 2.1, 0, -1), at(1.95, 2.12, -0.2, -1), at(0.45, 2.08, 0.3, -1)], staff: [at(1.95, 1.12, 0, 1, 0, 0.32)] },
};
const LIT = [0xff4a90, 0x40c0ff, 0xffc040, 0x8050ff], PAD = 0x7a2440;

/** The pieces a club is made of. Up to 1,300 triangles each. `stock` fills the shelf behind the bar, 0 to 9. */
export function club(a: Shape, kind: ClubKind, stock: number, tier: 1 | 2 | 3 = 2) {
  const cheap = tier === 1, pro = tier === 3;
  const pad = cheap ? 0xb06537 : pro ? 0x225758 : PAD;
  const lights = cheap ? [0xff9240, 0xef5240, 0xfbb445, 0xb84929] : pro ? [0x31efde, 0x4074df, 0xf6bf54, 0x238c8d] : LIT;
  const wood = a.tex('grain', cheap ? 0xb78858 : pro ? 0x49251f : 0x6a4030, 1), dark = a.flat(0x221e28), chrome = a.flat(pro ? 0xe3b356 : 0xc8ccd0);
  switch (kind) {
    case 'clubbar': {
      if (pro) a.box(0.142, 0.124, 1.392, 2.658, 0.17, 1.459, chrome);
      if (tier !== 2) for (const x of [0.1, 2.7]) a.tube(x, 0.2, 1.42, x, 0.2, 1.52, 0.025, chrome, 0.025, 5);
      if (tier !== 2) for (const x of [0.06, 2.658]) a.box(x, 0.08, 1.254, x + 0.082, 1.03, 1.462, cheap ? wood : chrome);
      a.block(0, 0, 0, 2.8, 0.9, 0.36, dark, wood, 0.015); a.face(0.04, 0.96, 2.76, 2.0, 0.03, a.flat(0x3a2a48, 0.9)); for (const y of [1.3, 1.66]) a.block(0.04, y, 0.02, 2.76, y + 0.03, 0.22, wood, wood, 0.006); for (const x of [0, 2.74]) a.block(x, 0.9, 0, x + 0.06, 2.04, 0.24, wood, wood, 0.01);
      // Bottles have four sides and no label: M.bottle is six times the triangles, and there are a lot of them.
      const n = Math.min(12, 3 + stock * 2); for (let i = 0; i < n; i++) { const x = 0.25 + (i % 5) * 0.56, y = [0.9, 1.33, 1.69][Math.floor(i / 5)], h = 0.25 + (i % 3) * 0.025; a.lathe(x, 0.12, [[0.05, y], [0.05, y + h * 0.6], [0.016, y + h * 0.78], [0.016, y + h]], a.flat([0x2f6a3c, 0xb87830, 0xd0e0e0, 0x7a2a20, 0x3050a0][(i * 7) % 5]), 4); }
      a.block(0, 0, 1.02, 2.8, 1.03, 1.42, dark, undefined, 0.02); a.block(-0.02, 1.03, 0.94, 2.82, 1.09, 1.5, wood, a.tex('grain', 0x8a5840, 1), 0.02); for (let i = 0; i < 4; i++) M.panelled(a, 0.06 + i * 0.69, 0.16, 0.7 + i * 0.69, 0.9, 1.422, 0.015, 0.06, wood);
      a.face(0.03, 0.94, 2.77, 0.99, 1.426, a.flat(lights[0], 1)); a.face(0.03, 0.07, 2.77, 0.11, 1.426, a.flat(lights[1], 1)); a.tube(0.05, 0.2, 1.52, 2.75, 0.2, 1.52, 0.02, chrome, 0.02, 6);
      a.block(0.45, 1.09, 1.0, 0.6, 1.34, 1.14, chrome, undefined, 0.02); for (const x of [0.48, 0.57]) a.tube(x, 1.3, 1.02, x, 1.42, 0.98, 0.012, wood, 0.016, 5); a.block(2.2, 1.09, 0.98, 2.5, 1.24, 1.2, a.flat(0x3a3e44), undefined, 0.015); a.face(2.24, 1.14, 2.46, 1.21, 1.203, a.flat(0x60e0a0, 1));
      for (const p of CLUB_PLACES.clubbar.guests) { M.stool(a, p.x, p.z, 0.66, pad); a.lathe(p.x + 0.12, 1.34, [[0.026, 1.09], [0.034, 1.2], [0, 1.17]], a.flat(0xe0a840, 0.9), 5); } break;
    }
    case 'booth': {
      if (tier !== 2) for (const x of [0.025, 1.425]) a.block(x, 0.055, 1.127, x + 0.45, pro ? 0.247 : 0.153, 1.2, cheap ? wood : chrome);
      const p = a.tex('fabric', pad, 0.5); for (const x of [0, 1.4]) { a.block(x, 0, 0, x + 0.5, 0.28, 1.2, dark, undefined, 0.01); a.cushion(x, 0.28, 0, x + 0.5, 0.45, 1.2, p, 0.05); a.cushion(x ? 1.76 : 0, 0.45, 0, x ? 1.9 : 0.14, 1.15, 1.2, p, 0.05); }
      a.block(0.62, 0.7, 0.08, 1.28, 0.75, 1.12, wood, a.tex('grain', 0x8a5840, 1), 0.015); a.lathe(0.95, 0.6, [[0.2, 0], [0.19, 0.03], [0.04, 0.06], [0.04, 0.7]], chrome, 9); M.candle(a, 0.95, 0.75, 0.22); M.bottle(a, 0.82, 0.75, 0.4, 0x2f6a3c, 0xe8e0c8, 0.28);
      for (const [x, z] of [[0.76, 0.75], [1.14, 0.7], [0.78, 0.34], [1.12, 0.36]]) a.lathe(x, z, [[0.026, 0.75], [0.034, 0.85], [0.028, 0.84], [0, 0.78]], a.flat(0xe0a840, 0.9), 7); break;
    }
    case 'dancefloor': {
      a.block(0, 0, 0, 2.6, 0.03, 2.6, chrome, dark, 0.005); const n = cheap ? 4 : pro ? 7 : 5, s = 2.52 / n;
      for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { const x = 0.04 + i * s, z = 0.04 + j * s, y = 0.034; a.quad([x + 0.015, y, z + s - 0.015], [x + s - 0.015, y, z + s - 0.015], [x + s - 0.015, y, z + 0.015], [x + 0.015, y, z + 0.015], a.flat(lights[(i + j * 3) % 4], 0.95)); } break;
    }
    case 'jukebox':
      if (tier !== 2) for (const x of [0.04, 0.79]) a.block(x, 0.056, 0.42, x + 0.07, cheap ? 0.55 : 1.043, 0.561, cheap ? wood : chrome);
      M.jukebox(a, a.tex('covers', 0xffffff, 0, 1), tier === 2 ? 0xf0a050 : lights[0]); break;
    case 'decks': {
      if (tier !== 2) for (const x of [0.664, 1.626]) a.box(x, 0.072, 1.238, x + 0.11, pro ? 0.964 : 0.667, 1.35, cheap ? wood : chrome);
      for (const x of [0, 1.85]) M.speaker(a, x, 0.4, 0.55, 1.7, 0.5); a.block(0.62, 0, 0.78, 1.78, 0.98, 1.3, dark, undefined, 0.02); a.face(0.68, 0.12, 1.72, 0.88, 1.303, a.flat(lights[3], 1)); a.face(0.8, 0.26, 1.6, 0.74, 1.306, dark); for (let i = 0; i < 9; i++) { const h = 0.08 + ((i * 37) % 11) * 0.03; a.face(0.85 + i * 0.08, 0.3, 0.9 + i * 0.08, 0.3 + h, 1.309, a.flat(lights[i % 4], 1)); }
      for (const x of [0.66, 1.34]) { a.block(x, 0.98, 0.84, x + 0.4, 1.03, 1.22, a.flat(0x30323a), undefined, 0.01); a.lathe(x + 0.18, 1.03, [[0.15, 1.03], [0.15, 1.045], [0.05, 1.045], [0.05, 1.05], [0, 1.05]], [dark, a.flat(0x121214), a.flat(0xe05040), a.flat(0xe05040)], 14); a.tube(x + 0.35, 1.06, 0.88, x + 0.27, 1.06, 1.08, 0.008, chrome, 0.008, 4); }
      a.block(1.08, 0.98, 0.84, 1.32, 1.04, 1.22, a.flat(0x3a3e46), undefined, 0.01); for (let i = 0; i < 6; i++) a.box(1.11 + (i % 3) * 0.07, 1.04, 0.9 + (i >> 1) * 0.1, 1.14 + (i % 3) * 0.07, 1.055, 0.93 + (i >> 1) * 0.1, a.flat(lights[i % 4], 1)); break;
    }
    case 'stage': {
      if (tier !== 2) for (const x of [0.023, 2.88]) a.box(x, 0.312, 0.015, x + 0.094, cheap ? 0.98 : 2.29, 0.128, cheap ? wood : chrome);
      a.block(0, 0, 0, 3, 0.32, 1.6, dark, a.tex('grain', 0x8a5a40, 1), 0.02); for (let x = 0.2; x < 2.9; x += 0.4) a.face(x, 0.12, x + 0.12, 0.2, 1.603, a.flat(0xffe0a0, 1)); for (const x of [0.02, 2.92]) a.tube(x + 0.03, 0.32, 0.06, x + 0.03, 2.3, 0.06, 0.025, chrome, 0.025, 6); M.curtain(a, 0.08, 2.92, 0.34, 2.28, 0.06, a.tex('fabric', 0xa02438, 0.6)); a.tube(0.05, 2.3, 0.06, 2.95, 2.3, 0.06, 0.025, chrome, 0.025, 6);
      M.uprightPiano(a.at(0.2, 0.32, 0.2)); M.stool(a.at(0, 0.32, 0), 0.9, 1.0, 0.48, 0x24202a, 0.16); M.microphone(a, 1.95, 0.32, 1.46); M.amp(a, 2.3, 0.32, 0.2, 0.55); a.lathe(1.95, 1.15, [[0.42, 0.327], [0, 0.327]], a.flat(0xffe8b0, 1), 14); break;
    }
  }
}
