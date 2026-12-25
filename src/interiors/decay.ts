import { Rng } from '../core/rng';
import type { MeshBuilder, Paint } from '../render/mesh';

/** What a neglected room has on it. All of it is a few flat cards, so it costs little and nobody can bump into it. */
export interface Hole { a: number; b: number; y0: number; y1: number; door: boolean }
/** A card on one wall: `x` is metres from its left end as seen from the room, `y` a real height, and `tilt` lifts the right end. */
export type Card = (x0: number, x1: number, y0: number, y1: number, off: number, p: Paint, mirror?: boolean, tilt?: number) => void;

const WEB = 0.75;
export const webPaint = (glow: number): Paint => ({ tex: 'web', color: 0xd8d4c8, glow, tint: 5 });
const web = webPaint;
export const stainPaint = (r: Rng, glow: number): Paint => ({ tex: 'stain', color: r.pick([0x6a5030, 0x50402c, 0x3c382c, 0x7a5c34]), glow: glow * 0.9, tint: 5 });

/** Planks nailed across one window. */
export function boardUp(r: Rng, card: Card, len: number, h: Hole, glow: number) {
  const n = Math.max(2, Math.min(5, Math.round((h.y1 - h.y0) / 0.34))), x0 = Math.max(0.01, h.a - 0.1), x1 = Math.min(len - 0.01, h.b + 0.1);
  for (let i = 0; i < n; i++) {
    const at = h.y0 + ((i + 0.5) * (h.y1 - h.y0)) / n + r.range(-0.04, 0.04), tilt = r.range(-0.09, 0.09);
    card(x0, x1, at - tilt / 2 - 0.09, at - tilt / 2 + 0.09, 0.03 + i * 0.002, { tex: 'wood', color: r.pick([0x9a7a58, 0x7c6044, 0xb0906a]), glow: glow * 0.85 }, false, tilt);
  }
  // One nailed across the rest.
  if (r.chance(0.4)) { const rise = (h.y1 - h.y0) * 0.7; card(x0, x1, h.y0, h.y0 + 0.16, 0.045, { tex: 'wood', color: 0x6a5038, glow: glow * 0.8 }, false, rise); }
}

/** Boards over the windows, webs in the top corners and marks down one wall. `holes` are measured from the same end as the cards. */
export function decayWall(r: Rng, card: Card, len: number, y: number, top: number, holes: Hole[], glow: number, /** Whether some windows are boarded by chance. */ boards = true) {
  const clear = (x0: number, x1: number, y0: number, y1: number) => !holes.some(h => h.a < x1 && h.b > x0 && h.y0 < y1 && h.y1 > y0);
  if (boards) for (const h of holes) if (!h.door && h.b - h.a >= 0.3 && h.y1 - h.y0 >= 0.4 && r.chance(0.75)) boardUp(r, card, len, h, glow);
  const s = Math.min(WEB, len / 2);
  for (const right of [false, true]) if (r.chance(0.7) && clear(right ? len - s : 0, right ? len : s, top - s, top)) { const k = s * r.range(0.7, 1); card(right ? len - k : 0.005, right ? len - 0.005 : k, top - k, top - 0.005, 0.015, web(glow), right); }
  for (let i = 0, n = Math.round(len / 2.4 + r.next()); i < n; i++) {
    const w = Math.min(len - 0.1, r.range(0.6, 1.6)), h = r.range(0.5, 1.5), x = r.range(0.05, len - w - 0.05), at = r.range(y + 0.02, Math.max(y + 0.03, top - h - 0.05));
    if (clear(x, x + w, at, at + h)) card(x, x + w, at, at + h, 0.01 + i * 0.001, stainPaint(r, glow), r.chance(0.5));
  }
  // Grime along the foot of the wall.
  for (let x = 0; x + 0.6 <= len; x += 1.3) { const w = Math.min(1.5, len - x), h = r.range(0.25, 0.55); if (clear(x, x + w, y, y + h)) card(x, x + w, y - h * 0.45, y + h, 0.008, stainPaint(r, glow), r.chance(0.5)); }
}

/** Marks on the floor and ceiling, and a web strung across each top corner. `ok` says whether a point is inside the walls. */
export function decayFlats(r: Rng, m: MeshBuilder, P: (u: number, h: number, v: number) => [number, number, number], R: (n: number) => [number, number, number], N: (n: number) => [number, number, number], rect: { u0: number; v0: number; u1: number; v1: number }, y: number, top: number, glow: number, ok: (u: number, v: number) => boolean, floor: boolean) {
  const W = rect.u1 - rect.u0, D = rect.v1 - rect.v0, spot = () => { const w = Math.min(W - 0.1, r.range(0.7, 1.8)), d = Math.min(D - 0.1, r.range(0.7, 1.8)); return { w, d, u: rect.u0 + 0.05 + r.next() * (W - w - 0.1), v: rect.v0 + 0.05 + r.next() * (D - d - 0.1) }; };
  if (W < 1 || D < 1) return;
  if (floor) for (let i = 0, n = Math.max(2, Math.min(7, Math.round((W * D) / 4))); i < n; i++) { const q = spot(); if (ok(q.u, q.v + q.d) && ok(q.u + q.w, q.v + q.d)) m.quad(P(q.u, y + 0.026 + i * 0.001, q.v), R(q.w), N(q.d), 1, 1, stainPaint(r, glow)); }
  if (r.chance(0.7)) { const q = spot(); if (ok(q.u, q.v + q.d) && ok(q.u + q.w, q.v + q.d)) m.quad(P(q.u, top - 0.008, q.v + q.d), R(q.w), N(-q.d), 1, 1, stainPaint(r, glow)); }
  const s = Math.min(0.7, W / 3, D / 3);
  // Seen from inside the room: each runs from one wall to the other, facing the middle.
  for (const [u, v, du, dv] of [[rect.u0, rect.v0, 1, 1], [rect.u1, rect.v0, -1, 1], [rect.u0, rect.v1, 1, -1], [rect.u1, rect.v1, -1, -1]]) {
    if (!r.chance(0.6) || !ok(u + du * s, v + dv * s)) continue;
    const a = P(u + du * s, top - s * 0.55, v), b = P(u, top - s * 0.55, v + dv * s), [p, q] = du * dv > 0 ? [a, b] : [b, a];
    m.quad(p, [q[0] - p[0], 0, q[2] - p[2]], [0, s * 0.54, 0], 1, 1, web(glow));
  }
}
