import { describe, expect, it } from 'vitest';
import { generateCity, groundHeight, isWater, SEA } from '../src/world/city';
import { DECK, bore, crossingOf, inBore, inward, outOfTown, type Crossing } from '../src/world/country';
import { MAPS, type MapKind } from '../src/world/terrain';
import { enterCar } from '../src/game/drive';
import { cabFor, doorOf, getIn, setOff, skip } from '../src/game/taxi';
import { comingOut } from '../src/game/tunnel';
import type { Game, Input } from '../src/game/game';
import { way } from '../src/sim/routes';
import { wilds } from '../src/world/wilds';
import { Sim } from '../src/sim/sim';
import { callTaxi } from '../src/sim/taxi';
import { put, street } from './street';

const KINDS = Object.keys(MAPS) as MapKind[];
/** What lies past the edge of each kind of map: hills round two of them, river or sea round the rest. */
const PAST: Record<MapKind, Crossing> = { classic: 'bridge', coast: 'bridge', river: 'bridge', islands: 'bridge', forks: 'tunnel', hills: 'tunnel' };
const still: Input = { x: 0, z: 0, run: false, jump: false, brake: false, up: 0, crouch: false };
const run = (g: Game, seconds: number, i: Input = still, until: () => boolean = () => false) => { for (let t = 0; t < seconds && !until(); t += 1 / 30) g.update(1 / 30, i); };
const town = (map: MapKind, seed = 3) => street(seed, new Sim(seed, { map }));
/** At the wheel on the road that leads out, this far short of the mouth, facing it. */
function atWheel(g: Game, end: 0 | 1, short = 8) {
  const q = comingOut(g, end, -short, -1.9), yaw = q.yaw + Math.PI;
  put(g, q.x, 0, q.z); g.traffic.cars = []; const c = g.traffic.leave(q.x, q.z, yaw, 'sedan'); enterCar(g, c); c.open = true; g.wanted = 0; return c;
}
const away = (g: Game) => outOfTown(g.city, g.player.x);

describe('the way out of town', () => {
  it('is chosen by what map generation put past the edge', () => {
    for (const map of KINDS) for (let seed = 1; seed < 6; seed++) expect(crossingOf(new Sim(seed * 31, { map }).city), map).toBe(PAST[map]);
  });
  it('is worked out again for a saved game, the same as before', () => {
    for (const map of ['coast', 'hills'] as const) { const s = new Sim(5, { map }), back = new Sim(JSON.parse(JSON.stringify(s.state))); expect(crossingOf(back.city)).toBe(PAST[map]); expect(back.city.country).toEqual(s.city.country); }
    // A hill map from before the hills ringed it has sea past its edge.
    expect(crossingOf(generateCity(5, 7, 'hills', false))).toBe('bridge');
  });
  it('is dry all along a bridge, with water on both sides of it', () => {
    const c = new Sim(3, { map: 'classic' }).city;
    for (const end of [0, 1] as const) {
      const s = bore(c, end), [ix, iz] = inward(c.country!.gates[end]), x = (s.x0 + s.x1) / 2, z = (s.z0 + s.z1) / 2;
      expect(Math.max(s.x1 - s.x0, s.z1 - s.z0)).toBeCloseTo(DECK); expect(isWater(c, x, z)).toBe(false); expect(groundHeight(c, x, z)).toBe(0);
      for (const e of [-9, 9]) { const px = x - iz * e, pz = z + ix * e; expect(inBore(c, px, pz)).toBeNull(); expect(groundHeight(c, px, pz), `${end} ${e}`).toBe(SEA); }
    }
  });
  for (const map of ['classic', 'hills'] as const) {
    it(`takes a car there and back by the ${PAST[map]}, and leaves it where it arrives`, () => {
      const g = town(map);
      for (const end of [0, 1] as const) {
        const c = atWheel(g, end), from = g.sim.now(); run(g, 12, { ...still, z: -1 }, () => away(g) !== !!end); 
        expect(away(g), `${map} ${end}`).toBe(!end); expect(g.sim.now() - from).toBeGreaterThan(0.3); expect(g.driving).toBe(c); expect(c.y).toBeCloseTo(0);
        run(g, 2); expect(away(g), 'standing still on arrival').toBe(!end); expect(isWater(g.city, c.x, c.z)).toBe(false);
      }
    });
    it(`takes somebody on foot over or through by the ${PAST[map]}`, () => {
      const g = town(map), q = comingOut(g, 0, 4, 0); put(g, q.x, 0, q.z); g.player.yaw = q.yaw + Math.PI; g.update(1 / 30, still);
      const t = g.targets().find(a => /^Walk (over|through) to/.test(a.label))!; expect(t.label.startsWith(map === 'classic' ? 'Walk over' : 'Walk through')).toBe(true); t.act(); expect(away(g)).toBe(true); run(g, 1); expect(away(g)).toBe(true);
    });
    it(`takes a taxi out to the county and back by the ${PAST[map]}`, () => {
      const g = town(map), q = comingOut(g, 0, -30, 6); put(g, q.x, 0.15, q.z); g.sim.state.dirty = 1000; g.sim.state.hour = 13;
      for (const end of [1, 0] as const) {
        const lot = g.city.lots.find(l => l.biz && !l.slant && outOfTown(g.city, l.x0) === !!end)!;
        callTaxi(g.sim, g.player); run(g, 200, still, () => !!cabFor(g)?.here); getIn(g, cabFor(g)!.car); expect(g.riding).not.toBeNull();
        expect(setOff(g, { ...doorOf(lot), label: 'There' })).toBe(true); run(g, 240, still, () => away(g) === !!end); expect(away(g), `${map} ${end}`).toBe(!!end);
        skip(g); const at = doorOf(lot); expect(Math.hypot(g.riding!.x - at.x, g.riding!.z - at.z)).toBeLessThan(40);
        g.riding = null; g.sim.state.x.taxi.trip = null;
      }
    });
  }
  it('grows nothing in the river beside the county', () => {
    for (const map of KINDS) { const c = new Sim(3, { map }).city; expect(wilds(c).filter(p => isWater(c, p.x, p.z) && p.kind !== 'reed').map(p => [p.kind, p.x, p.z]), map).toEqual([]); }
  });
  it('stands patrol cars behind the barrier on a bridge for as long as the police want the player', () => {
    for (const map of ['classic', 'hills'] as const) {
      const g = town(map), cars = () => g.traffic.decor.filter(c => c.kind === 'police'), had = cars().length; g.wanted = 1; g.unseen = -999; run(g, 0.2);
      const mine = cars().slice(had); expect(mine.length, map).toBe(map === 'classic' ? 6 : 0); for (const c of mine) expect(c.y, 'on the deck').toBe(0);
      for (const c of mine) { const end = outOfTown(g.city, c.x) ? 1 : 0, s = bore(g.city, end), [ix, iz] = inward(g.city.country!.gates[end]); expect((c.x - (ix > 0 ? s.x1 : s.x0)) * ix + (c.z - (iz > 0 ? s.z1 : s.z0)) * iz, 'past where anybody can get').toBeGreaterThan(1); }
      g.wanted = 0; run(g, 0.2); expect(cars().length, map).toBe(had);
    }
  });
  it('takes nobody anywhere while the police want them', () => {
    const g = town('classic'), c = atWheel(g, 0); g.wanted = 1; g.unseen = -999;
    run(g, 8, { ...still, z: -1 }); expect(away(g)).toBe(false); const s = bore(g.city, 0); expect(c.x).toBeGreaterThan(s.x0 - 1); expect(c.x).toBeLessThan(s.x1 + 1); expect(c.z).toBeGreaterThan(s.z0 - 1); expect(c.z).toBeLessThan(s.z1 + 1);
  });
  it('carries vans over either crossing', () => {
    for (const map of KINDS) for (let seed = 1; seed < 8; seed++) {
      const s = new Sim(seed, { map }), c = s.city, [a, b] = c.country!.gates.map(g => c.corners[g.corner]);
      for (const [from, to] of [[a, b], [b, a]]) { const path = way(c, from, to), jump = path.findIndex(p => p[2]); expect(jump, `${map} ${seed}`).toBeGreaterThan(0); for (const [x, z] of [path[jump - 1], path[jump]]) { expect(inBore(c, x, z), `${map} ${seed}`).not.toBeNull(); expect(isWater(c, x, z)).toBe(false); } }
    }
  });
});
