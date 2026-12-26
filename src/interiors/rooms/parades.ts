import * as M from '../../render/models';
import type { Shape } from '../../render/shape';
import { frame } from './shopDetail';
import { brandOf } from '../../world/brands';
import type { BizKind } from '../../world/city';
import { COUNTER } from '../../world/interior';
import type { Decorator, Kit, Side, Spot } from '../kit';
import { arcade, gondola, maybe, plant, posters, scaled, telly } from './props';

/** Shop floors of the trades that came with variety: gas station shops, liquor stores, gyms, tattoo parlors, record shops and arcades, and what each chain puts on its counter. */
const SIDES: Side[] = ['right', 'left'], many = (k: Kit, n: number) => Math.max(1, Math.round(n * scaled(k)));
const lights = (k: Kit, color = 0xf4fcff) => { const n = Math.max(1, Math.min(4, Math.round(k.w / 3.6))); for (let i = 0; i < n; i++) k.lamp(((i + 0.5) * k.w) / n, k.d * 0.42, 1.3, 0.22, color); };
const guest = (k: Kit, n: number, chance = 0.55) => { for (let i = 0; i < n; i++) if (k.rng.chance(chance)) k.person(i ? 1.6 + k.rng.next() * (k.w - 2.8) : k.w / 2 - 0.9, k.d - COUNTER - 0.55, 'guest', 0, 1); };
/** Bottles stood along a shelf or a case, a few colours at a time. */
const stand = (k: Kit, s: Spot, y: number, z: number, w: number, step = 0.12, hues = [0x3a6a3a, 0x8a5a2c, 0xc8d8d8, 0x6a2430]) => { for (let x = 0.08; x < w - 0.05; x += step) M.bottle(s.art, x, y, z, k.rng.pick(hues), k.rng.pick([0xf0e8d0, 0xd8b050, 0xc83a30]), 0.24 + k.rng.next() * 0.08); };

function marquee(a: Shape) {
  const ink = a.flat(0x191728);
  for (const x of [0.02, 0.64]) {
    a.quad([x, 1.62, 0.564], [x + 0.06, 1.62, 0.564], [x + 0.06, 1.86, 0.524], [x, 1.86, 0.524], ink);
  }
  for (let i = 0; i < 4; i++) {
    const x = 0.14 + i * 0.11;
    a.quad([x, 1.68, 0.555], [x + 0.075, 1.68, 0.555], [x + 0.12, 1.79, 0.537], [x + 0.045, 1.79, 0.537], ink);
  }
  a.face(0.26, 0.39, 0.46, 0.68, 0.623, a.flat(0x4d4a53));
  for (const x of [0.29, 0.38]) {
    a.face(x, 0.54, x + 0.05, 0.65, 0.626, a.flat(0xf5532b, 1));
    a.face(x, 0.422, x + 0.05, 0.493, 0.626, ink);
  }
}

export const PARADES: Partial<Record<BizKind, Decorator>> = {
  gas: k => {
    lights(k); for (let i = many(k, 3); i > 0; i--) { const s = k.middle(1.7, 0.8, 0.75); if (!s) break; gondola(k, s, i % 2 ? 'shelf' : 'covers', k.rng.pick([0xffffff, 0xfff0c0]), 1.3); }
    // A coffee corner, a slush machine, a spinner of maps and a stack of motor oil.
    const c = k.against(1.9, 0.6, 1, 0.6, SIDES); if (c) { const a = c.art; c.box(0, 0, 0, 1.9, 0.88, 0.6, k.paint('panel', 0x8a5a40, 1.4), k.flat(0xd8d4c8)); for (const [x, p] of [[0.15, 0xc83a30], [0.6, 0x3a70b8]]) { a.block(x, 0.88, 0.1, x + 0.36, 1.5, 0.45, k.flat(0xd8dce0), undefined, 0.02); a.lathe(x + 0.18, 0.28, [[0.13, 1.5], [0.15, 1.85], [0.04, 1.92], [0, 1.92]], k.flat(p, 1), 10); } for (let i = 0; i < 3; i++) M.pot(a, 1.2 + i * 0.24, 0.88, 0.3, 0x2a2422, 0.09); for (let i = 0; i < 4; i++) M.mug(a, 1.15 + i * 0.18, 0.88, 0.5, 0xf0ece0); }
    const m = k.middle(0.6, 0.6, 0.6); if (m) { const a = m.art; a.tube(0.3, 0, 0.3, 0.3, 1.7, 0.3, 0.025, k.flat(0x8a8e92), 0.025, 6); for (const t of [0, 1, 2, 3]) a.at(0.3, 0, 0.3, (t * Math.PI) / 2).face(-0.2, 0.5, 0.2, 1.65, 0.2, k.paint('covers', 0xf0f4d8, 0.8)); m.solid(0.08, 0, 0.08, 0.52, 1.7, 0.52); }
    const o = k.against(1, 0.55, 1, 0.3, SIDES); if (o) { for (let r = 0; r < 3; r++) for (let i = 0; i < 4 - r; i++) o.art.block(0.06 + i * 0.24 + r * 0.12, r * 0.28, 0.14, 0.27 + i * 0.24 + r * 0.12, r * 0.28 + 0.26, 0.42, k.flat([0xe0b020, 0xc83828, 0x2a5a9a][r]), undefined, 0.03); o.solid(0, 0, 0.1, 1, 0.8, 0.45); }
    if (c) k.trim.push(() => {
      const a = c.art, dark = k.flat(0x282832), silver = k.flat(0xaab4bc);
      for (const x of [0.02, 0.64, 1.26]) {
        a.face(x, 0.07, x + 0.014, 0.84, 0.602, dark);
        a.box(x + 0.07, 0.69, 0.6, x + 0.24, 0.72, 0.641, silver);
      }
      for (const x of [0.33, 0.78]) {
        a.lathe(x, 0.28, [[0.15, 1.85], [0.15, 1.88], [0.045, 1.92], [0, 1.92]], dark, 10);
        a.box(x - 0.14, 0.88, 0.43, x + 0.14, 0.92, 0.59, dark);
        a.face(x - 0.13, 0.94, x + 0.13, 1.36, 0.451, dark);
        a.box(x - 0.04, 1.24, 0.45, x + 0.04, 1.32, 0.55, silver);
        a.box(x - 0.02, 1.18, 0.51, x + 0.02, 1.44, 0.55, dark);
      }
      a.box(1.08, 0.88, 0.06, 1.85, 0.905, 0.4, silver);
      a.box(1.08, 0.905, 0.06, 1.85, 1.32, 0.12, dark);
      a.box(1.08, 1.29, 0.06, 1.85, 1.37, 0.4, dark);
    });
    if (m) k.trim.push(() => {
      const a = m.art;
      a.lathe(0.3, 0.3, [[0.21, 0], [0.21, 0.04], [0.025, 0.095]], k.flat(0x494948), 8);
      for (let j = 0; j < 4; j++) {
        const rack = a.at(0.3, 0, 0.3, j * Math.PI / 2);
        for (const y of [0.5, 0.88, 1.26]) rack.box(-0.2, y, 0.18, 0.2, y + 0.06, 0.22, k.flat(0xadb6ba));
        rack.box(-0.2, 0.5, 0.18, -0.18, 1.65, 0.21, k.flat(0x585858));
      }
    });
    if (o) k.trim.push(() => {
      for (let r = 0; r < 3; r++) for (let i = 0; i < 4 - r; i++) {
        const jug = o.art.at(0.06 + i * 0.24 + r * 0.12, r * 0.28, 0.14);
        jug.box(0.035, 0.26, 0.05, 0.175, 0.28, 0.23, k.flat(0x333030));
        jug.face(0.036, 0.045, 0.174, 0.149, 0.282, k.flat(0xffeabd));
        jug.face(0.04, 0.09, 0.17, 0.125, 0.283, k.flat(0x282839));
      }
    });
    posters(k, 2, SIDES); guest(k, 3);
  },
  liquor: k => {
    lights(k, 0xffecc8); for (let i = many(k, 2); i > 0; i--) { const s = k.against(1.8, 0.45, 1.9, 0.7, SIDES) ?? k.against(1.1, 0.45, 1.9, 0.7, SIDES); if (!s) break; const oak = k.paint('wood', 0x8a5a3c); s.box(0, 0, 0, s.w, 0.5, 0.45, oak); for (const x of [0, s.w - 0.05]) s.box(x, 0.5, 0, x + 0.05, 1.95, 0.4, oak, oak, false); s.face(0.05, 0.5, s.w - 0.05, 1.9, 0.02, k.paint('bottles', 0xffffff, 1.2, 0.95)); for (const y of [0.98, 1.44]) s.box(0.05, y, 0.02, s.w - 0.05, y + 0.03, 0.34, oak, oak, false); s.solid(0, 0.5, 0, s.w, 1.95, 0.42); if (!k.lite) { stand(k, s, 0.5, 0.33, s.w, 0.15); stand(k, s, 1.01, 0.25, s.w, 0.19); k.trim.push(() => { for (const x of [0.18, 0.35, 0.52]) M.bottle(s.art, x, 1.47, 0.21, 0x3a6a3a); }); } }
    // Barrels with bottles on them, and beer stacked by the case.
    for (let i = many(k, 2); i > 0; i--) { const b = k.middle(0.75, 0.75, 0.7); if (!b) break; const a = b.art, w = k.paint('wood', 0xa8744a); a.lathe(0.37, 0.37, [[0.27, 0], [0.35, 0.3], [0.35, 0.6], [0.27, 0.9], [0, 0.9]], w, 12); for (const y of [0.15, 0.7]) a.lathe(0.37, 0.37, [[0.33, y], [0.335, y + 0.06]], k.flat(0x3a3836), 12); for (let j = 0; j < 5; j++) M.bottle(a, 0.37 + Math.cos(j * 1.26) * 0.15, 0.9, 0.37 + Math.sin(j * 1.26) * 0.15, [0x6a2430, 0x2f5a38, 0xd8c890][j % 3], 0xf0e8d0, 0.3); b.solid(0.05, 0, 0.05, 0.7, 1.1, 0.7); }
    const c = k.middle(1.5, 0.9, 0.6); if (c) { for (let y = 0; y < 3; y++) for (let x = 0; x < 3 - (y > 1 ? 1 : 0); x++) for (const z of [0, 0.45]) M.carton(c.art, x * 0.5 + (y > 1 ? 0.25 : 0), y * 0.3, z, x * 0.5 + 0.47 + (y > 1 ? 0.25 : 0), y * 0.3 + 0.29, z + 0.42, [0xf0d0a0, 0xd0e0f0, 0xe8b0a0][(x + y) % 3]); c.solid(0, 0, 0, 1.5, 0.9, 0.9); }
    k.hang(1, 1.5, 2, k.flat(0xff5a40, 1), SIDES); posters(k, 2, SIDES); guest(k, 2, 0.6);
  },
  gym: k => {
    lights(k); const iron = k.flat(0x2a2c30), red = k.flat(0xb8302a), pad = k.paint('cloth', 0x24262c), chrome = k.flat(0xb8bcc0), mirror = k.flat(0xb8d0d8, 1); let n = 0;
    const plates = (s: Spot, y: number, z: number, x0: number, x1: number) => { s.art.tube(x0, y, z, x1, y, z, 0.022, chrome, 0.022, 6); for (const [x, d] of [[x0 + 0.1, 1], [x1 - 0.1, -1]]) for (let i = 0; i < 2; i++) s.art.tube(x + d * i * 0.07, y, z, x + d * (i * 0.07 + 0.05), y, z, 0.22 - i * 0.04, i ? red : iron, 0.22 - i * 0.04, 12, true); };
    // Benches with a bar over them, a squat rack, heavy bags, treadmills facing the glass and a rack of dumbbells.
    for (let i = many(k, 2); i > 0; i--) { const s = k.middle(1.7, 1.5, 0.5); if (!s) break; const a = s.art; a.cushion(0.68, 0.38, 0.1, 1.02, 0.48, 1.3, pad); a.box(0.8, 0, 0.2, 0.9, 0.38, 1.2, iron); for (const x of [0.4, 1.26]) { a.box(x, 0, 0.98, x + 0.06, 1.15, 1.04, red); a.box(x - 0.05, 0, 0.7, x + 0.1, 0.05, 1.3, iron); } plates(s, 1.12, 1.0, 0, 1.7); s.solid(0.4, 0, 0.1, 1.32, 1.1, 1.3); if (n++ < 2) s.sitter(0.85, 0.5, 'guest', 0, -1, 0.48); }
    const r = k.against(1.7, 1.2, 2.1, 0.7, SIDES); if (r) { for (const x of [0.25, 1.4]) for (const z of [0.1, 0.95]) r.art.box(x, 0, z, x + 0.07, 2.2, z + 0.07, red); for (const z of [0.1, 0.95]) r.art.box(0.25, 2.13, z, 1.47, 2.2, z + 0.07, red); plates(r, 1.42, 1.05, 0, 1.72); k.trim.push(() => {
      for (const x of [0.25, 1.4]) {
        r.art.box(x, 0, 0.1, x + 0.07, 0.055, 1.02, iron);
        for (const y of [0.62, 1.39]) r.art.box(x, y, 0.94, x + 0.07, y + 0.05, 1.11, chrome);
      }
    });
    r.solid(0.25, 0, 0.1, 1.47, 2.2, 1.02); r.person(0.85, 1.45, 'guest', true); }
    for (let i = many(k, 2); i > 0; i--) { const s = k.middle(0.6, 0.6, 0.7); if (!s) break; const a = s.art; a.tube(0.3, 0.7, 0.3, 0.3, 1.75, 0.3, 0.19, k.flat(i % 2 ? 0x8a2a24 : 0x2c2c30), 0.19, 12, true); a.tube(0.3, 1.75, 0.3, 0.3, k.ceil, 0.3, 0.015, chrome, 0.015, 4); for (const y of [0.95, 1.5]) a.lathe(0.3, 0.3, [[0.195, y], [0.195, y + 0.05]], k.flat(0xe8e4dc), 12); s.solid(0.1, 0.5, 0.1, 0.5, 1.8, 0.5); if (n++ < 4) s.person(0.3, 0.95, 'guest', true); }
    for (let i = many(k, 2); i > 0; i--) { const s = k.against(0.85, 1.7, 1, 0.3, SIDES); if (!s) break; const a = s.art; a.block(0, 0.05, 0, 0.85, 0.2, 1.7, iron, k.flat(0x44484c)); for (const x of [0.04, 0.75]) a.tube(x + 0.03, 0.2, 0.3, x + 0.03, 1.2, 0.12, 0.03, chrome, 0.03, 5); a.block(0.05, 1.1, 0.06, 0.8, 1.35, 0.16, iron); a.face(0.2, 1.15, 0.65, 1.3, 0.165, k.flat(0x50e090, 1)); s.solid(0, 0, 0, 0.85, 0.2, 1.7); s.solid(0, 0.2, 0, 0.85, 1.3, 0.2); if (k.rng.chance(0.6)) s.person(0.42, 0.75, 'guest', true); }
    const d = k.against(1.8, 0.5, 1, 0.8, SIDES); if (d) { d.solid(0, 0, 0, 1.8, 0.95, 0.5);
      const shelf = d.art;
      d.box(0, 0, 0, 1.8, 0.95, 0.065, iron, undefined, false);
      k.fittings = () => {
        for (const x of [0, 1.73]) {
          shelf.box(x, 0, 0, x + 0.07, 0.06, 0.5, iron);
          shelf.tube(x + 0.035, 0.03, 0.46, x + 0.035, 0.95, 0.23, 0.044, red, 0.044, 5);
        }
        for (const h of [0.45, 1]) for (const z of [0.3, 0.52]) {
          shelf.box(0, h - 0.115, z - 0.06, 1.8, h - 0.06, z + 0.045, iron);
        }
      }; for (const y of [0.45, 1.0]) for (let i = 0; i < 6; i++) { const x = 0.18 + i * 0.29; for (const z of [0.18, 0.4]) d.art.tube(x - 0.07, y, z + 0.12, x + 0.07, y, z + 0.12, 0.06 + i * 0.006, i % 2 ? red : k.flat(0x54585c), 0.06 + i * 0.006, 6, true); } }
    for (const s of SIDES) k.hang(Math.min(2.2, k.d * 0.3), 0.5, 2.3, mirror, [s]); k.hang(1.2, 1.7, 2.2, k.flat(0xe8302a), SIDES); telly(k, k.frame('left', 0, 0, k.d, 0.5), 0.9, 2);
  },
  tattoo: k => {
    lights(k, 0xffe8e0); const pad = k.flat(0x24242a), chrome = k.flat(0xb8bcc0), steel = k.flat(0xd0d4d8);
    // A station each: a reclining chair, the artist's stool, a tray of inks and a lamp on an arm.
    for (let i = many(k, 2); i > 0; i--) { const s = k.against(2.1, 1.5, 1, 0.5, SIDES) ?? k.middle(2.1, 1.5, 0.4); if (!s) break; const a = s.art; a.cushion(0.2, 0.5, 0.5, 1.15, 0.64, 1.05, pad); a.cushion(0.98, 0.56, 0.5, 1.7, 1.02, 1.05, pad, 0.06, 0.02, 0.0); a.box(0.5, 0.08, 0.7, 1.1, 0.5, 0.85, chrome); a.lathe(0.8, 0.77, [[0.34, 0], [0.32, 0.06], [0.1, 0.08]], chrome, 12); s.solid(0.2, 0, 0.5, 1.7, 0.9, 1.05); M.stool(a, 1.0, 1.32, 0.55, 0x8a2a30); a.box(0.1, 0, 0.05, 0.75, 0.8, 0.42, k.flat(0xb83830), steel); for (let j = 0; j < 8; j++) a.can(0.17 + (j % 4) * 0.15, 0.15 + Math.floor(j / 4) * 0.15, 0.035, 0.8, 0.9, k.flat([0xd83030, 0x3060c0, 0x30a060, 0xe0c030, 0x202020, 0xe070a0, 0x8040b0, 0xf0f0f0][j]), undefined, 7); s.solid(0.1, 0, 0.05, 0.75, 0.8, 0.42);
      k.trim.push(() => {
        for (const z of [0.05, 0.405]) a.box(0.1, 0.8, z, 0.75, 0.828, z + 0.015, chrome);
        for (const x of [0.1, 0.735]) a.box(x, 0.8, 0.065, x + 0.015, 0.828, 0.405, chrome);
        for (let j = 0; j < 8; j++) a.lathe(0.17 + j % 4 * 0.15, 0.15 + Math.floor(j / 4) * 0.15,
          [[0.032, 0.895], [0.041, 0.905], [0.028, 0.91]], chrome, 6);
        a.block(0.2, 0.43, 0.53, 0.43, 0.5, 1.02, steel);
        a.box(0.3, 0.38, 0.73, 0.5, 0.44, 0.82, chrome);
        for (let x = 0.24; x < 0.41; x += 0.05) a.box(x, 0.424, 0.56, x + 0.022, 0.43, 0.99, pad);
      });
      a.tube(0.75, 0.8, 0.2, 0.9, 1.7, 0.4, 0.02, chrome, 0.02, 4); a.tube(0.9, 1.7, 0.4, 1.1, 1.6, 0.75, 0.02, chrome, 0.02, 4); a.lathe(1.1, 0.78, [[0.12, 1.45], [0.04, 1.6]], k.flat(0xfff0d0, 1), 8); if (i < 3) { s.sitter(0.75, 0.78, 'guest', -1, 0, 0.64); s.person(1.0, 1.42, 'staff', true); } }
    // Designs on every wall, a skull on a shelf, a sofa to wait on.
    for (let i = 0; i < 9; i++) k.hang(0.62, i % 2 ? 1.3 : 1.55, i % 2 ? 2.05 : 2.35, k.paint('covers', [0xffe0d0, 0xf0f0f0, 0xd0e8ff][i % 3], 0.62), SIDES, k.flat(0x1c1c20)); const f = k.against(1.7, 0.8, 0.8, 0.4, ['front', ...SIDES]); if (f) { M.sofa(f.art, 1.7, 0.8, 0x5a2028, { seats: 2 }); f.solid(0, 0, 0, 1.7, 0.8, 0.8); maybe(k, f, 0.85, 1.1, 0.4); } plant(k, k.against(0.5, 0.5, 1.2, 0, SIDES)); k.hang(1.2, 2.3, 2.38, k.flat(0xff3a60, 1), SIDES);
  },
  records: k => {
    lights(k, 0xffe8c0); const oak = k.paint('wood', 0xb08050), cover = (h: number) => k.paint('covers', h, 0.55);
    // Bins of records to flick through, a listening post, posters and a drum kit in the corner.
    k.rows(1.5, 0.95, 0.9, 0.95, (s, i) => { const a = s.art; a.loft([0, 0, 1.5, 0.95], 0.45, [-0.02, -0.02, 1.52, 0.97], 0.85, oak, k.flat(0x2a1c14)); for (const x of [0.05, 1.37]) for (const z of [0.05, 0.82]) a.box(x, 0, z, x + 0.08, 0.45, z + 0.08, oak); for (let q = 0; q < 3; q++) for (const z of [0.1, 0.55]) for (let j = 0; j < 3; j++) a.quad([0.08 + q * 0.48, 0.78, z + j * 0.1], [0.44 + q * 0.48, 0.78, z + j * 0.1], [0.44 + q * 0.48, 1.05, z + j * 0.1 - 0.06], [0.08 + q * 0.48, 1.05, z + j * 0.1 - 0.06], cover([0xffffff, 0xffd0c0, 0xc0e0ff][(q + j + i) % 3])); k.trim.push(() => {
      for (let q = 0; q < 3; q++) {
        const x = 0.04 + q * 0.48;
        a.box(x, 0.85, 0.03, x + 0.023, 0.96, 0.93, oak);
        for (const z of [0.1, 0.55]) {
          const h = z + 0.32;
          a.quad([x + 0.045, 0.85, h], [x + 0.4, 0.85, h], [x + 0.4, 1.02, h - 0.044], [x + 0.045, 1.02, h - 0.044], cover(0xe8ded0));
          a.box(x + 0.05, 1.016, h - 0.05, x + 0.17, 1.075, h - 0.035, k.flat(0xffe8ae));
        }
      }
    });
    s.solid(0, 0, 0, 1.5, 0.95, 0.95); if (i < 4) maybe(k, s, 0.75, 1.25, 0.55, 'guest', true); }, many(k, 3) + 1);
    const b = k.against(1.5, 0.5, 1, 0.7, SIDES); if (b) { const a = b.art; b.solid(0, 0, 0, 1.5, 0.92, 0.5);
      b.box(0, 0.84, 0, 1.5, 0.92, 0.5, oak, undefined, false);
      k.fittings = () => {
        a.box(0, 0, 0, 1.5, 0.84, 0.09, k.flat(0x2e221d));
        for (const x of [0, 0.72, 1.44]) a.box(x, 0, 0.09, x + 0.06, 0.84, 0.5, oak);
        for (const y of [0.06, 0.42]) a.box(0, y, 0.09, 1.5, y + 0.04, 0.5, oak);
        for (const x of [0.08, 0.8]) a.box(x, 0.1, 0.13, x + 0.47, 0.4, 0.46, cover(0xdce2ec));
      }; for (const x of [0.1, 0.8]) { a.block(x, 0.92, 0.06, x + 0.46, 1.04, 0.44, k.flat(0x2a2a2e)); a.can(x + 0.2, 0.25, 0.15, 1.04, 1.055, k.flat(0x101012), undefined, 14); a.can(x + 0.2, 0.25, 0.05, 1.055, 1.06, k.flat(0xd84030), undefined, 8); a.tube(x + 0.4, 1.09, 0.12, x + 0.29, 1.07, 0.3, 0.008, k.flat(0xc0c4c8), 0.008, 4); } b.person(0.6, 0.85, 'guest', true); }
    const d = k.against(1.7, 1.3, 1.2, 0.2, ['front', ...SIDES]); if (d) { M.drumKit(d.art.at(0.85, 0, 0.55), 0xd8a030); d.solid(0.2, 0, 0.1, 1.5, 1, 1.1); } for (let i = 0; i < 2; i++) { const s = k.against(0.5, 0.4, 1.2, 0, SIDES); if (s) { M.speaker(s.art, 0.03, 0.02, 0.44, 1.15, 0.36); s.solid(0, 0, 0, 0.5, 1.15, 0.4); } }
    for (let i = 0; i < 8; i++) k.hang(0.5, i % 2 ? 1.2 : 1.8, i % 2 ? 1.7 : 2.3, k.paint(i % 3 ? 'covers' : 'poster', 0xffffff, 0.5), SIDES, k.flat(0x1c1c20)); guest(k, 1);
  },
  arcade: k => {
    // Dim, carpeted, and every screen lit.
    for (const [u, c] of [[k.w * 0.25, 0xb070ff], [k.w * 0.75, 0x60c0ff]] as const) k.lamp(u, k.d * 0.4, 1.2, 0.2, c); let n = 0;
    for (let i = many(k, 6); i > 0; i--) { const s = k.against(0.78, 0.8, 1.9, 0.75, SIDES); if (!s) break; arcade(k, s); k.trim.push(() => marquee(s.art)); if (n < 7) { const was = k.people.length; maybe(k, s, 0.38, 1.15, 0.5, 'guest', true); n += k.people.length - was; } }
    k.rows(1.6, 1.6, 0.95, 0.95, s => { const a = s.art; M.arcade(a.at(0.02, 0, 0.82), 0x7a2838, 0x182030, 0xffd040, k.rnd); M.arcade(a.at(0.86, 0, 0.82), 0x28407a, 0x182030, 0x60e0ff, k.rnd); M.arcade(a.at(0.74, 0, 0.78, Math.PI), 0x3a6a4a, 0x182030, 0xff6090, k.rnd); M.arcade(a.at(1.58, 0, 0.78, Math.PI), 0x2c2c34, 0x182030, 0xffd040, k.rnd); k.trim.push(() => {
      for (const x of [0.02, 0.86]) {
        marquee(a.at(x, 0, 0.82));
        marquee(a.at(x + 0.72, 0, 0.78, Math.PI));
      }
    });
    s.solid(0, 0, 0, 1.6, 1.86, 1.6); if (n++ < 6) maybe(k, s, 0.4, 1.95, 0.6, 'guest', true); }, k.w * k.d > 90 ? 2 : 1);
    // A claw machine full of soft toys by the way in, and an air hockey table.
    const c = k.against(0.9, 0.85, 1.9, 0.6, ['front', ...SIDES]); if (c) { const a = c.art, p = k.flat(0xe84a90); c.box(0, 0, 0, 0.9, 0.8, 0.85, p); c.box(0, 1.75, 0, 0.9, 2, 0.85, p, p, false); for (const x of [0, 0.86]) for (const z of [0, 0.81]) a.box(x, 0.8, z, x + 0.04, 1.75, z + 0.04, k.flat(0xd0d4d8)); a.box(0.04, 0.8, 0.02, 0.86, 1.75, 0.04, k.flat(0x80d0ff, 1)); for (let i = 0; i < 12; i++) a.blob(0.15 + (i % 4) * 0.2, 0.9 + (i > 7 ? 0.12 : 0), 0.2 + (Math.floor(i / 4) % 3) * 0.2, 0.1, 0.09, 0.1, k.flat([0xf0c040, 0x60b0f0, 0xf07090, 0x80d070][i % 4], 1), i, 0.2, 6, 4); a.tube(0.45, 1.75, 0.4, 0.45, 1.4, 0.4, 0.015, k.flat(0xc0c4c8), 0.015, 4); c.solid(0, 0.8, 0, 0.9, 2, 0.85); }
    const h = k.middle(2.1, 1.1, 0.7); if (h) { const a = h.art; a.block(0, 0.62, 0, 2.1, 0.82, 1.1, k.flat(0x2a4a9a), k.flat(0xd8f0ff, 1), 0.04); for (const x of [0.2, 1.7]) a.box(x, 0, 0.2, x + 0.2, 0.62, 0.9, k.flat(0x1c1c22)); a.can(0.9, 0.5, 0.05, 0.82, 0.84, k.flat(0xff5030, 1)); h.solid(0, 0, 0, 2.1, 0.82, 1.1); }
    if (c) k.trim.push(() => {
      const front = c.art.at(0.16, 0.12, 0.85);
      frame(front, 0.58, 0.32, 0xbab8c2, 0.04);
      front.face(0.04, 0.04, 0.54, 0.28, 0.003, k.flat(0x23192b));
      front.box(0.04, 0.2, 0, 0.54, 0.28, 0.024, k.flat(0x494058));
    });
    if (h) k.trim.push(() => {
      const a = h.art, edge = k.flat(0xc3cbd4);
      for (const z of [0, 1.04]) a.box(0, 0.795, z, 2.1, 0.84, z + 0.06, edge);
      for (const x of [0, 2.04]) {
        for (const z of [0, 0.76]) {
          a.box(x, 0.795, z, x + 0.06, 0.84, z + 0.34, edge);
          a.box(x, 0.68, z ? 1.04 : 0, x + 0.06, 0.85, z ? 1.1 : 0.06, k.flat(0xb23138));
        }
        a.box(x - 0.001, 0.693, 0.34, x + 0.061, 0.79, 0.76, k.flat(0x171928));
      }
    });
    for (const q of [0xff4a9a, 0x40e0ff, 0xffe040]) k.hang(1.1, 2.1, 2.2, k.flat(q, 1), SIDES); posters(k, 2, SIDES);
  },
};

/** What a chain puts on its counter and walls, so that two places selling the same things don't look the same. */
export function flair(k: Kit) {
  const l = k.plan.lot, b = brandOf(l); if (!b || b.biz === 'gas') return;
  const s = k.shape(), v = k.d - COUNTER + 0.3, u = Math.max(2.6, k.w * 0.4), y = 1.05, F = (c: number, g = 0.95) => k.flat(c, g), ring = (x: number, z: number, h: number, c: number) => { for (let i = 0; i < 7; i++) { const t = (i / 7) * 6.283, q = ((i + 1) / 7) * 6.283; s.tube(x + Math.cos(t) * 0.055, h, z + Math.sin(t) * 0.055, x + Math.cos(q) * 0.055, h, z + Math.sin(q) * 0.055, 0.03, F(c), 0.03, 5); } };
  const glass = (w: number) => { for (const x of [u, u + w - 0.02]) s.box(x, y, v - 0.22, x + 0.02, y + 0.42, v + 0.22, k.flat(0xc0c4c8)); s.box(u, y + 0.4, v - 0.22, u + w, y + 0.42, v + 0.22, F(0xc8dce4)); s.box(u, y + 0.2, v - 0.2, u + w, y + 0.215, v + 0.2, F(0xd8dce0)); };
  switch (b.emblem) {
    case 'donut': glass(1.2); for (let i = 0; i < 12; i++) ring(u + 0.12 + (i % 6) * 0.19, v - 0.05, i < 6 ? y + 0.04 : y + 0.25, [0xf080b0, 0x6a3a24, 0xf4ecd8, 0xd89850][i % 4]); break;
    case 'coffee': s.block(u, y, v - 0.2, u + 0.85, y + 0.5, v + 0.2, k.paint('steel', 0xc8ccd0, 1), undefined, 0.03); for (const x of [0.2, 0.5]) { s.tube(u + x, y + 0.28, v - 0.2, u + x, y + 0.28, v - 0.4, 0.02, F(0x24201c), 0.02, 5); M.mug(s, u + x, y, v - 0.32, 0xf0ece0); } for (let i = 0; i < 4; i++) M.sack(s, u + 1 + (i % 2) * 0.3, y + (i > 1 ? 0.16 : 0), v - 0.15, u + 1.28 + (i % 2) * 0.3, y + 0.15 + (i > 1 ? 0.16 : 0), v + 0.12, 0x8a6a48); break;
    case 'pizza':
      k.trim.push(() => {
        for (let i = 0; i < 8; i++) {
          const h = y + i * 0.05;
          s.box(u, h + 0.036, v - 0.221, u + 0.44, h + 0.05, v + 0.221, F(0xb4442e));
          s.box(u + 0.18, h + 0.013, v - 0.222, u + 0.26, h + 0.025, v - 0.22, F(0x633624));
        }
      });
      for (let i = 0; i < 8; i++) s.box(u, y + i * 0.05, v - 0.22, u + 0.44, y + i * 0.05 + 0.045, v + 0.22, F(i % 2 ? 0xe8d0a8 : 0xf0e0c0)); s.lathe(u + 0.85, v, [[0.02, y], [0.02, y + 0.2], [0.24, y + 0.2], [0.24, y + 0.23], [0.2, y + 0.24], [0, y + 0.235]], [F(0xb0b4b8), F(0xb0b4b8), F(0xc88848), F(0xc88848), F(0xf0c040)], 14); for (let i = 0; i < 7; i++) s.can(u + 0.85 + Math.cos(i * 0.9) * 0.13, v + Math.sin(i * 0.9) * 0.13, 0.03, y + 0.235, y + 0.245, F(0xb82c20), undefined, 6); break;
    case 'noodles': for (const x of [k.w * 0.2, k.w * 0.5, k.w * 0.8]) { s.tube(x, k.ceil - 0.25, k.d - 3.4, x, k.ceil, k.d - 3.4, 0.008, F(0x2a2422), 0.008, 3); s.lathe(x, k.d - 3.4, [[0.05, k.ceil - 0.62], [0.17, k.ceil - 0.52], [0.19, k.ceil - 0.42], [0.17, k.ceil - 0.32], [0.05, k.ceil - 0.24]], F(0xe83828, 1), 10); } for (let i = 0; i < 4; i++) s.lathe(u + i * 0.26, v, [[0.04, y], [0.1, y + 0.08], [0.09, y + 0.075], [0, y + 0.06]], [F(0xf4ece0), F(0x8a1420), F(0xe8c870)], 9); break;
    case 'taco': for (let i = 0; i < 5; i++) M.bottle(s, u + i * 0.1, y, v, [0xc83020, 0x5a9a38, 0xe08020][i % 3], 0xf4e8c0, 0.22); for (let i = 0; i < 9; i++) { const x = (k.w * (i + 0.5)) / 9; s.quad([x - 0.16, k.ceil - 0.1, k.d - 3.5], [x + 0.16, k.ceil - 0.1, k.d - 3.5], [x + 0.12, k.ceil - 0.42, k.d - 3.5], [x - 0.12, k.ceil - 0.42, k.d - 3.5], F([0xe83828, 0x30a090, 0xf0b020, 0xe050a0][i % 4])); s.quad([x - 0.12, k.ceil - 0.42, k.d - 3.5], [x + 0.12, k.ceil - 0.42, k.d - 3.5], [x + 0.16, k.ceil - 0.1, k.d - 3.5], [x - 0.16, k.ceil - 0.1, k.d - 3.5], F([0xe83828, 0x30a090, 0xf0b020, 0xe050a0][i % 4])); } break;
    case 'chicken': glass(1); for (let i = 0; i < 9; i++) s.blob(u + 0.14 + (i % 5) * 0.18, y + (i > 4 ? 0.28 : 0.06), v, 0.08, 0.06, 0.07, F(0xc87a30), i, 0.25, 6, 4); for (let i = 0; i < 3; i++) s.lathe(u + 1.2 + i * 0.26, v, [[0.08, y], [0.11, y + 0.24]], F(i % 2 ? 0xf0ece0 : 0xd83020), 10); break;
    case 'hotdog': glass(0.9); for (let i = 0; i < 6; i++) s.tube(u + 0.08, y + 0.06, v - 0.16 + i * 0.065, u + 0.82, y + 0.06, v - 0.16 + i * 0.065, 0.022, F(i % 2 ? 0xb0442c : 0xc8ccd0), 0.022, 6); for (const [i, c] of [0xc83828, 0xf0c820, 0x5a9a38].entries()) M.bottle(s, u + 1.05 + i * 0.1, y, v, c, c, 0.2); break;
    case 'sub':
      k.trim.push(() => {
        s.box(u + 0.04, y, v - 0.17, u + 1.28, y + 0.02, v + 0.17, F(0x70767a));
        for (let i = 0; i <= 9; i++) {
          const x = u + 0.04 + i * 0.137;
          s.box(x, y + 0.02, v - 0.17, x + 0.009, y + 0.07, v + 0.17, F(0xc8ccce));
        }
      });
      glass(1.3); for (let i = 0; i < 9; i++) s.box(u + 0.05 + (i % 9) * 0.137, y + 0.02, v - 0.16, u + 0.17 + (i % 9) * 0.137, y + 0.07, v + 0.16, F([0x6ab040, 0xd84030, 0xf0e090, 0xe09080, 0x3a7a30, 0xf4f0e0, 0xc8a040, 0xb85a4a, 0x8ac050][i])); for (let i = 0; i < 4; i++) s.blob(u + 0.2 + i * 0.3, y + 0.27, v, 0.14, 0.05, 0.06, F(0xc88a48), i, 0.05, 7, 4); break;
    case 'burger': for (let i = 0; i < 3; i++) { const x = u + i * 0.4; s.box(x - 0.17, y, v - 0.13, x + 0.17, y + 0.015, v + 0.13, F(b.board)); s.lathe(x - 0.05, v, [[0.06, y + 0.015], [0.065, y + 0.05], [0.07, y + 0.06], [0.06, y + 0.08], [0.03, y + 0.12], [0, y + 0.125]], [F(0xd89850), F(0x6ab040), F(0x6a3420), F(0xe0a050), F(0xe0a050)], 8); for (let j = 0; j < 4; j++) s.box(x + 0.06 + j * 0.02, y + 0.015, v - 0.03, x + 0.073 + j * 0.02, y + 0.12 + (j % 2) * 0.02, v - 0.015, F(0xf0d060)); } break;
    case 'sneaker': { const w = k.frame('left', 1, 0, k.d - COUNTER - 1.8, 0.3); k.trim.push(() => {
      for (let r = 0; r < 4; r++) w.art.box(0.12, 0.89 + r * 0.38, 0, w.w - 0.06, 0.93 + r * 0.38, 0.04, F(0x303038));
    });
    for (let r = 0; r < 4; r++) for (let x = 0.15, i = 0; x < w.w - 0.35; x += 0.42, i++) { const h = 0.95 + r * 0.38, c = [0xe8302a, 0xf4f4f0, 0x2a5ac0, 0x202024, 0x30a070][(i + r * 2) % 5], a = w.art; a.box(x - 0.02, h - 0.02, 0, x + 0.3, h, 0.17, F(0xf4f4f4)); a.block(x, h, 0.05, x + 0.27, h + 0.035, 0.14, F(0xffffff)); a.loft([x + 0.01, 0.055, x + 0.26, 0.135], h + 0.035, [x + 0.01, 0.065, x + 0.13, 0.125], h + 0.13, F(c)); } break; }
    case 'board': { const w = k.frame('left', 1, 0, k.d - COUNTER - 1.8, 0.2), c = [0xe84a5a, 0x40c0a0, 0xf0c030, 0x5060d0, 0xe880c0]; k.trim.push(() => {
      for (const h of [1.3, 1.78]) w.art.box(0.15, h, 0, w.w - 0.06, h + 0.045, 0.061, F(0x45454c));
    });
    for (let x = 0.2, i = 0; x < w.w - 0.25; x += 0.34, i++) { const a = w.art; a.box(x, 1.15, 0.06, x + 0.21, 1.95, 0.075, F(c[i % 5])); a.box(x + 0.03, 1.08, 0.06, x + 0.18, 2.02, 0.07, F(c[i % 5])); a.face(x + 0.04, 1.4, x + 0.17, 1.7, 0.08, k.paint('covers', 0xffffff, 0.3)); for (const h of [1.25, 1.82]) a.tube(x + 0.02, h, 0.11, x + 0.19, h, 0.11, 0.028, F(0xf4f4ec), 0.028, 6, true); } break; }
    case 'ball': { const w = k.frame('left', 1, 0, k.d - COUNTER - 1.8, 0.6), a = w.art, x = w.w / 2; a.box(x - 0.5, 1.9, 0, x + 0.5, 2.55, 0.04, F(0xf4f0e8)); a.face(x - 0.18, 2, x + 0.18, 2.28, 0.045, F(0xe05020)); a.lathe(x, 0.27, [[0.2, 1.98], [0.22, 1.98], [0.22, 2.01], [0.2, 2.01]], F(0xe05020), 10); for (let i = 0; i < 5; i++) a.blob(0.25 + i * 0.27, 1.25, 0.14, 0.12, 0.12, 0.12, F(0xd87028), 1, 0, 9, 6); a.box(0.1, 1.1, 0, 1.5, 1.13, 0.28, k.paint('wood', 0xc89860)); break; }
    case 'bowtie': case 'crown': { const m = k.middle(0.7, 0.6, 0.6); if (m) { const a = m.art, c = b.emblem === 'crown' ? 0xf0e8d0 : 0x2a3040; a.block(0, 0, 0, 0.7, 0.15, 0.6, F(0x1c1a1e), F(b.ink), 0.02); for (const x of [0.25, 0.45]) a.tube(x, 0.15, 0.3, x, 0.95, 0.3, 0.075, F(c), 0.09, 8); a.loft([0.16, 0.2, 0.54, 0.4], 0.9, [0.1, 0.18, 0.6, 0.42], 1.5, F(c)); a.quad([0.28, 1.1, 0.425], [0.42, 1.1, 0.425], [0.44, 1.48, 0.43], [0.26, 1.48, 0.43], F(0xf4f0ec)); a.box(0.335, 1.15, 0.43, 0.365, 1.46, 0.44, F(b.board)); a.lathe(0.35, 0.3, [[0.06, 1.5], [0.05, 1.58], [0.1, 1.68], [0.1, 1.78], [0, 1.88]], F(0xd8d0c4), 9); m.solid(0.05, 0, 0.05, 0.65, 1.85, 0.55); } break; }
    case 'jeans': { const t = k.middle(1.5, 0.7, 0.6); if (t) { M.table(t.art, 1.5, 0.7, 0.8, k.paint('wood', 0x9a6a40)); t.solid(0, 0, 0, 1.5, 0.8, 0.7); k.trim.push(() => {
      for (let i = 0; i < 5; i++) for (let j = 0; j < 3 + i % 3; j++) {
        const x = 0.09 + i * 0.28;
        t.art.face(x, 0.812 + j * 0.045, x + 0.19, 0.817 + j * 0.045, 0.531, F(0x182339));
      }
    });
    for (let i = 0; i < 5; i++) M.folded(t.art, 0.06 + i * 0.28, 0.8, 0.15, 0.25, 0.38, 3 + (i % 3), [0x2a4470, 0x5a80b0, 0x22283c], k.rnd); } break; }
    case 'hanger': { for (let i = 0; i < 2; i++) { const r = k.middle(1, 1, 0.6); if (!r) break; const a = r.art; a.tube(0.5, 0, 0.5, 0.5, 1.4, 0.5, 0.025, F(0xb0b4b8), 0.025, 6); for (let j = 0; j < 12; j++) { const t = (j / 12) * 6.283, q = a.at(0.5, 0, 0.5, t); q.block(-0.03, 0.55 + (j % 3) * 0.08, 0.14, 0.03, 1.3, 0.48, k.paint('cloth', k.rng.pick([0xc87a50, 0x5a7a6a, 0xd8c080, 0x7a4a6a, 0x4a6a90, 0xe0d8c8]))); } r.solid(0.1, 0, 0.1, 0.9, 1.35, 0.9); } break; }
  }
}
