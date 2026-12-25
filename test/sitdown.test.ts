import { describe, expect, it } from 'vitest';
import { ESCAPE, TABLE, beside, seats, expected, sitdownPlay, tableOf } from '../src/game/sitdown';
import type { Game, Target } from '../src/game/game';
import { askTalk, bossOf, moveTalk, outfitOf, type Talk } from '../src/sim/rivals';
import { CLEAR, meetRoom, pickVenue, venueName, venues, type Meet, type Venue } from '../src/sim/sitdown';
import { Sim, type State } from '../src/sim/sim';
import { MAPS, type MapKind } from '../src/world/terrain';
import { CURB, SIDEWALK, blockAt, entryU, lotFrame, lotOf, onLot, shopCentre, openBarn } from '../src/world/city';
import { levelAt, planOf } from '../src/world/interior';
import { pass, put, street } from './street';

const talk = (g: Game, m: Meet): Talk => (g.sim.state.x.rivals.talk = { gang: 1, ...m, at: g.sim.now(), until: g.sim.now() + 7, theirs: null, told: true, met: false });
const tick = (g: Game, n = 2) => { for (let i = 0; i < n; i++) { sitdownPlay.step!(g, 0.5); pass(g); } };
/** Puts the player in the room, or on the grass beside the table, and lets the others turn up. */
function turnUp(g: Game, m: Meet) {
  talk(g, m); sitdownPlay.home!(g);
  if (m.place < 0) put(g, m.x + 6, CURB, m.z); else { const r = meetRoom(g.sim, m.place), [x, z] = lotFrame(g.city.lots[lotOf(m.place)]).at((r.u0 + r.u1) / 2, (r.v0 + r.v1) / 2); put(g, x, CURB, z); }
  tick(g); return tableOf(g);
}
/** Whether somebody can walk from one point to another without leaving the building or going through anything. */
function walkable(g: Game, from: { x: number; z: number }, to: { x: number; z: number }) {
  const S = 0.2, seen = new Set<string>(), todo: [number, number][] = [[0, 0]];
  while (todo.length) {
    const [i, j] = todo.pop()!, k = `${i},${j}`; if (seen.has(k) || Math.abs(i) > 150 || Math.abs(j) > 150) continue; seen.add(k);
    const q = { x: from.x + i * S, z: from.z + j * S }; if (Math.hypot(q.x - to.x, q.z - to.z) < 0.4) return true;
    if ((i || j) && g.walls.resolve({ ...q }, 0.3, CURB)) continue;
    todo.push([i + 1, j], [i - 1, j], [i, j + 1], [i, j - 1]);
  }
  return false;
}

describe('where a sit-down is held', () => {
  const worlds = [1, 23, 7920].flatMap(seed => (Object.keys(MAPS) as MapKind[]).map(map => new Sim(seed, { map })));
  it('is a back room, a warehouse, a park or a square, whatever the city', () => {
    const has = (v: Venue) => worlds.filter(s => venues(s).some(m => m.venue === v)).length;
    // Now and then a city has no shop with a big enough back room to spare, and then they meet in warehouses.
    expect(has('warehouse')).toBe(worlds.length); expect(has('backroom')).toBeGreaterThan(worlds.length * 0.9);
    for (const s of worlds) { const kinds = new Set(venues(s).map(m => m.venue)); expect(kinds.has('park') || kinds.has('plaza')).toBe(true); }
  });
  it('is never a pavement, and never near a door', () => {
    for (const s of worlds) for (const m of venues(s)) {
      if (m.place >= 0) { expect(meetRoom(s, m.place)).toBeTruthy(); continue; }
      const b = blockAt(s.city, m.x, m.z)!; expect(b.kind).toBe('park'); expect(Math.min(m.x - b.x0, b.x1 - m.x, m.z - b.z0, b.z1 - m.z)).toBeGreaterThanOrEqual(CLEAR.edge - 0.01); expect(CLEAR.edge).toBeGreaterThan(SIDEWALK);
      for (const l of s.city.lots) { expect(onLot(l, m.x, m.z)).toBe(false); for (const u of [entryU(l), l.biz ? shopCentre(l) : entryU(l)]) { const [x, z] = lotFrame(l).at(u, 0); expect(Math.hypot(x - m.x, z - m.z)).toBeGreaterThan(CLEAR.building - 0.01); } }
    }
  });
  it('changes from one to the next, and is mostly indoors', () => {
    const s = new Sim(1), n: Record<Venue, number> = { backroom: 0, warehouse: 0, park: 0, plaza: 0 }, places = new Set<string>();
    for (let i = 0; i < 400; i++) { const m = pickVenue(s, s.city.home)!; n[m.venue]++; places.add(`${m.x},${m.z}`); expect(venueName(s, m)).toMatch(/^in the /); }
    expect(places.size).toBeGreaterThan(15); const there = new Set(venues(s).map(m => m.venue)); for (const v of there) expect(n[v], v).toBeGreaterThan(10); expect(n.backroom + n.warehouse).toBeGreaterThan((n.park + n.plaza) * 2);
  });
  it('moves in off the pavement when an older save has one arranged', () => {
    const s = new Sim(1); askTalk(s, 1); const old = JSON.parse(JSON.stringify(s.snapshot())) as State, t = old.x.rivals.talk!, shop = s.state.biz.find(b => b.faction === -1)!.lot;
    old.x.rivals.talk = { gang: t.gang, lot: shop, at: t.at, until: t.until, theirs: null, told: false, met: false } as unknown as Talk; const now = new Sim(old).state.x.rivals.talk!;
    expect(now.venue).toBeTruthy(); expect(now.at).toBe(t.at); expect(Number.isFinite(now.x)).toBe(true);
  });
});

describe('a room that is full', () => {
  it('makes them move the table and wait a while longer', () => {
    const s = new Sim(1); askTalk(s, 1); const t = s.state.x.rivals.talk!, was = { x: t.x, z: t.z }; t.at = s.now(); t.until = s.now() + 1; const m = moveTalk(s)!;
    expect(m.x !== was.x || m.z !== was.z).toBe(true); expect(t.x).toBe(m.x); expect(t.until - s.now()).toBeGreaterThanOrEqual(3);
  });
});

describe('at the table', () => {
  it.each([1, 7920])('every place in city %i has clear floor for it, and a way in', seed => {
    const g = street(seed), all = venues(g.sim); let inside = 0; const full: string[] = [];
    for (const m of all) {
      const t = turnUp(g, m), name = venueName(g.sim, m); if (g.sim.state.x.rivals.talk!.x !== m.x || g.sim.state.x.rivals.talk!.z !== m.z) { full.push(name); continue; } expect(t, name).toBeTruthy();
      const chair = beside(t!, -TABLE.apart, TABLE.chair + 0.65);
      if (m.place < 0) { expect(blockAt(g.city, t!.x, t!.z)!.kind).toBe('park'); continue; }
      inside++; const l = g.city.lots[lotOf(m.place)], f = lotFrame(l), r = meetRoom(g.sim, m.place), hall = planOf(g.city, l.id).levels.find(k => k.n === 0)!.rooms.find(q => q.kind === 'corridor');
      const [ax, az] = f.at(r.u0, r.v0), [bx, bz] = f.at(r.u1, r.v1); expect(t!.x > Math.min(ax, bx) && t!.x < Math.max(ax, bx) && t!.z > Math.min(az, bz) && t!.z < Math.max(az, bz), name).toBe(true);
      const doors = [...g.doors.all.values()].filter(d => d.lot === l.id && levelAt(d.y) === 0 && d.lock && expected(g, d.lock)); expect(doors.length, name).toBeGreaterThan(0);
      for (const d of doors) g.doors.set(d, true, undefined, true);
      // A barn is one open floor with no hall, so there the way in starts just inside its wide doors.
      expect(!!hall, name).toBe(!openBarn(l));
      const [hx, hz] = hall ? f.at(hall.u0 + 1.2, (hall.v0 + hall.v1) / 2) : f.at(f.w / 2, 1.2); expect(walkable(g, { x: hx, z: hz }, chair), name).toBe(true);
      for (const d of doors) g.doors.set(d, false, undefined, true);
    }
    // The odd one has a rack right inside its door, and then they move the table.
    expect(full.length, full.join()).toBeLessThanOrEqual(2); expect(inside).toBeGreaterThan(20);
  }, 120000);
  const g = street(7920), s = g.sim, near = (x: number, z: number, d: number) => Math.hypot(x - g.player.x, z - g.player.z) < d, targets = () => { const out: Target[] = []; sitdownPlay.targets!(g, near, out); return out; };
  for (const venue of ['backroom', 'park'] as Venue[]) it(`the boss sits with a place free for the player (${venue})`, () => {
    const m = venues(s).find(q => q.venue === venue)!, t = turnUp(g, m)!, boss = g.crowd.list.find(a => a.role === 'boss' && a.kept === 'talk')!;
    expect(boss.person!.id).toBe(bossOf(outfitOf(s, 1))!.who); expect(boss.seat).toBeGreaterThan(0); expect(g.crowd.list.filter(a => a.kept === 'talk')).toHaveLength(2);
    const chair = beside(t, ...seats(t).you), stood = { ...beside(t, -TABLE.apart, TABLE.chair + 0.8), y: t.y }; Object.assign(g.player, stood);
    let talked: unknown = null; (g as unknown as { hooks: object }).hooks = { ...{}, talk: (a: unknown) => { talked = a; }, toast() {}, sfx() {} }; targets()[0].act();
    expect(talked).toBe(boss); expect(Math.hypot(g.player.x - chair.x, g.player.z - chair.z)).toBeLessThan(0.01); expect(-Math.sin(g.player.yaw) * (boss.x - chair.x) - Math.cos(g.player.yaw) * (boss.z - chair.z)).toBeGreaterThan(0.7); if (m.place < 0) expect(Math.hypot(boss.x - chair.x, boss.z - chair.z)).toBeLessThan(1);
    // Getting up puts the player back where they stood.
    sitdownPlay.step!(g, 0.01); expect(Math.hypot(g.player.x - stood.x, g.player.z - stood.z)).toBeLessThan(0.01);
    // The table stays until the player has gone, and then nothing is left in the way.
    s.state.x.rivals.talk = null; tick(g); expect(tableOf(g)).toBeTruthy(); expect(targets()).toHaveLength(0); g.player.x += 40; g.interiors.update(g.player); tick(g); expect(tableOf(g)).toBeNull(); expect(g.crowd.list.some(a => a.kept === 'talk')).toBe(false); if (m.place < 0) expect(g.walls.resolve({ x: t.x, z: t.z }, 0.3, CURB)).toBe(false);
  });
});

describe('when it comes to blows', () => {
  for (const venue of ['backroom', 'warehouse', 'park'] as Venue[]) it(`a badly hurt boss runs to their car and drives off (${venue})`, () => {
    const g = street(7920), s = g.sim, m = venues(s).find(q => q.venue === venue)!; turnUp(g, m);
    const boss = g.crowd.list.find(a => a.role === 'boss')!, full = boss.hp, cars = g.traffic.cars.length, step = () => { sitdownPlay.step!(g, 1 / 30); pass(g); };
    s.state.health = 1e6; g.crowd.hurt(boss, 5, true); step(); expect(boss.kept).toBe('bolt'); expect(boss.mode).toBe('fight');
    // Stepping well back from the table no longer makes them vanish.
    g.player.x += 20; for (let i = 0; i < 60; i++) step(); expect(g.crowd.list).toContain(boss);
    g.crowd.hurt(boss, full * (1 - ESCAPE.hurt), true); g.player.x -= 20;
    let driving = null as null | (typeof g.traffic.cars)[number];
    for (let i = 0; i < 30 * ESCAPE.most && g.crowd.list.includes(boss); i++) { step(); driving = g.traffic.cars.find(c => c.mode === 'route') ?? driving; }
    expect(g.crowd.list, `stuck at ${boss.x}, ${boss.z}`).not.toContain(boss); expect(driving).toBeTruthy(); expect(g.traffic.cars.length).toBe(cars);
    g.player.x += 200; tick(g); expect(g.crowd.list.some(a => a.kept === 'bolt')).toBe(false); expect(g.traffic.cars).not.toContain(driving);
  }, 60000);
});

describe('when they have walked out on the talk', () => {
  it('a boss attacked on the way out still gets to the car', () => {
    const g = street(7920), s = g.sim, m = venues(s).find(q => q.venue === 'park')!; turnUp(g, m);
    const boss = g.crowd.list.find(a => a.role === 'boss')!, step = () => { sitdownPlay.step!(g, 1 / 30); pass(g); };
    s.state.health = 1e6; s.state.x.rivals.talk = null; g.crowd.hurt(boss, boss.hp * (1 - ESCAPE.hurt) + 1, true);
    for (let i = 0; i < 30 * ESCAPE.most && g.crowd.list.includes(boss); i++) step();
    expect(g.crowd.list).not.toContain(boss); expect(g.traffic.cars.some(c => c.mode === 'route')).toBe(true);
  }, 60000);
});
