import { describe, expect, it } from 'vitest';
import { wrapAngle } from '../src/core/rng';
import { SPECS } from '../src/game/carPhysics';
import { Sim } from '../src/sim/sim';
import { DECKS, columnsOf, garagesOf, stallsOf, type Stall } from '../src/world/garage';
import { street } from './street';

const variety = (seed: number) => new Sim(seed, { size: 9, variety: true } as never);
/** How far a car and a box overlap. Cars here stand square to the garage. */
const meets = (a: Stall, x0: number, z0: number, x1: number, z1: number) => a.x + SPECS[a.kind].wide / 2 > x0 && a.x - SPECS[a.kind].wide / 2 < x1 && a.z + SPECS[a.kind].len / 2 > z0 && a.z - SPECS[a.kind].len / 2 < z1;

describe('cars up in a parking garage', () => {
  it('stand on the decks in their spaces, clear of the posts and of each other, in a mix of kinds and colors', () => {
    for (const seed of [1, 7, 21]) {
      const city = variety(seed).city; expect(garagesOf(city).length).toBeGreaterThan(0);
      for (const l of garagesOf(city)) {
        const all = stallsOf(city, l); expect(all.length).toBeGreaterThan(15);
        expect(new Set(all.map(s => s.kind)).size).toBeGreaterThan(4); expect(new Set(all.map(s => s.color % 8)).size).toBeGreaterThan(3);
        for (const s of all) {
          expect([1, 2, 3].map(k => l.y + k * DECKS.high)).toContain(s.y);
          for (const [u, v] of columnsOf(l)) expect(meets(s, l.x + u - 0.28, l.z + v - 0.28, l.x + u + 0.28, l.z + v + 0.28)).toBe(false);
          for (const o of all) if (o !== s && o.y === s.y) expect(meets(s, o.x - SPECS[o.kind].wide / 2, o.z - SPECS[o.kind].len / 2, o.x + SPECS[o.kind].wide / 2, o.z + SPECS[o.kind].len / 2)).toBe(false);
        }
      }
    }
  });
  it('are real cars in the traffic, at deck height, and the same after loading', () => {
    const g = street(1, variety(1)), want = garagesOf(g.city).flatMap(l => stallsOf(g.city, l));
    const up = (list: typeof g.traffic.cars) => list.filter(c => c.y > 1).map(c => [c.kind, c.x, c.y, c.z]);
    expect(up(g.traffic.cars)).toEqual(want.map(s => [s.kind, s.x, s.y, s.z]));
    const again = street(1, new Sim(JSON.parse(JSON.stringify(g.snapshot())))); expect(up(again.traffic.cars)).toEqual(up(g.traffic.cars));
  });
  it('are still up there after loading, when the player left one there', () => {
    const g = street(1, variety(1)), c = g.traffic.cars.find(q => q.y > 4)!;
    Object.assign(c, { stolen: true, open: true }); g.lastCar = c;
    const again = street(1, new Sim(JSON.parse(JSON.stringify(g.snapshot()))));
    expect([again.lastCar!.kind, again.lastCar!.x, again.lastCar!.y, again.lastCar!.z]).toEqual([c.kind, c.x, c.y, c.z]);
  });
  it('can be driven down the ramps from the top deck and out into the street', () => {
    for (const kind of ['sedan', 'van'] as const) {
      const g = street(1, variety(1)), l = garagesOf(g.city)[0], c = g.traffic.park(l.x, l.z - 40, -Math.PI / 2, kind)!;
      g.traffic.cars = [c]; Object.assign(c, { x: l.x - 6, z: l.z - 3.5, y: l.y + 3 * DECKS.high, yaw: -Math.PI / 2, mode: 'player', stolen: true }); g.driving = c;
      const down: [number, number][] = [[12.5, -3.4], [16.3, 1], [16.9, 6.8], [13.5, 10], [-14, 10], [-17, 7], [-15, -1], [-11, -3.5]];
      const path: [number, number][] = [...down, ...down, ...down, [-4, -3.5], [-2.3, -7], [-2.3, -18]];
      let at = 0, frames = 0, low = c.y;
      for (; frames < 60 * 240 && at < path.length; frames++) {
        const [x, z] = path[at], dx = l.x + x - c.x, dz = l.z + z - c.z; if (Math.hypot(dx, dz) < 2.2) { at++; continue; }
        const err = wrapAngle(Math.atan2(-dx, -dz) - c.yaw), v = Math.hypot(c.vx, c.vz);
        g.traffic.drive(c, { gas: v < 3 ? 0.6 : 0, steer: Math.max(-1, Math.min(1, -err * 2.5)), handbrake: false, burnout: false }, 1 / 60);
        // Never a drop through the deck or a jolt up off it: the springs only give a little.
        expect(c.y, `jumped at ${(c.x - l.x).toFixed(1)}, ${(c.z - l.z).toFixed(1)}`).toBeLessThan(low + 0.4); low = Math.min(low, c.y);
      }
      expect([at, path.length], `${kind} stuck at ${(c.x - l.x).toFixed(1)}, ${(c.y - l.y).toFixed(1)}, ${(c.z - l.z).toFixed(1)}`).toEqual([path.length, path.length]);
      expect(c.y).toBeLessThan(0.5); expect(c.z).toBeLessThan(l.z - l.d! / 2); expect(c.damage).toBeLessThan(0.3);
    }
  });
});
