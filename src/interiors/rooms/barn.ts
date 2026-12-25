import { STAIR, LOFT, barnFixed, type Rect } from '../../world/interior';
import * as M from '../../render/models';
import type { Kit, Skin } from '../kit';
import type { Paint } from '../../render/mesh';

/** Plank walls, over a dirt floor or a boarded one. */
export const BARN_SKINS: Skin[] = [
  { wall: { tex: 'wood', color: 0x9a7458, scale: 2.4 }, floor: { tex: 'plaster', color: 0x7a5c3c, scale: 4 }, glow: 0.85 },
  { wall: { tex: 'wood', color: 0x8c6a50, scale: 2.4 }, floor: { tex: 'wood', color: 0xa08868, scale: 3 }, glow: 0.85 },
];

/**
 * What makes a barn a barn: posts and beams up into the roof, a hayloft across the back with stairs to it, and stalls.
 * The player's own barn has all of this too, and nothing else, so there is floor for their racks and planters.
 */
export function barnShell(k: Kit) {
  const l = k.plan.lot, r = k.room, fixed = barnFixed(l, r), a = k.shape(), W = k.w, D = k.d, H = k.ceil, c = W / 2;
  const beam = k.paint('wood', 0x6a4a32, 2), board = k.paint('wood', 0xa48660, 2), iron = k.flat(0x2a2c30), hay = k.paint('cloth', 0xd8b860, 1), lit = k.flat(0xffe0a8, 1);
  const local = (q: Rect): Rect => ({ u0: q.u0 - r.u0, u1: q.u1 - r.u0, v0: q.v0 - r.v0, v1: q.v1 - r.v0 });
  const solid = (u0: number, y0: number, v0: number, u1: number, y1: number, v1: number, p = beam, top = p) => k.box(u0, y0, v0, u1, y1, v1, p, top, true);
  const loft = local(fixed.loft), stairs = local(fixed.stairs), edge = loft.v0;
  for (const q of fixed.all.map(local)) k.claim(q.u0, q.v0, q.u1, q.v1);

  // The roof stands this far above the floor at the eaves and along the ridge. It is drawn with the building, see barnTop.
  const eave = H + 2.55, ridge = eave + (W + 0.7) * 0.26;
  // Boards inside the walls above the eaves and in both gables: what the building draws there is the outside paint.
  const inside: Paint = k.skin?.wall ? { ...k.skin.wall, glow: k.glow } : board, e = 0.004;
  const sheet = (p: [number, number, number], q: [number, number, number], s: [number, number, number], t: [number, number, number]) => a.quad(p, q, s, t, inside);
  sheet([e, H, 0], [e, H, D], [e, eave, D], [e, eave, 0]); sheet([W - e, H, D], [W - e, H, 0], [W - e, eave, 0], [W - e, eave, D]);
  for (const [v, l0, r0] of [[e, W, 0], [D - e, 0, W]]) { sheet([l0, H, v], [r0, H, v], [r0, eave, v], [l0, eave, v]); sheet([l0, eave, v], [r0, eave, v], [c, ridge, v], [c, ridge, v]); }
  const bents = Math.max(2, Math.round(D / 3.6));
  for (let i = 0; i <= bents; i++) {
    const v = 0.12 + ((D - 0.24) * i) / bents;
    for (const u of [0.01, W - 0.19]) k.box(u, 0, v - 0.09, u + 0.18, eave, v + 0.09, beam);
    // Rafters up to the ridge, with a collar across, and in front of the loft a tie beam at the height of the walls.
    for (const e of [0.1, W - 0.1]) a.tube(e, eave - 0.1, v, c, ridge - 0.1, v, 0.08, beam, 0.08, 4);
    k.box(c * 0.5, (eave + ridge) / 2 - 0.08, v - 0.07, W - c * 0.5, (eave + ridge) / 2 + 0.06, v + 0.07, beam);
    if (v < edge - 0.3) { k.box(0, H - 0.2, v - 0.1, W, H, v + 0.1, beam); k.box(c - 0.07, H, v - 0.07, c + 0.07, ridge - 0.15, v + 0.07, beam); }
  }
  k.box(c - 0.09, ridge - 0.2, 0, c + 0.09, ridge - 0.05, D, beam);

  // The hayloft: boards on joists, posts under its front edge, a rail along it and a flight of steps up.
  solid(0, LOFT - 0.16, edge, W, LOFT, D, beam, board);
  const posts = Math.max(2, Math.ceil((W - stairs.u1) / 4.2));
  for (let i = 0; i <= posts; i++) { const u = stairs.u1 + 0.02 + ((W - stairs.u1 - 0.2) * i) / posts, inWay = Math.abs(u - c) < 0.8; if (!inWay) solid(u, 0, edge + 0.02, u + 0.16, LOFT - 0.16, edge + 0.18); }
  // Two of these are within what somebody can step up, since a body is wider than one.
  const n = 12, run = (stairs.v1 - stairs.v0) / n;
  for (let i = 0; i < n; i++) solid(0, 0, stairs.v0 + i * run, STAIR.w, ((i + 1) * LOFT) / n, stairs.v0 + (i + 1) * run, beam, board);
  a.tube(STAIR.w - 0.04, 0.95, stairs.v0, STAIR.w - 0.04, LOFT + 0.95, stairs.v1, 0.035, beam, 0.035, 5);
  solid(STAIR.w, LOFT + 0.85, edge, W, LOFT + 0.95, edge + 0.08);
  for (let u = STAIR.w; u < W; u += 0.9) k.box(u, LOFT, edge + 0.01, u + 0.07, LOFT + 0.85, edge + 0.07, beam);
  // Bales stacked at the back of it.
  for (let u = 0.3, i = 0; u < W - 1.2; u += 1.15, i++) for (let j = 0; j < 1 + (k.rng.int(0, 2)); j++) solid(u, LOFT + j * 0.45, D - 0.7 - (i % 2) * 0.12, u + 1.05, LOFT + j * 0.45 + 0.43, D - 0.08, hay);

  // Stalls: board partitions and a half gate, open to the middle of the floor.
  for (const q of fixed.stalls.map(local)) {
    for (const v of [q.v0, q.v1 - 0.08]) { solid(q.u0, 0, v, q.u1, 1.35, v + 0.08, board); k.box(q.u0 - 0.02, 0, v - 0.01, q.u0 + 0.12, 1.55, v + 0.09, beam); }
    solid(q.u0, 0.35, q.v0 + 0.08, q.u0 + 0.06, 1.15, q.v0 + 0.95, board);
    k.box(q.u0 + 0.15, 0, q.v0 + 0.15, q.u1 - 0.05, 0.03, q.v1 - 0.15, hay);
  }

  // Lamps hang from the tie beams and under the loft.
  const lamp = (u: number, v: number, y: number, top: number) => { k.box(u - 0.01, y, v - 0.01, u + 0.01, top, v + 0.01, iron); k.box(u - 0.16, y - 0.05, v - 0.16, u + 0.16, y + 0.06, v + 0.16, iron); k.box(u - 0.11, y - 0.07, v - 0.11, u + 0.11, y - 0.05, v + 0.11, lit); k.light(u, v, y - 0.1, 1.15); };
  for (let i = 1; i < bents; i++) { const v = 0.12 + ((D - 0.24) * i) / bents; if (v < edge - 0.3) for (const u of W > 14 ? [W * 0.28, W * 0.72] : [c]) lamp(u, v, H - 0.75, H - 0.2); }
  for (const u of W > 14 ? [W * 0.28, W * 0.72] : [c]) lamp(u, (edge + D) / 2, LOFT - 0.35, LOFT - 0.16);
}

/** What lies about in a barn nobody has taken over. */
export function barnClutter(k: Kit) {
  const hay = k.paint('cloth', 0xd8b860, 1), timber = k.paint('wood', 0x8a6a48, 1.4);
  for (let i = 0; i < 4; i++) { const s = k.against(1.1, 0.6, 0.9, 0.3); if (s) for (let j = k.rng.int(1, 2), y = 0; j > 0; j--, y += 0.45) s.box(0, y, 0, 1.1, y + 0.43, 0.55, hay); }
  for (let i = 0; i < 2; i++) { const s = k.against(0.8, 0.8, 0.8, 0.3); if (s) { M.holds(s.art, 'rack', 0.4, 0.6, 0.8); s.box(0, 0, 0, 0.8, 0.75, 0.8, k.paint('crate', 0xc8a070), timber); } }
  for (let i = 0; i < 2; i++) { const s = k.against(0.6, 0.6, 0.9, 0.3); if (s) { s.art.tube(0.3, 0, 0.3, 0.3, 0.9, 0.3, 0.27, k.paint('wood', 0x7a5638), 0.27, 9, true); s.solid(0.03, 0, 0.03, 0.57, 0.9, 0.57); } }
  const t = k.against(2, 0.2, 1.9, 0.3, ['left', 'right']); if (t) for (let i = 0; i < 4; i++) { const x = 0.2 + i * 0.5; t.art.tube(x, 0, 0.12, x, 1.6, 0.05, 0.025, timber, 0.025, 5); t.box(x - (i % 2 ? 0.14 : 0.08), 1.55, 0.02, x + (i % 2 ? 0.14 : 0.08), 1.75, 0.08, k.flat(0x5a5e64), undefined, false); }
}
