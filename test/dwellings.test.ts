import { describe, expect, it } from 'vitest';
import { buildLevel, type Solid } from '../src/interiors/build';
import { STEP } from '../src/game/physics';
import { Sim, type State } from '../src/sim/sim';
import { GRADES } from '../src/sim/data';
import { backDoorsOf, backStep, footing, meets } from '../src/world/backdoors';
import { WALL, frontDoors, generateCity, houseOf, keepPlain, keepSnug, lotFrame, tallOf, type Lot } from '../src/world/city';
import { lockOn, planOf, replan, type Level } from '../src/world/interior';

const city = () => generateCity(1, 9, 'classic', true, false, 'metro', null, true);
const R = 0.35, C = 0.1;

/** Which of these points on a floor can be walked to from the first, going round whatever is solid. */
function walk(level: Level, solids: Solid[], w: number, d: number, points: [number, number][]) {
  const W = Math.ceil(w / C), D = Math.ceil(d / C), shut = new Uint8Array(W * D);
  for (const s of solids) {
    if (s.y1 <= level.y + STEP || s.y0 >= level.y + 1.7) continue;
    for (let j = Math.max(0, Math.floor((s.v0 - R) / C)); j <= Math.min(D - 1, Math.ceil((s.v1 + R) / C)); j++) for (let i = Math.max(0, Math.floor((s.u0 - R) / C)); i <= Math.min(W - 1, Math.ceil((s.u1 + R) / C)); i++) if (Math.hypot(Math.max(s.u0 - i * C, 0, i * C - s.u1), Math.max(s.v0 - j * C, 0, j * C - s.v1)) < R - 1e-3) shut[j * W + i] = 1;
  }
  const at = ([u, v]: [number, number]) => Math.round(v / C) * W + Math.round(u / C), seen = new Uint8Array(W * D), todo = [at(points[0])]; seen[todo[0]] = 1;
  while (todo.length) { const c = todo.pop()!, i = c % W; for (const n of [i > 0 ? c - 1 : -1, i < W - 1 ? c + 1 : -1, c - W, c + W]) if (n >= 0 && n < seen.length && !seen[n] && !shut[n]) { seen[n] = 1; todo.push(n); } }
  return points.map(p => !!seen[at(p)]);
}

describe('houses in the suburbs', () => {
  const c = city(), houses = c.lots.filter(l => houseOf(l));
  it('come as single family homes and duplexes, with their doors and locks', () => {
    expect(houses.filter(l => houseOf(l) === 'single').length).toBeGreaterThan(5); expect(houses.filter(l => houseOf(l) === 'duplex').length).toBeGreaterThan(5);
    for (const l of houses) {
      const p = planOf(c, l.id), ground = p.levels.find(v => v.n === 0)!, front = frontDoors(l), back = backDoorsOf(c, l.id), homes = houseOf(l) === 'duplex' ? 2 : 1;
      expect(front.length).toBe(homes); expect(back.length).toBe(homes);
      for (const q of [...front, ...back]) { const o = ground.openings.find(v => v.key === q.key)!; expect(lockOn(c, l.id, o)).toMatchObject({ kind: 'unit', place: q.place }); expect(p.units.get(q.place)?.grade).toBe(homes > 1 ? 'duplex' : 'house'); }
      if (homes > 1) { expect(front[0].u).toBeLessThan(lotFrame(l).w / 2); expect(front[1].u).toBeGreaterThan(lotFrame(l).w / 2); }
      expect(p.levels.some(v => v.n >= l.floors)).toBe(false);
    }
  });
  it('can be walked through from the front door to the back door and the stairs', () => {
    const bad: string[] = [];
    for (const l of houses) {
      const p = planOf(c, l.id), { w, d } = lotFrame(l);
      for (const n of p.levels.map(v => v.n).filter(n => n >= 0)) {
        const level = p.levels.find(v => v.n === n)!, solids = buildLevel(c, p, level, () => false).solids;
        for (const [i, door] of frontDoors(l).entries()) {
          const mine = level.openings.filter(o => o.type === 'inner' && level.rooms.some(r => r.place === door.place && o.u > r.u0 - 0.2 && o.u < r.u1 + 0.2)), stair = level.rooms.filter(r => r.kind === 'stairs')[i];
          const start: [number, number] = [(stair.u0 + stair.u1) / 2, stair.v0 - 0.7];
          const goals: [number, number][] = [start, ...mine.map((o): [number, number] => [o.u, o.v - 0.5]), ...mine.map((o): [number, number] => [o.u, o.v + 0.5])];
          if (!n) goals.push([door.u, WALL + 0.5], [backDoorsOf(c, l.id)[i].u, d - WALL - 0.5]);
          walk(level, solids, w, d, goals).forEach((ok, k) => { if (!ok) bad.push(`${l.id} floor ${n} home ${i}: ${goals[k].map(q => q.toFixed(1))}`); });
        }
      }
    }
    expect(bad.slice(0, 10)).toEqual([]);
  });
  it('have yards a back door opens into', () => {
    const blocked = houses.filter(l => backDoorsOf(c, l.id).some(q => c.props.some(p => p.kind !== 'vent' && p.kind !== 'lights' && meets(backStep(l, q.u, 1.2, 0.6), footing(p)))));
    expect(blocked.map(l => l.id)).toEqual([]);
    expect(c.props.filter(p => p.kind === 'fence' && p.fence === 'picket' && c.districts[c.blocks.find(b => p.x >= b.x0 && p.x <= b.x1 && p.z >= b.z0 && p.z <= b.z1)!.district].kind === 'suburb').length).toBeGreaterThan(50);
  });
});

describe('penthouses with loft ceilings', () => {
  const c = city(), of = (g: 'loft' | 'open') => c.lots.filter(l => [...planOf(c, l.id).units.values()].some(u => u.grade === g));
  it('come both ways, two floors high along the windows', () => {
    for (const g of ['loft', 'open'] as const) {
      expect(of(g).length).toBeGreaterThan(3);
      for (const l of of(g).slice(0, 8)) {
        const p = planOf(c, l.id), u = [...p.units.values()].find(q => q.grade === g)!, level = p.levels.find(v => v.n === u.level)!, main = level.rooms.find(r => r.place === u.place && r.kind === 'penthouse')!;
        expect(u.level).toBe(l.floors - 2); expect(main.high).toBeGreaterThan(5.5);
        // Nothing on the floor above is where the ceiling now is.
        for (const r of p.levels.find(v => v.n === l.floors - 1)!.rooms) expect(r.v0).toBeGreaterThan(main.v1 - 0.01);
        expect(buildLevel(c, p, level, () => false).triangles).toBeLessThan(12000);
      }
    }
    expect(GRADES.open.cost).toBeGreaterThan(GRADES.loft.cost);
  });
  it('have two to four bedrooms, every one walked to from the front door, unless a save holds them', () => {
    const seen = new Set<number>(), bad: string[] = [];
    for (const l of [...of('loft'), ...of('open')]) {
      const p = planOf(c, l.id), u = [...p.units.values()].find(q => q.grade)!, level = p.levels.find(v => v.n === u.level)!, mine = level.rooms.filter(r => r.place === u.place), beds = mine.filter(r => r.kind === 'bedroom');
      seen.add(beds.length); expect(beds.length).toBeGreaterThanOrEqual(2); expect(beds.length).toBeLessThanOrEqual(u.grade === 'open' ? 4 : 3);
      const solids = buildLevel(c, p, level, () => false).solids, { w, d } = lotFrame(l), front = level.openings.find(o => o.type === 'unit' && o.place === u.place)!;
      const doors = level.openings.filter(o => o.type === 'inner' && o.along === 'v' && beds.some(r => Math.abs(o.u - r.u0) < 0.2 || Math.abs(o.u - r.u1) < 0.2) && beds.some(r => o.v > r.v0 && o.v < r.v1));
      expect(doors.length).toBe(beds.length);
      walk(level, solids, w, d, [[front.u, front.v - 0.5], ...doors.flatMap((o): [number, number][] => [[o.u - 0.5, o.v], [o.u + 0.5, o.v]])]).forEach((ok, k) => { if (!ok) bad.push(`${l.id}: ${k} of ${beds.length}`); });
    }
    expect(bad.slice(0, 10)).toEqual([]); expect([...seen].sort()).toEqual([2, 3, 4]);
    const l = of('open')[0], count = () => planOf(c, l.id).levels.flatMap(v => v.rooms).filter(r => r.kind === 'bedroom').length, now = count();
    keepSnug(l); replan(c, l.id); expect(count()).toBeLessThan(now);
  });
});

describe('a game from before houses and penthouses changed', () => {
  it('keeps the old rooms where the player has something, and changes the rest', () => {
    const sim = new Sim(7920), s = JSON.parse(JSON.stringify(sim.snapshot())) as State, c = sim.city;
    delete s.x.layout.plain;
    // A home as it was planned then, with the player's shelf in it.
    const l = c.lots.find(q => houseOf(q))!, old: Lot = c.lots[l.id];
    keepPlain(old); replan(c, l.id); const then = [...planOf(c, l.id).units.keys()]; keepPlain(old, false); replan(c, l.id);
    s.furn.push({ id: s.nextId++, kind: 'shelf', lot: then[then.length - 1], u: 3, v: 3, rot: 0, load: {}, left: 0, done: 0 });
    const loaded = new Sim(s);
    expect(houseOf(loaded.city.lots[l.id])).toBe(null); expect([...planOf(loaded.city, l.id).units.keys()]).toEqual(then);
    expect(loaded.city.lots.filter(q => houseOf(q)).length).toBeGreaterThan(0);
    expect(loaded.state.x.layout.plain!.length).toBeLessThan(8);
    const next = JSON.parse(JSON.stringify(loaded.snapshot())) as State; next.furn = []; expect(houseOf(new Sim(next).city.lots[l.id])).toBe(null);
    expect(tallOf(c.lots[0]) === null || c.lots[0].floors >= 5).toBe(true);
  });
  it('holds nothing back in a new game', () => { expect(new Sim(7920).state.x.layout.plain).toEqual([]); });
});
