import { describe, expect, it } from 'vitest';
import { GRADES, LockRules, TRIES } from '../src/game/lockpick';
import { storefront } from '../src/render/storefront';
import { generateCity, lotFrame, shopLevel, shopSpan, streetShop, type Lot } from '../src/world/city';
import { shopDoor } from '../src/world/fixtures';
import { lockOn, planOf, wayThrough } from '../src/world/interior';

const CITIES = [1, 7920, 23758].map(s => generateCity(s));
describe('shop fronts', () => {
  it('stay under 400 triangles, fit the building and leave only the doorway open', () => {
    const bad: string[] = []; let panes = 0;
    for (const c of CITIES) {
      let here = 0;
      for (const l of c.lots) {
        if (!streetShop(l)) continue;
        const [from, to] = shopSpan(l), W = to - from, d = shopDoor(l), door = d.u - from, solid: [number, number][] = []; let tris = d.pair ? 150 : 75;
        storefront(l, {
          slab: (u0, y0, u1, y1, v0, v1, _o, _i, e) => { tris += 4 + e.length * 2; if (u1 <= u0 || y1 <= y0 || v1 <= v0 || u0 < -0.15 || u1 > W + 0.15) bad.push(`${c.seed}/${l.id} ${l.biz} slab ${[u0, y0, u1, y1]}`); },
          glass: () => { here++; tris += 2; }, solid: (u0, y0, u1) => { if (y0 < 0.1) solid.push([u0, u1]); },
        }, 1, { tex: 'plaster' });
        if (tris > 400) bad.push(`${c.seed}/${l.id} ${l.biz} ${tris} triangles`);
        for (let u = 0.05; u < W; u += 0.1) { const shut = solid.some(([a, b]) => u >= a - 0.001 && u <= b + 0.001), way = Math.abs(u - door) < d.w / 2 + 0.09; if (shut === way && Math.abs(Math.abs(u - door) - d.w / 2) > 0.1) bad.push(`${c.seed}/${l.id} ${l.biz} ${way ? 'blocked doorway' : 'gap'} at ${u.toFixed(1)}`); }
      }
      panes = Math.max(panes, here);
    }
    expect(bad.slice(0, 10)).toEqual([]); expect(panes).toBeLessThan(2500); // main.ts has room for 3000, doors included
  });
});
describe('getting through doors', () => {
  it('finds a way from the street to every room on the ground floor, and out again', () => {
    const bad: string[] = [];
    for (const c of CITIES) for (const l of c.lots) for (const r of planOf(c, l.id).levels.find(v => v.n === 0)!.rooms) {
      const goal = { u: (r.u0 + r.u1) / 2, v: (r.v0 + r.v1) / 2 };
      for (const [from, to] of [[null, goal], [goal, null]]) {
        let p = from ?? { u: 0, v: -1.5 }, n = 0; if (!from) p = wayThrough(c, l.id, 0, null, to, () => false)!;
        for (; n < 40; n++) { const q = wayThrough(c, l.id, 0, p, to, () => false); if (!q) break; p = q; }
        const inside = p.u > r.u0 - 0.2 && p.u < r.u1 + 0.2 && p.v > r.v0 - 0.2 && p.v < r.v1 + 0.2; if (n === 40 || (to ? !inside : p.v >= 0 && p.v <= lotFrame(l).d)) bad.push(`${c.seed}/${l.id} ${r.kind} ${to ? 'in' : 'out'}`);
      }
    }
    expect(bad.slice(0, 10)).toEqual([]);
  });
  it('locks both doors of a back room and the one to a strongroom, and none of the halls', () => {
    const count = (l: Lot, c: (typeof CITIES)[number], kind: string) => planOf(c, l.id).levels.flatMap(v => v.openings).filter(o => lockOn(c, l.id, o)?.kind === kind).length;
    let stock = 0;
    for (const c of CITIES) for (const l of c.lots) for (const kind of ['stock', 'vault'] as const) {
      const has = planOf(c, l.id).levels.some(v => v.rooms.some(r => r.kind === kind)); if (has) stock++;
      expect(count(l, c, kind), `${c.seed}/${l.id} ${kind}`).toBe(!has ? 0 : kind === 'stock' && !shopLevel(l) ? 2 : 1); // the workroom of a suite upstairs only opens off the suite
    }
    expect(stock).toBeGreaterThan(20);
  });
});
describe('the lock game', () => {
  const push = (r: LockRules, by: number) => { r.select(r.binding); r.press(true); while (r.push && r.pins[r.at].rise < r.pins[r.at].line + by && r.state === 'open' && r.slips < TRIES) r.step(1 / 240); r.press(false); };
  it('opens when every pin is let go at the line, on every grade', () => {
    for (const g of Object.values(GRADES)) { const r = new LockRules(g); for (let i = 0; i < g.pins; i++) push(r, 0); expect(r.state).toBe('won'); expect(r.slips).toBe(0); }
  });
  it('gives a fair window: at least a tenth of a second on the hardest lock', () => { for (const g of Object.values(GRADES)) expect((2 * g.slack) / g.speed).toBeGreaterThan(0.1); });
  it('snaps the pick on the third slip, and ignores pins that are not binding', () => {
    const r = new LockRules(GRADES.vault), idle = r.pins.findIndex((_, i) => i !== r.binding); r.select(idle); r.press(true); r.step(0.5); r.press(false); expect(r.slips).toBe(0);
    for (let i = 0; i < 20; i++) r.step(0.05);
    for (let i = 0; i < TRIES; i++) { push(r, -0.2); for (let k = 0; k < 20; k++) r.step(0.05); } expect(r.state).toBe('lost');
  });
});
