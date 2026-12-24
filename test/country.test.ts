import { describe, expect, it } from 'vitest';
import { CURB, SEA, generateCity, groundHeight, houseOf, isWater, lotFrame, lotPoint, onLot, shedOf } from '../src/world/city';
import { BORE, bore, cornersBy, inBore, outOfTown, roadsAt } from '../src/world/country';
import { MAPS, type MapKind } from '../src/world/terrain';
import { route } from '../src/game/route';
import { way } from '../src/sim/routes';
import { comingOut, through, tunnelPlay } from '../src/game/tunnel';
import { street } from './street';
import { Sim } from '../src/sim/sim';
import { TAXI, callTaxi, fareFor, taxis } from '../src/sim/taxi';

const KINDS = Object.keys(MAPS) as MapKind[], SIZES = [6, 7, 9];
const make = (seed: number, size = 7, map: MapKind = 'classic') => generateCity(seed, size, map, true, true, 'metro', null, true, true, true);
const hits = (a: { x0: number; x1: number; z0: number; z1: number }, b: typeof a) => a.x0 < b.x1 - 0.01 && a.x1 > b.x0 + 0.01 && a.z0 < b.z1 - 0.01 && a.z1 > b.z0 + 0.01;

describe('the county', () => {
  it('leaves the city of an older save exactly as it was', () => {
    const a = generateCity(5, 7, undefined, true, true, undefined, undefined, true, true), b = generateCity(5, 7, undefined, true, true, undefined, undefined, true, true, false);
    expect(b).toEqual(a); expect(a.country).toBeUndefined();
  });
  it('has a dry way in from every kind of map, and nothing on top of anything else', () => {
    for (const map of KINDS) for (const size of SIZES) for (let seed = 1; seed < 6; seed++) {
      const c = make(seed * 77, size, map), far = c.country!, mine = c.lots.filter(l => outOfTown(c, l.x0)), tag = `${map} ${size} ${seed}`;
      expect(c.lots.length, tag).toBeLessThan(1000); expect(mine.length, tag).toBeGreaterThan(20);
      expect(mine.filter(l => l.barn).every(l => shedOf(l) !== null), tag).toBe(true); expect(mine.some(l => houseOf(l)), tag).toBe(true);
      expect(['gas', 'bar', 'corner', 'garden', 'garage'].every(k => mine.some(l => l.biz === k)), tag).toBe(true);
      mine.forEach((l, i) => { for (const o of mine.slice(i + 1)) expect(hits(l, o), `${tag}: ${l.id} and ${o.id}`).toBe(false); });
      for (const g of [0, 1] as const) {
        const s = bore(c, g), gate = c.corners[far.gates[g].corner], x = (s.x0 + s.x1) / 2, z = (s.z0 + s.z1) / 2;
        expect(inBore(c, x, z), tag).toBe(g); expect(isWater(c, x, z), tag).toBe(false); expect(groundHeight(c, gate.x, gate.z), tag).toBe(0); expect(Math.min(Math.abs(gate.x - x), Math.abs(gate.z - z)), tag).toBeLessThan(0.01);
        expect(c.lots.some(l => hits(l, bore(c, g, BORE, 15, -10))), tag).toBe(false);
      }
      for (const l of mine) { const p = lotPoint(l, 1); expect(isWater(c, p.x, p.z), tag).toBe(false); }
      const at = c.blocks.find(b => b.kind === 'lake')!; expect(groundHeight(c, (at.x0 + at.x1) / 2, (at.z0 + at.z1) / 2 + 8), tag).toBe(SEA); expect(groundHeight(c, (far.jetty.x0 + far.jetty.x1) / 2, far.jetty.z1 - 1), tag).toBe(CURB);
    }
  });
  it('takes the suburbs out of town, except for somebody who comes from one', () => {
    const kinds = (from?: string) => { const c = generateCity(3, 7, undefined, true, true, undefined, from as never, true, true, true); return cornersBy(c, 0).map(q => c.districts[q.district].kind); };
    expect(kinds('rowhouse')).not.toContain('suburb'); expect(kinds('suburb')).toContain('suburb');
  });
  it('is reached by road, and its corners belong to nobody', () => {
    const c = make(11), far = c.country!, home = lotPoint(c.lots[c.home], -2), farm = c.lots.find(l => l.barn)!, way = route(c, home, lotPoint(farm, -2));
    const [a, b] = far.gates.map(g => c.corners[g.corner]); const i = way.findIndex(p => p.x === a.x && p.z === a.z); expect(i).toBeGreaterThan(-1); expect(way[i + 1]).toEqual({ x: b.x, z: b.z });
    for (const q of c.corners) if (q.roads) { expect(q.adj).toEqual([]); expect(roadsAt(q).length).toBeGreaterThan(1); }
  });
  it('survives a save, and starts with no gangs in it', () => {
    const sim = new Sim(21), far = sim.city.country!; expect(far).toBeTruthy();
    for (const b of sim.state.biz) if (b.faction > 0) expect(outOfTown(sim.city, sim.lot(b).x0)).toBe(false);
    for (const o of sim.state.x.rivals.outfits) expect(outOfTown(sim.city, sim.city.lots[o.lair % 1000].x0)).toBe(false);
    for (const c of sim.state.x.rivals.crews) expect(sim.city.corners[c.corner].roads).toBeUndefined();
    const back = new Sim(JSON.parse(JSON.stringify(sim.state))); expect(back.city.country).toEqual(far); for (let d = 0; d < 6; d++) sim.advance(24);
  });
  it('can be walked and driven to through the tunnel, unless the police have shut it', () => {
    const g = street(12), at = comingOut(g, 0, 5), from = g.sim.now(); Object.assign(g.player, at, { y: 0 });
    g.wanted = 1; expect(through(g, 0)).toBe(false); expect(outOfTown(g.city, g.player.x)).toBe(false); g.wanted = 0;
    expect(through(g, 0)).toBe(true); expect(outOfTown(g.city, g.player.x)).toBe(true); expect(g.sim.now() - from).toBeCloseTo(1.5, 1);
    expect(g.corner().district).toBe(g.city.country!.district); for (const c of g.traffic.cars) if (c.mode === 'traffic') expect(outOfTown(g.city, c.x)).toBe(true);
    const c = g.traffic.cars.find(q => q.mode === 'traffic')!; g.traffic.resettle(); g.traffic.cars.push(c); c.mode = 'player'; g.driving = c; Object.assign(c, comingOut(g, 1, 9)); tunnelPlay.step!(g, 0.1);
    if (outOfTown(g.city, c.x)) through(g, 1); expect(outOfTown(g.city, c.x)).toBe(false); expect(g.player.x).toBeCloseTo(c.x);
  });
  it('has people on both sides who live where they work', () => {
    const sim = new Sim(8); for (const b of sim.state.biz) for (const p of sim.state.people) if (p.lot === b.lot && p.job === 'owner') expect(p.id).toBeGreaterThan(-1);
    expect(sim.state.people.some(p => outOfTown(sim.city, lotFrame(sim.city.lots[p.lot % 1000]).at(0, 0)[0]))).toBe(true);
  });
});

describe('taxis and the county', () => {
  it('charges for the tunnel on top of the streets, more late at night', () => {
    expect(fareFor(400, false, true)).toBe(fareFor(400, false) + TAXI.tunnel);
    expect(fareFor(400, true, true)).toBe(Math.round((TAXI.start + 400 / TAXI.per + TAXI.tunnel) * TAXI.late));
  });
  it('takes longer to send one out to the county than round town', () => {
    const wait = (x: (s: Sim) => number) => { const s = new Sim(9); callTaxi(s, { x: x(s), z: 0 }); return taxis(s).call!.due - s.now(); };
    expect(wait(s => s.city.country!.roadX[1]) - wait(s => s.city.roadX[1])).toBeCloseTo(TAXI.away);
  });
});

describe('crew vans and the county', () => {
  it('go by the tunnel mouths, both ways, and never cross a building', () => {
    for (let seed = 1; seed <= 60; seed++) {
      const s = new Sim(seed), c = s.city, gates = c.country!.gates, home = c.corners[c.lots[c.home].corner], far = c.corners[gates[1].corner];
      for (const [a, b] of [[home, far], [far, home]]) {
        const path = way(c, a, b); let at = { x: a.x, z: a.z }, jumps = 0;
        for (const [x, z, through] of path) {
          if (through) { jumps++; expect(inBore(c, at.x, at.z), `${seed}`).not.toBeNull(); expect(inBore(c, x, z), `${seed}`).toBe(1 - inBore(c, at.x, at.z)!); }
          else for (let t = 0, long = Math.hypot(x - at.x, z - at.z); t <= long; t++) {
            const px = at.x + ((x - at.x) * t) / (long || 1), pz = at.z + ((z - at.z) * t) / (long || 1);
            expect(c.lots.find(l => onLot(l, px, pz))?.id, `seed ${seed} at ${Math.round(px)}, ${Math.round(pz)}`).toBeUndefined();
          }
          at = { x, z };
        }
        expect(jumps, `${seed}`).toBe(1);
      }
    }
  });
});

describe('a van on a round out of town', () => {
  it('goes in at the town mouth and comes out at the county one', () => {
    const s = new Sim(3), c = s.city, gates = c.country!.gates, path = way(c, c.corners[gates[0].corner], c.corners[gates[1].corner]);
    expect(path.map(p => !!p[2])).toEqual([false, false, true, false, false]);
  });
});
