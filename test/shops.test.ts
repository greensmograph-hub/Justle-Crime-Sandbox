import { describe, expect, it } from 'vitest';
import { buildLevel } from '../src/interiors/build';
import { shopFixtures } from '../src/interiors/rooms/shopfront';
import { storefront } from '../src/render/storefront';
import { generateCity, shopCentre, shopDepth, shopFrom, shopLevel, shopSpan, streetShop, type City, type Lot } from '../src/world/city';
import { shopBlocked } from '../src/world/fixtures';
import { DOOR_H, planOf, type Level, type Rect } from '../src/world/interior';

const CITIES = [1, 7920, 23758].map(n => generateCity(n)), STEP = 0.1, BODY = 0.3;
const each = (f: (c: City, l: Lot, at: string) => void) => { for (const c of CITIES) for (const l of c.lots) f(c, l, `${c.seed}/${l.id} ${l.biz}`); };
/** Which spots of a room somebody can walk to from a starting point, around everything solid. */
function walk(c: City, l: Lot, level: Level, r: Rect, u: number, v: number, extra: Rect[] = []) {
  const walls = [...buildLevel(c, planOf(c, l.id), level, () => false).solids.filter(s => s.y0 < level.y + 1.7 && s.y1 > level.y + 0.3), ...extra];
  const nu = Math.floor((r.u1 - r.u0) / STEP), nv = Math.floor((r.v1 - r.v0) / STEP), open = new Uint8Array(nu * nv).fill(1), seen = new Uint8Array(nu * nv);
  for (const s of walls) for (let a = Math.max(0, Math.ceil((s.u0 - BODY - r.u0) / STEP)); a < nu && r.u0 + a * STEP < s.u1 + BODY; a++) for (let b = Math.max(0, Math.ceil((s.v0 - BODY - r.v0) / STEP)); b < nv && r.v0 + b * STEP < s.v1 + BODY; b++) open[b * nu + a] = 0;
  const cell = (x: number, y: number) => Math.round((y - r.v0) / STEP) * nu + Math.round((x - r.u0) / STEP), todo = [cell(u, v)]; if (!open[todo[0]]) return { reached: 0, free: 1, near: () => false };
  seen[todo[0]] = 1;
  while (todo.length) { const i = todo.pop()!, a = i % nu; for (const [j, ok] of [[i - 1, a > 0], [i + 1, a < nu - 1], [i - nu, i >= nu], [i + nu, i + nu < nu * nv]] as const) if (ok && open[j] && !seen[j]) { seen[j] = 1; todo.push(j); } }
  const sum = (x: Uint8Array) => x.reduce((n, q) => n + q, 0);
  return { reached: sum(seen), free: sum(open), near: (x: number, y: number, d: number) => { for (let a = 0; a < nu; a++) for (let b = 0; b < nv; b++) if (seen[b * nu + a] && Math.hypot(r.u0 + a * STEP - x, r.v0 + b * STEP - y) < d) return true; return false; } };
}

describe('shops and clubs', () => {
  it('keeps the fixtures every shop always shows under 150 triangles, inside the shop and off the player\'s floor', () => {
    const bad: string[] = [];
    each((_c, l, at) => {
      if (!l.biz) return;
      let n = 0; const D = shopDepth(l), from = shopFrom(l), known = shopBlocked(l);
      shopFixtures(l, {
        face: (_a, va, _b, vb, y0, y1) => { n += 2; if (y1 <= y0 || Math.max(va, vb) > D) bad.push(`${at} face`); },
        box: (u0, v0, u1, v1, y0, y1, _s, _t, solid) => {
          n += y0 > 0.15 ? 12 : 10; if (u1 <= u0 || v1 <= v0 || y1 <= y0 || v1 > D + 0.01) bad.push(`${at} box ${[u0, v0, u1, v1]}`);
          if (solid && v0 < D - 2.5 && !known.some(k => shopSpan(l)[0] + u0 > k.u0 - 0.01 && shopSpan(l)[0] + u1 < k.u1 + 0.01 && from + v0 > k.v0 - 0.01 && from + v1 < k.v1 + 0.01)) bad.push(`${at} fixture missing from shopBlocked`);
        },
      });
      if (n > 150) bad.push(`${at} ${n} triangles`);
    });
    expect([...new Set(bad)].slice(0, 20)).toEqual([]);
  });
  it('leaves a way from the street to the counter and the staff door of every shop', () => {
    const bad: string[] = [];
    each((c, l, at) => {
      if (!streetShop(l) || l.biz === 'home') return;
      const level = planOf(c, l.id).levels.find(v => v.n === 0)!, r = level.rooms.find(q => q.kind === 'shop')!, D = r.v1, solid: Rect[] = [];
      shopFixtures(l, { face: () => {}, box: (u0, v0, u1, v1, y0, _y1, _s, _t, hard) => { if (hard && y0 < 1.7) solid.push({ u0: r.u0 + u0, u1: r.u0 + u1, v0, v1 }); } });
      storefront(l, { slab: () => {}, glass: () => {}, solid: (u0, y0, u1, _y1, v0, v1) => { if (y0 < 1.7) solid.push({ u0: r.u0 + u0, u1: r.u0 + u1, v0, v1 }); } }, 1, { tex: 'plaster' });
      const w = walk(c, l, level, r, shopCentre(l), 0.5, solid);
      if (!w.near(shopCentre(l), D - 2.6, 1.3)) bad.push(`${at} counter`);
      if (!w.near(r.u1 - 0.9, D - 0.5, 0.6)) bad.push(`${at} staff door`);
      if (w.reached < w.free * 0.8) bad.push(`${at} only ${Math.round((100 * w.reached) / w.free)}% of the floor`);
    });
    expect(bad.slice(0, 20)).toEqual([]);
  });
  it('leaves a way from the corridor to the counter and the workroom of every business upstairs', () => {
    const bad: string[] = []; let suites = 0;
    each((c, l, at) => {
      if (!shopLevel(l)) return;
      const level = planOf(c, l.id).levels.find(v => v.n === 1)!, r = level.rooms.find(q => q.kind === 'shop')!, way = level.openings.find(o => o.type === 'shop')!, staff = level.openings.find(o => o.type === 'staff' && Math.abs(o.v - r.v0) < 0.3 && o.u > r.u0 && o.u < r.u1); suites++;
      const w = walk(c, l, level, r, way.u, r.v1 - 0.5);
      if (!w.near(shopCentre(l), r.v1 - 2.6, 1.3)) bad.push(`${at} counter`);
      if (staff && !w.near(staff.u, r.v0 + 0.5, 0.6)) bad.push(`${at} workroom door`);
      if (w.reached < w.free * 0.8) bad.push(`${at} only ${Math.round((100 * w.reached) / w.free)}% of the floor`);
    });
    expect(suites).toBeGreaterThan(20); expect(bad.slice(0, 20)).toEqual([]);
  });
  it('leaves room to walk around every club', () => {
    const bad: string[] = []; let clubs = 0;
    each((c, l, at) => {
      const level = planOf(c, l.id).levels.find(v => v.n === -1), r = level?.rooms.find(q => q.kind === 'club'); if (!level || !r) return;
      clubs++; const door = level.openings.find(o => o.type && o.h === DOOR_H && Math.abs(o.v - r.v1) < 0.3 && o.u > r.u0 && o.u < r.u1)!, w = walk(c, l, level, r, door.u, r.v1 - 0.6);
      if (w.reached < w.free * 0.8) bad.push(`${at} only ${Math.round((100 * w.reached) / w.free)}% of the floor`);
    });
    expect(clubs).toBeGreaterThan(20); expect(bad.slice(0, 20)).toEqual([]);
  });
});
