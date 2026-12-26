import { describe, expect, it } from 'vitest';
import { Sim } from '../src/sim/sim';
import { generateCity, isStation, lotFrame, onLot } from '../src/world/city';
import { planOf } from '../src/world/interior';
import { POLICING, placePrecinct, policed, stationGround } from '../src/world/precinct';
import { buildLevel } from '../src/interiors/build';
import { Colliders, STEP } from '../src/game/physics';
import { skeleton } from '../src/world/city';
import { levelY } from '../src/world/interior';

const station = (s: Sim) => s.city.lots.find(l => l.mark === 'precinct')!;

describe('the station house', () => {
  it('goes up on an open block with every other building left as it was', () => {
    const was = generateCity(11, 7, 'classic', true, true, 'metro', null, true, true), now = generateCity(11, 7, 'classic', true, true, 'metro', null, true, true), l = placePrecinct(now)!;
    expect(l.id).toBe(was.lots.length);
    expect(now.lots.slice(0, -1).map(q => [q.id, q.x0, q.z0, q.biz])).toEqual(was.lots.map(q => [q.id, q.x0, q.z0, q.biz]));
    for (const q of was.lots) expect([...planOf(now, q.id).units.keys()]).toEqual([...planOf(was, q.id).units.keys()]);
    expect(now.lots.filter(q => q.civic === 'police')).toEqual([l]);
    expect(now.parked.filter(c => c.kind === 'police')).toHaveLength(3);
    const g = stationGround(l);
    for (const p of now.props) expect(p.x > g.x0 && p.x < g.x1 && p.z > g.z0 && p.z < g.z1).toBe(false);
    for (const q of now.lots) if (q !== l) expect(q.x0 < g.x1 && q.x1 > g.x0 && q.z0 < g.z1 && q.z1 > g.z0).toBe(false);
  });

  it('has its rooms, an armory downstairs and a door out to the cars', () => {
    const s = new Sim(11), l = station(s), p = planOf(s.city, l.id);
    expect(p.units.size).toBe(0);
    expect(p.levels.map(v => v.n)).toEqual([-1, 0]);
    const kinds = p.levels.flatMap(v => v.rooms.map(r => r.kind));
    for (const k of ['frontdesk', 'squadroom', 'captain', 'interrogation', 'armory'] as const) expect(kinds).toContain(k);
    expect(p.levels[1].openings.some(o => o.type === 'back' && o.v > lotFrame(l).d - 1)).toBe(true);
    for (const level of p.levels) {
      const b = buildLevel(s.city, p, level, () => false);
      expect(b.triangles).toBeLessThan(12000);
      expect(b.people.filter(q => q.role === 'officer').length).toBeGreaterThan(0);
      expect(b.caches).toHaveLength(0);
    }
  });

  it('joins an older saved game, and moves what was lying where it now stands', () => {
    const s = new Sim(11), l = station(s), inside = { x: (l.x0 + l.x1) / 2, z: (l.z0 + l.z1) / 2 };
    const old = JSON.parse(JSON.stringify(s.state)); delete old.station; old.at = { ...inside, y: 0.15, yaw: 0 };
    const t = new Sim(old);
    expect(station(t).id).toBe(l.id);
    expect(onLot(station(t), t.state.at!.x, t.state.at!.z)).toBe(false);
    expect(t.state.station).toEqual({ after: 0, small: 0, terminal: 0 });
  });

  it('can be walked: into every room on both floors, and down the stairs and back', () => {
    for (const seed of [11, 7920, 23758]) {
      const s = new Sim(seed), l = station(s); if (!l) continue;
      const p = planOf(s.city, l.id), k = skeleton(l), { w, d } = lotFrame(l), world = new Colliders();
      const built = p.levels.map(v => buildLevel(s.city, p, v, () => false));
      for (const b of built) for (const q of b.solids) { expect([q.u0, q.v0, q.u1, q.v1, q.y0, q.y1].every(Number.isFinite)).toBe(true); world.add(q.u0, q.v0, q.u1, q.v1, q.y0, q.y1); }
      for (const b of built) expect([...b.geometry.getAttribute('position').array].every(Number.isFinite)).toBe(true);
      // Flood each floor from the head of the stairs, a hand's width at a time.
      for (const v of p.levels) {
        const seen = new Set<string>(), todo: [number, number][] = [[4, (k.c0 + k.c1) / 2]];
        while (todo.length) {
          const [u, z] = todo.pop()!, key = `${Math.round(u * 8)},${Math.round(z * 8)}`; if (seen.has(key) || u < 0.3 || z < 0.3 || u > w - 0.3 || z > d - 0.3) continue;
          const q = { x: u, z }; world.resolve(q, 0.3, v.y, STEP); if (Math.hypot(q.x - u, q.z - z) > 0.01) continue;
          seen.add(key); for (const [du, dz] of [[0.125, 0], [-0.125, 0], [0, 0.125], [0, -0.125]]) todo.push([u + du, z + dz]);
        }
        for (const r of v.rooms) if (r.kind !== 'stairs') expect([...seen].some(key => { const [u, z] = key.split(',').map(n => +n / 8); return u > r.u0 + 0.3 && u < r.u1 - 0.3 && z > r.v0 + 0.3 && z < r.v1 - 0.3; }), `${r.kind} on ${v.n}, seed ${seed}`).toBe(true);
      }
      for (const up of [true, false]) {
        const end = k.back - 0.6, path = [[0.93, k.s0 + 0.36], [0.93, end], [2.17, end], [2.17, k.s0 + 0.36]]; if (!up) path.reverse();
        const q = { x: path[0][0], y: levelY(up ? -1 : 0), z: path[0][1] }; let i = 1;
        for (let t = 0; i < path.length && t < 600; t++) { const du = path[i][0] - q.x, dv = path[i][1] - q.z, dist = Math.hypot(du, dv); if (dist < 0.13) { i++; continue; } q.x += (du / dist) * 4 / 60; q.z += (dv / dist) * 4 / 60; world.resolve(q, 0.35, q.y, STEP); q.y = world.top(q.x, q.z, q.y, -9, STEP); }
        expect(i).toBe(path.length); expect(Math.abs(q.y - levelY(up ? 0 : -1))).toBeLessThan(0.25);
      }
    }
  });

  it('goes beside the obelisk where no block is open, and leaves the rest of the park', () => {
    // A Small coast city whose every park holds a landmark.
    const make = () => generateCity(3049036332, 5, 'coast', true, true, 'metro', null, true, true), was = make(), now = make(), l = placePrecinct(now)!;
    const obelisk = now.landmarks.find(m => m.kind === 'obelisk')!, block = now.blocks[obelisk.block], g = stationGround(l);
    expect(l.block).toBe(obelisk.block);
    expect(block.plaza).toBeFalsy();
    expect(g.x0 > block.x0 && g.x1 < block.x1 && g.z0 > block.z0 && g.z1 < block.z1).toBe(true);
    expect(Math.max(g.x0 - obelisk.x, obelisk.x - g.x1)).toBeGreaterThanOrEqual(6.9);
    expect(now.lots.slice(0, -1).map(q => [q.id, q.x0, q.z0, q.biz, q.civic === 'police' ? '' : q.name])).toEqual(was.lots.map(q => [q.id, q.x0, q.z0, q.biz, q.civic === 'police' ? '' : q.name]));
    for (const p of now.props) expect(p.x > g.x0 && p.x < g.x1 && p.z > g.z0 && p.z < g.z1).toBe(false);
    // The trees on the far side of the obelisk stay.
    const far = (p: { kind: string; x: number; z: number }) => p.kind === 'tree' && Math.abs(p.x - obelisk.x) < block.x1 - block.x0 && (p.x - obelisk.x) * (obelisk.x - l.x0) > 0 && p.z > block.z0 && p.z < block.z1;
    expect(now.props.filter(far)).toEqual(was.props.filter(far));
  });
});

describe('small station houses', () => {
  const overlaps = (a: { x0: number; x1: number; z0: number; z1: number }, b: { x0: number; x1: number; z0: number; z1: number }) => a.x0 < b.x1 && a.x1 > b.x0 && a.z0 < b.z1 && a.z1 > b.z0;

  it('give every city a station house, and bigger ones branches in other districts', () => {
    for (const [size, most] of [[5, 0], [7, 1], [9, 2]] as const) for (let seed = 1; seed <= 6; seed++) {
      const s = new Sim(seed * 131, { size }), c = s.city, book = c.lots.filter(l => l.civic === 'police'), all = c.lots.filter(isStation);
      expect(book).toHaveLength(1);
      expect(isStation(book[0])).toBe(true);
      const branches = all.filter(l => l !== book[0]);
      expect(branches.length).toBeLessThanOrEqual(most);
      if (most) expect(branches.length).toBeGreaterThan(0);
      const districts = all.map(l => c.corners[l.corner].district);
      expect(new Set(districts).size).toBe(all.length);
      for (const l of all) for (const q of c.lots) if (q !== l) expect(overlaps(stationGround(l), q)).toBe(false);
      for (const l of branches) expect(policed(c, c.corners[l.corner].district)).toBe(true);
      expect(policed(c, c.corners[book[0].corner].district)).toBe(false);
    }
  });

  it('has a front desk, a cell, an interrogation room and a door out to the cars', () => {
    const s = new Sim(131), l = s.city.lots.find(q => q.mark === 'substation')!, p = planOf(s.city, l.id);
    expect(p.levels.map(v => v.n)).toEqual([0]);
    expect(p.levels[0].rooms.map(r => r.kind)).toEqual(['frontdesk', 'corridor', 'interrogation', 'staff']);
    expect(p.levels[0].openings.some(o => o.type === 'back' && o.v > lotFrame(l).d - 1)).toBe(true);
    const b = buildLevel(s.city, p, p.levels[0], () => false);
    expect(b.people.filter(q => q.role === 'officer').length).toBeGreaterThan(0);
  });

  it('draws more heat where a branch stands', () => {
    const s = new Sim(131), branch = s.city.lots.find(q => q.mark === 'substation')!, d = s.city.corners[branch.corner].district, other = s.city.districts.findIndex((_, i) => !policed(s.city, i));
    s.crime(d, 10); s.crime(other, 10);
    expect(s.state.heat[d]).toBeCloseTo(s.state.heat[other] * POLICING.heat);
  });

  it('join a saved game after what it has already seen built, and stay put', () => {
    const s = new Sim(131), save = JSON.parse(JSON.stringify(s.state));
    delete save.station.small;
    const again = new Sim(save);
    expect(again.city.lots.map(l => [l.id, l.x0, l.z0, l.mark, l.civic])).toEqual(s.city.lots.map(l => [l.id, l.x0, l.z0, l.mark, l.civic]));
    expect(again.state.station).toEqual({ after: 0, small: 0, terminal: 0 });
  });
});
