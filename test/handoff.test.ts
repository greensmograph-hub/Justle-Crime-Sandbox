import { describe, expect, it } from 'vitest';
import { LEAVE, expected, sitdownPlay, tableOf } from '../src/game/sitdown';
import { deliveriesPlay } from '../src/game/deliveries';
import type { Game, Target } from '../src/game/game';
import { handover, owedTo, propose, shortOf, tableOf as barterTable, blank } from '../src/sim/barter';
import { yardBy } from '../src/sim/handoff';
import { bossOf, outfitOf } from '../src/sim/rivals';
import { meetRoom, venues } from '../src/sim/sitdown';
import { Sim } from '../src/sim/sim';
import { MAPS, type MapKind } from '../src/world/terrain';
import { CURB, SIDEWALK, lotFrame, lotOf } from '../src/world/city';
import { pass, put, street } from './street';

/** Whether somebody can walk from a spot out to the pavement round its block without going through anything. */
function out(g: Game, from: { x: number; z: number }, lot: number) {
  const b = g.city.blocks[g.city.lots[lot].block], S = 0.25, seen = new Set<number>(), todo: [number, number][] = [[0, 0]];
  while (todo.length) {
    const [i, j] = todo.pop()!, k = i * 4096 + j; if (seen.has(k)) continue; seen.add(k);
    const q = { x: from.x + i * S, z: from.z + j * S }; if (q.x < b.x0 + SIDEWALK - 0.5 || q.x > b.x1 - SIDEWALK + 0.5 || q.z < b.z0 + SIDEWALK - 0.5 || q.z > b.z1 - SIDEWALK + 0.5) return true;
    if ((i || j) && g.walls.resolve({ ...q }, 0.3, CURB)) continue;
    todo.push([i + 1, j], [i - 1, j], [i, j + 1], [i, j - 1]);
  }
  return false;
}

describe('where goods change hands with a gang', () => {
  it('is behind a building near their shops, never the front, and can be walked to', () => {
    for (const seed of [1, 23, 7920]) for (const map of Object.keys(MAPS) as MapKind[]) {
      const s = new Sim(seed, { map }), g = street(seed, s);
      for (const gang of [1, 2, 3, 4] as const) {
        const lot = handover(s, gang), y = yardBy(s.city, lot), l = s.city.lots[lot], f = lotFrame(l);
        expect(y.lot, `${seed} ${map}`).toBe(lot);
        expect((y.x - f.at(0, f.d)[0]) * f.nx + (y.z - f.at(0, f.d)[1]) * f.nz).toBeGreaterThan(0);
        expect(g.walls.resolve({ x: y.x, z: y.z }, 0.3, CURB), `${seed} ${map} ${lot}`).toBeFalsy();
        expect(out(g, y, lot), `${seed} ${map} ${lot}`).toBe(true);
      }
    }
  }, 120_000);
  it('has somebody of theirs waiting with a car, who takes what is owed', () => {
    const s = new Sim(1), g = street(1, s), lot = handover(s, 1), y = yardBy(s.city, lot), k = shortOf(s, 1)[0];
    s.state.x.barter.owed.push({ gang: 1, goods: { [k]: 4 }, lot, due: s.now() + 12, by: s.now() + 36, warned: false, worth: 500 }); s.state.bag[k] = 4;
    put(g, y.x + 1, CURB, y.z); deliveriesPlay.step!(g, 1);
    const men = g.crowd.list.filter(a => a.kept === 'hand1'); expect(men).toHaveLength(2); expect(g.traffic.cars.some(c => Math.hypot(c.x - y.car.x, c.z - y.car.z) < 1)).toBe(true);
    const found: Target[] = []; Object.assign(g.player, { x: men[0].x + 0.8, z: men[0].z }); deliveriesPlay.targets!(g, () => true, found); expect(found).toHaveLength(1); found[0].act();
    expect(owedTo(s, 1)).toBeUndefined();
    // They stay while the player is about, and are gone once nobody is looking.
    deliveriesPlay.step!(g, 1); expect(g.crowd.list.filter(a => a.kept === 'hand1')).toHaveLength(2); g.player.x += 200; deliveriesPlay.step!(g, 1); expect(g.crowd.list.some(a => a.kept === 'hand1')).toBe(false);
  });
});

describe('a deal that is done', () => {
  it('is final: the boss gets up and walks out, and the player can leave too', () => {
    const s = new Sim(1), g = street(1, s), m = venues(s).find(v => v.venue === 'warehouse')!;
    s.state.x.rivals.talk = { gang: 1, ...m, at: s.now(), until: s.now() + 7, theirs: null, told: true, met: true };
    const r = meetRoom(s, m.place), [x, z] = lotFrame(s.city.lots[lotOf(m.place)]).at((r.u0 + r.u1) / 2, (r.v0 + r.v1) / 2); put(g, x, CURB, z);
    const step = (dt = 1 / 30) => { sitdownPlay.step!(g, dt); pass(g, dt); };
    step(0.5); const boss = g.crowd.list.find(a => a.role === 'boss')!; expect(tableOf(g)).toBeTruthy(); expect(boss.person!.id).toBe(bossOf(outfitOf(s, 1))!.who);
    s.state.dirty = 5000; barterTable(s, 1).offer = { ...blank(), give: { ...blank().give, cash: 1000 } };
    expect(propose(s, 1).ok).toBe(true); expect(s.state.x.rivals.talk).toBeNull(); expect(propose(s, 1).ok).toBe(false);
    const from = { x: boss.x, z: boss.z }; for (let i = 0; i < 30 * LEAVE.most && g.crowd.list.includes(boss); i++) step();
    expect(g.crowd.list.includes(boss)).toBe(false); expect(Math.hypot(boss.x - from.x, boss.z - from.z)).toBeGreaterThan(3);
    expect(expected(g, { id: 'x', kind: 'stock', place: m.place } as never) || expected(g, { id: 'x', kind: 'unit', place: m.place } as never)).toBe(true);
    put(g, x + 100, CURB, z); step(1); step(1); expect(expected(g, { id: 'x', kind: 'unit', place: m.place } as never)).toBe(false);
  });
});
