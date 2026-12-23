import { describe, expect, it } from 'vitest';
import { buildLevel } from '../src/interiors/build';
import { Sim } from '../src/sim/sim';
import { WALL, generateCity, lotFrame, onLot, skeleton, slice, within, type City, type Lot } from '../src/world/city';
import { slantOf } from '../src/world/facade';
import { liftOf, planOf, type Level } from '../src/world/interior';

const CITIES = [1, 7920, 23758, 55].map(s => generateCity(s)), STEP = 0.1, BODY = 0.28;
const each = (f: (c: City, l: Lot, at: string) => void) => { for (const c of CITIES) for (const l of c.lots) if (l.slant) f(c, l, `${c.seed}/${l.id} ${l.biz ?? ''}`); };

/** Every spot on a floor that somebody can walk to from the hall, with doors taken as open. */
function walk(c: City, l: Lot, level: Level) {
  const { w, d } = lotFrame(l), nu = Math.ceil(w / STEP), nv = Math.ceil(d / STEP), open = new Uint8Array(nu * nv), seen = new Uint8Array(nu * nv), k = skeleton(l);
  for (let i = 0; i < open.length; i++) open[i] = within(l, (i % nu) * STEP, Math.floor(i / nu) * STEP, WALL + BODY) ? 1 : 0;
  for (const s of buildLevel(c, planOf(c, l.id), level, () => false).solids) if (s.y0 < level.y + 1.7 && s.y1 > level.y + 0.3)
    for (let a = Math.max(0, Math.ceil((s.u0 - BODY) / STEP)); a < nu && a * STEP < s.u1 + BODY; a++) for (let b = Math.max(0, Math.ceil((s.v0 - BODY) / STEP)); b < nv && b * STEP < s.v1 + BODY; b++) open[b * nu + a] = 0;
  const cell = (u: number, v: number) => Math.round(v / STEP) * nu + Math.round(u / STEP), todo = [cell(k.u + 1.5, 1.1)]; if (open[todo[0]]) seen[todo[0]] = 1; else todo.pop();
  while (todo.length) { const i = todo.pop()!, a = i % nu; for (const [j, ok] of [[i - 1, a > 0], [i + 1, a < nu - 1], [i - nu, i >= nu], [i + nu, i + nu < nu * nv]] as const) if (ok && open[j] && !seen[j]) { seen[j] = 1; todo.push(j); } }
  return (u0: number, v0: number, u1: number, v1: number) => { let n = 0, free = 0; for (let a = Math.ceil(u0 / STEP); a * STEP < u1; a++) for (let b = Math.ceil(v0 / STEP); b * STEP < v1; b++) { n += seen[b * nu + a]; free += open[b * nu + a]; } return { n, free }; };
}

describe('corner buildings', () => {
  it('stand in every city that has avenues, and some of them hold shops', () => {
    for (const c of CITIES) { const all = c.lots.filter(l => l.slant); expect(all.length).toBe(c.wedges.length); expect(all.length).toBeGreaterThan(8); }
    expect(CITIES.flatMap(c => c.lots).filter(l => l.slant && l.biz).length).toBeGreaterThan(8);
  });
  it('can be walked through on every floor, past the furniture and into every room', () => {
    const bad: string[] = [];
    each((c, l, at) => {
      for (const v of planOf(c, l.id).levels) {
        if (v.n === l.floors || (v.n > 2 && v.n < l.floors - 1)) continue;
        const f = walk(c, l, v);
        for (const r of v.rooms) { if (r.kind === 'stairs' || r.kind === 'shop') continue; const q = f(r.u0, r.v0, r.u1, r.v1); if (q.free < 12) bad.push(`${at} level ${v.n} ${r.kind} has no floor`); else if (q.n < q.free * 0.35) bad.push(`${at} level ${v.n} ${r.kind}: ${q.n} of ${q.free}`); }
        const lift = liftOf(l); if (planOf(c, l.id).lift && !f(lift.outU - 0.15, lift.outV - 0.15, lift.outU + 0.15, lift.outV + 0.15).n) bad.push(`${at} level ${v.n} lift`);
      }
    });
    expect([...new Set(bad)].slice(0, 20)).toEqual([]);
  });
  it('keep everything solid and everybody behind the slanted wall', () => {
    const bad: string[] = [];
    each((c, l, at) => {
      const p = planOf(c, l.id), s = slantOf(l); if (!(s.len > 5)) bad.push(`${at} wall ${s.len}`);
      for (const v of p.levels) { const b = buildLevel(c, p, v, () => false); for (const q of b.solids) if (!within(l, l.slant!.a > 0 ? q.u1 : q.u0, q.v1, -0.01)) { bad.push(`${at} level ${v.n} solid`); break; } for (const q of b.people) if (!within(l, q.u, q.v, WALL)) bad.push(`${at} level ${v.n} person`); }
      const f = lotFrame(l), [x, z] = f.at(s.u + s.du * s.len / 2 + l.slant!.a * 0.5, s.v + s.dv * s.len / 2 + l.slant!.b * 0.5); if (c.lots.some(o => onLot(o, x, z))) bad.push(`${at} pavement counts as indoors`);
      let area = 0; slice(l, 0, 0, f.w, f.d, (a, b, e, g) => { area += (e - a) * (g - b); }); if (area < f.w * f.d * 0.42 || area > f.w * f.d * 0.52) bad.push(`${at} covers ${(area / (f.w * f.d)).toFixed(2)}`);
    });
    expect([...new Set(bad)].slice(0, 20)).toEqual([]);
  });
  it('get shopkeepers in a new game, and in a save from before they had any', () => {
    const s = new Sim(1), corner = (q: Sim) => q.city.lots.filter(l => l.slant && l.biz), old = JSON.parse(JSON.stringify(s.snapshot())), ids = new Set(corner(s).map(l => l.id)); expect(ids.size).toBeGreaterThan(0);
    for (const l of corner(s)) { const b = s.bizAt(l.id)!; expect(s.state.people[b.owner].lot).toBe(l.id); expect(s.state.people[b.owner].links.length).toBeGreaterThanOrEqual(2); }
    delete old.x.smuggling; delete old.x.hall; // nor were there any contacts at the station and the docks
    const first = Math.min(...old.biz.filter((b: { lot: number }) => ids.has(b.lot)).map((b: { owner: number }) => b.owner));
    old.biz = old.biz.filter((b: { lot: number }) => !ids.has(b.lot)); old.people = old.people.slice(0, first); delete old.x.rivals; delete old.x.missions; for (const p of old.people) p.links = p.links.filter((k: { id: number }) => k.id < first);
    const back = new Sim(old); expect(back.state.people.length).toBe(s.state.people.length); for (const l of corner(back)) expect(back.bizAt(l.id)).toEqual(s.bizAt(l.id));
    const again = new Sim(JSON.parse(JSON.stringify(back.snapshot()))); expect(again.state.biz.length).toBe(back.state.biz.length); expect(again.state.people.length).toBe(back.state.people.length);
  });
});
