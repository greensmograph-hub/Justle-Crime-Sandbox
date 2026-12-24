import { cornersBy } from '../src/world/country';
import { describe, expect, it } from 'vitest';
import { arm } from '../src/game/actors';
import type { Game, Input } from '../src/game/game';
import { GUARD } from '../src/game/guards';
import { drivingLine, RAID } from '../src/game/raid';
import { CHECKS } from '../src/tour/checks';
import { setScene, tourSim } from '../src/tour/run';
import { lotOf, lotPoint } from '../src/world/city';
import { MAPS, type MapKind } from '../src/world/terrain';
import { street } from './street';
import { Sim } from '../src/sim/sim';

const still: Input = { x: 0, z: 0, run: false, jump: false, brake: false, up: 0, crouch: false };
const scene = (id: string) => { const go = CHECKS.find(c => c.id === id)!.go!, g = street(0, tourSim(go)); setScene(g, go); return g; };
const run = (g: Game, seconds: number, each?: () => void) => { for (let t = 0; t < seconds; t += 1 / 30) { g.update(1 / 30, still); each?.(); } };
const goons = (g: Game) => g.crowd.list.filter(a => a.kind === 'goon' && !a.raider);
const calm = (g: Game) => goons(g).every(a => a.mode !== 'fight');

describe('lookouts', () => {
  it('leave somebody with empty hands alone', () => {
    const g = scene('guard-threats'); run(g, 5); expect(calm(g)).toBe(true);
  });
  it('go for a weapon close by, after a moment', () => {
    const g = scene('guard-threats'); run(g, 1); g.weapon = 1; run(g, GUARD.notice / 2); expect(calm(g)).toBe(true); run(g, 0.6); expect(calm(g)).toBe(false);
  });
  it('are called in when the shopkeeper is upset', () => {
    const g = scene('guard-threats'); run(g, 1);
    const b = g.sim.bizAt(goons(g)[0].home)!; g.sim.state.people[b.owner].rel -= GUARD.upset + 4; run(g, 0.2); expect(calm(g)).toBe(false);
  });
  it('walk over and then shove somebody who hangs about, and go back when they leave', () => {
    const g = scene('loiter'), mine = goons(g), door = lotPoint(g.city.lots[lotOf(goons(g)[0].home)], -1), posts = mine.map(a => [a.x, a.z]);
    Object.assign(g.player, { x: door.x, z: door.z });
    const said: string[] = []; (g as unknown as { hooks: unknown }).hooks = new Proxy({}, { get: (_, k) => (k === 'toast' ? (t: string) => { said.push(t); } : () => {}) });
    run(g, GUARD.ask + 8); expect(said.some(t => t.startsWith('A lookout'))).toBe(true);
    run(g, GUARD.push); expect(said.some(t => t.includes('shoves you'))).toBe(true); expect(calm(g)).toBe(true);
    Object.assign(g.player, { x: door.x + 30, z: door.z + 30 }); run(g, 30);
    mine.forEach((a, i) => expect(Math.hypot(a.x - posts[i][0], a.z - posts[i][1])).toBeLessThan(0.7));
  });
  it('arm themselves with fists, bats and now and then a pistol', () => {
    const g = scene('fighting'), count: Record<string, number> = { '': 0, bat: 0, pistol: 0 };
    for (let i = 0; i < 100; i++) { const a = {} as ReturnType<typeof goons>[number]; arm(a, (i + 0.5) / 100); count[a.fists ? '' : (a.arms as 'bat' | 'pistol')]++; }
    expect(count.pistol).toBeLessThan(count.bat); expect(count.bat).toBeLessThan(count['']);
    const a = goons(g)[0]; g.crowd.hurt(a, 5, true); run(g, 0.1);
    for (const q of goons(g)) { expect(!!q.arms || !!q.fists).toBe(true); expect(!!q.holds).toBe(!!q.arms); }
  });
});

describe('a raid by car', () => {
  it('drives up, gets everybody out, and is beaten when they fall', () => {
    const g = scene('raid'); g.sim.state.health = 1e6; run(g, 0.2);
    const v = g.convoy!; expect(v.phase).toBe('drive'); expect(Math.hypot(v.car.x - g.player.x, v.car.z - g.player.z)).toBeGreaterThan(25);
    run(g, 20); expect(v.phase).toBe('fight'); expect(v.crew.length).toBe(v.size);
    for (const a of v.crew) g.crowd.hurt(a, 500, true);
    run(g, 0.2); expect(g.sim.state.raid).toBeNull();
  });
  it('lets the last one run back and drive off', () => {
    const g = scene('raid'); g.sim.state.health = 1e6; run(g, 20); const v = g.convoy!;
    for (const a of v.crew.slice(1)) g.crowd.hurt(a, 500, false);
    run(g, 0.1); expect(g.sim.state.raid).toBeNull(); expect(v.phase).toBe('back');
    run(g, 25); expect(g.crowd.list).not.toContain(v.crew[0]); expect(v.phase === 'gone' || g.convoy === null).toBe(true);
  });
  it('goes against you if you walk away, and sets off again after a load', () => {
    const g = scene('raid'); run(g, 1); const saved = new Sim(JSON.parse(JSON.stringify(g.snapshot()))), again = street(0, saved);
    expect(saved.state.raid?.active).toBe(true); run(again, 0.2); expect(again.convoy?.phase).toBe('drive');
    Object.assign(g.player, { x: g.player.x + RAID.away + 40 }); run(g, 0.2); expect(g.sim.state.raid).toBeNull();
  });
  it.each(Object.keys(MAPS) as MapKind[])('reaches shops by the streets on the %s map', map => {
    const sim = new Sim(3, { map }), g = street(0, sim), wet = (q: { x: number; z: number }) => g.city.water.some(s => q.x > s.x0 && q.x < s.x1 && q.z > s.z0 && q.z < s.z1);
    const onBridge = (q: { x: number; z: number }) => g.city.bridges.some(([i, j]) => { const a = g.city.corners[i], b = g.city.corners[j], dx = b.x - a.x, dz = b.z - a.z, t = Math.max(0, Math.min(1, ((q.x - a.x) * dx + (q.z - a.z) * dz) / (dx * dx + dz * dz))); return Math.hypot(q.x - a.x - dx * t, q.z - a.z - dz * t) < 7; });
    const shops = sim.state.biz.filter(b => b.lot < 1000).filter((_, i) => i % 7 === 0);
    for (const b of shops) {
      const to = lotPoint(g.city.lots[b.lot], -4), from = cornersBy(g.city, to.x).reduce((a, c) => (Math.hypot(c.x - to.x, c.z - to.z) > Math.hypot(a.x - to.x, a.z - to.z) ? c : a));
      const path = drivingLine(g.city, from, to), c = g.traffic.leave(path[0].x, path[0].z, 0, 'sedan'); g.traffic.cars = [c]; Object.assign(c, { x: path[0].x, z: path[0].z }); g.player.x = g.player.z = -999; g.crowd.list = [];
      g.traffic.send(c, path); let t = 0; const bad: string[] = [];
      while (c.mode === 'route' && t < 200) { g.traffic.update(1 / 30); t += 1 / 30; if (wet(c) && !onBridge(c) && !bad.length) bad.push(`${c.x.toFixed(0)},${c.z.toFixed(0)}`); }
      expect(bad).toEqual([]); expect(c.mode).toBe('parked'); expect(Math.hypot(c.x - to.x, c.z - to.z)).toBeLessThan(50);
    }
  });
});
