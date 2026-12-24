import { describe, expect, it } from 'vitest';
import { atPost, hallPlay } from '../src/game/hall';
import { isLocked } from '../src/game/locks';
import { startVisit, armoryClock, smugglingPlay } from '../src/game/smuggling';
import { SMUGGLING } from '../src/sim/data';
import { HALL, barrel, bringIn, buyer, canVouch, hallPrice, hallShut, introducers, roomFor, sellBarrels } from '../src/sim/hall';
import { isHideout } from '../src/sim/rivals';
import { Sim, type State } from '../src/sim/sim';
import { contact, doorstep, workplace } from '../src/sim/smuggling';
import { LEGACY } from '../src/sim/story';
import { lotFrame, lotOf } from '../src/world/city';
import { mainRoom, placeLevel, placeY, planOf, roomsOf, unitOf } from '../src/world/interior';
import { VIAS, landingOf } from '../src/world/landings';
import { pass, put, street } from './street';

const SEEDS = Array.from({ length: 25 }, (_, i) => i * 7919 + 1), HERE = { car: true };
const vouched = (seed: number) => { const s = new Sim(seed); s.state.x.hall.vouched = true; return s; };
const load = (s: Sim, k: 'topshelf' | 'whisky' | 'weed', n: number) => { s.state.trunk = [{ item: k, furn: null, n }]; };

describe('the hall and the freight office', () => {
  it('have a room of their own close by in every city, that nobody else can have', () => {
    for (const seed of SEEDS) {
      const s = new Sim(seed); s.state.bank = 1e6;
      for (const via of VIAS) {
        const place = roomFor(s, via), u = unitOf(s.city, place)!, q = landingOf(s.city, via).contact, d = doorstep(s, contact(s, via));
        expect(['warehouse', 'office'], `${seed} ${via}`).toContain(u.kind); expect(Math.hypot(d.x - q.x, d.z - q.z), `${seed} ${via}`).toBeLessThan(170); expect(u.level).toBeGreaterThanOrEqual(0); expect(u.level).toBeLessThan(3);
        expect(isHideout(s, place)).toBe(true); expect(s.buyFlat(place).ok).toBe(false);
      }
      expect(roomFor(s, 'rail')).not.toBe(roomFor(s, 'sea')); expect(introducers(s).length).toBe(HALL.friends + 1); expect(workplace(s, buyer(s))).toBe("the longshoremen's hall");
    }
  }, 60000);
  it('give the hall a building of its own: a big warehouse with an office off it', () => {
    let moved = 0;
    for (const seed of SEEDS) {
      const s = new Sim(seed), lot = s.state.x.hall.lot; if (lot < 0) continue; moved++;
      const place = roomFor(s, 'sea'), rooms = roomsOf(s.city, place), main = mainRoom(s.city, place), plan = planOf(s.city, lot);
      expect(lotOf(place), `${seed}`).toBe(lot); expect(buyer(s).lot).toBe(lot); expect(rooms.map(r => r.kind).sort()).toEqual(['breakroom', 'office', 'warehouse']);
      expect((main.u1 - main.u0) * (main.v1 - main.v0), `${seed}`).toBeGreaterThan(60);
      // No shared corridor or wall runs through it: no two rooms on the floor overlap.
      const ground = plan.levels.find(l => l.n === 0)!.rooms;
      for (const [i, a] of ground.entries()) for (const b of ground.slice(i + 1)) expect(a.u0 < b.u1 - 0.01 && a.u1 > b.u0 + 0.01 && a.v0 < b.v1 - 0.01 && a.v1 > b.v0 + 0.01, `${seed} ${a.kind} over ${b.kind}`).toBe(false);
      // Nothing is left under the high roof, and nobody else has a place down there.
      if (main.high) expect(plan.levels.find(l => l.n === 1)!.rooms.map(r => r.kind).sort()).toEqual(['corridor', 'stairs']);
      expect([...plan.units.values()].filter(u => u.level === 0).map(u => u.place)).toEqual([place]);
    }
    expect(moved).toBeGreaterThan(SEEDS.length * 0.9);
  }, 60000);
  it('moves the hall of an earlier save into its building, with everything done there', () => {
    const s = new Sim(7), x = s.state.x.hall; x.vouched = true; x.room = 2;
    const old = JSON.parse(JSON.stringify(s.snapshot())) as State; delete (old.x.hall as Partial<State['x']['hall']>).lot; old.x.hall.rooms.sea = 12345; old.people[x.who].lot = 3;
    const t = new Sim(old); expect(t.state.x.hall).toMatchObject({ lot: x.lot, who: x.who, vouched: true, room: 2, rooms: x.rooms }); expect(buyer(t).lot).toBe(x.lot);
    const again = new Sim(JSON.parse(JSON.stringify(t.snapshot()))); expect(roomFor(again, 'sea')).toBe(roomFor(s, 'sea')); expect(roomsOf(again.city, roomFor(again, 'sea')).length).toBe(3);
  });
  it('are added to an old save without touching what the player has there', () => {
    const s = new Sim(7), old = JSON.parse(JSON.stringify(s.snapshot())) as State, was = roomFor(s, 'sea'), who = VIAS.map(v => contact(s, v).id), id = buyer(s).id;
    old.people = old.people.filter(p => p.id !== id); for (const p of old.people) p.links = p.links.filter(l => l.id !== id); delete (old.x as Partial<State['x']>).hall;
    const t = new Sim(JSON.parse(JSON.stringify(old))); expect(VIAS.map(v => contact(t, v).id)).toEqual(who); expect(roomFor(t, 'sea')).toBe(was); expect(buyer(t).last).toBe(buyer(s).last);
    // The nearest one is already the player's: the hall goes elsewhere, and stays there from then on.
    const mine = JSON.parse(JSON.stringify(old)) as State; mine.biz.push({ ...JSON.parse(JSON.stringify(s.home())), lot: was }); const m = new Sim(mine), at = roomFor(m, 'sea'); expect(at).not.toBe(was); expect(m.bizAt(at)).toBeUndefined();
    const again = new Sim(JSON.parse(JSON.stringify(m.snapshot()))); expect(roomFor(again, 'sea')).toBe(at); expect(again.state.people.length).toBe(m.state.people.length);
  });
  it('buys nothing before somebody introduces the player', () => {
    const s = new Sim(3), p = buyer(s), dock = contact(s, 'sea'), friend = introducers(s).find(q => q !== dock)!; load(s, 'topshelf', 16); p.rel = 40;
    expect(sellBarrels(s, 'topshelf', 1, HERE).ok).toBe(false); expect(s.introductions(friend)).toContain(p); friend.favors = 1; expect(s.introduce(friend, p).ok).toBe(true); expect(hallShut(s)).toBe(''); expect(sellBarrels(s, 'topshelf', 1, HERE).ok).toBe(true);
    const t = new Sim(3); expect(canVouch(t, contact(t, 'sea'))).toBe(false); t.state.x.smuggling.open.sea = true; expect(bringIn(t, contact(t, 'sea')).ok).toBe(true); expect(t.state.x.hall.vouched).toBe(true); expect(canVouch(t, contact(t, 'sea'))).toBe(false);
  });
  it('takes only the best, in full barrels, while there is room', () => {
    const s = vouched(4), n = barrel('topshelf'); load(s, 'weed', 64); expect(sellBarrels(s, 'weed', 1, HERE).ok).toBe(false); load(s, 'topshelf', n - 1); expect(sellBarrels(s, 'topshelf', 1, HERE).ok).toBe(false);
    load(s, 'topshelf', n * 6 + 3); const cash = s.state.dirty, each = hallPrice(s, 'topshelf'); expect(sellBarrels(s, 'topshelf', 9, HERE).ok).toBe(true); expect(s.state.dirty).toBe(cash + each * n * HALL.room); expect(s.state.trunk[0].n).toBe(n * 2 + 3);
    expect(sellBarrels(s, 'topshelf', 1, HERE).ok).toBe(false); s.advance(24); expect(s.state.x.hall.room).toBe(HALL.drinks); s.advance(24 * 9); expect(s.state.x.hall.room).toBe(HALL.room);
  });
  it('sends a driver from a rack, for the usual fare', () => {
    const s = vouched(5), b = s.home(); b.store.whisky = 30; const cash = s.state.dirty; expect(sellBarrels(s, 'whisky', 2, { from: b }).ok).toBe(true); expect(b.store.whisky).toBe(30 - 2 * barrel('whisky')); expect(s.state.dirty).toBe(cash + 2 * barrel('whisky') * hallPrice(s, 'whisky') - SMUGGLING.driver);
  });
  it('is a legacy once the player sells there on their own turf', () => {
    const s = vouched(6), goal = LEGACY.find(g => g.id === 'hall')!, corner = s.city.lots[lotOf(roomFor(s, 'sea'))].corner; load(s, 'topshelf', 64);
    s.state.influence[corner].fill(0); sellBarrels(s, 'topshelf', 1, HERE); expect(goal.have(s)).toBe(0); s.state.influence[corner][0] = 9; sellBarrels(s, 'topshelf', 1, HERE); expect(goal.have(s)).toBe(1);
  });
});

describe('the people in them', () => {
  const inside = (seed: number, via: 'rail' | 'sea') => { const g = street(seed), place = roomFor(g.sim, via), r = mainRoom(g.city, place), [x, z] = lotFrame(g.city.lots[lotOf(place)]).at((r.u0 + r.u1) / 2, (r.v0 + r.v1) / 2); put(g, x, placeY(g.city, place), z); hallPlay.step!(g, 1); return { g, place }; };
  it('are at work indoors, clear of everything, with the door open day and night', () => {
    for (const seed of [19, 20, 21, 22]) for (const via of VIAS) {
      const { g, place } = inside(seed, via), who = via === 'sea' ? [contact(g.sim, 'sea'), buyer(g.sim)] : [contact(g.sim, 'rail')];
      for (const p of who) { const a = g.crowd.list.filter(o => o.person === p); expect(a.length, `${seed} ${via}`).toBe(1); if (p === buyer(g.sim) && g.sim.state.x.hall.lot >= 0) { const l = g.city.lots[lotOf(place)], o = roomsOf(g.city, place).find(r => r.kind === 'office')!, [x0, z0] = lotFrame(l).at(o.u0, o.v0), [x1, z1] = lotFrame(l).at(o.u1, o.v1); expect((a[0].x - x0) * (a[0].x - x1) <= 0 && (a[0].z - z0) * (a[0].z - z1) <= 0, `${seed} steward in the office`).toBe(true); } expect(g.walls.resolve({ x: a[0].x, z: a[0].z }, 0.3, a[0].y)).toBeFalsy(); }
      expect(atPost(g, g.crowd.list.find(o => o.person === who[0])!)).toBe(via);
      const doors = [...g.doors.all.values()].filter(d => d.lock?.kind === 'unit' && d.lock.place === place); expect(doors.length).toBeGreaterThan(0); for (const hour of [3, 14]) { g.sim.state.hour = hour; expect(doors.some(d => isLocked(g, d))).toBe(false); }
      for (let i = 0; i < 60; i++) { pass(g); hallPlay.step!(g, 1 / 30); } expect(g.crowd.list.filter(o => o.person === who[0]).length).toBe(1); expect(placeLevel(g.city, place)).toBeLessThan(3);
    }
  }, 60000);
  it('come back some time after they ran', () => {
    const { g } = inside(19, 'sea'), p = contact(g.sim, 'sea'); g.crowd.list.find(a => a.person === p)!.mode = 'flee'; hallPlay.step!(g, 1); g.crowd.list = g.crowd.list.filter(a => a.person !== p); for (let i = 0; i < 60; i++) hallPlay.step!(g, 1); expect(g.crowd.list.some(a => a.person === p)).toBe(false); for (let i = 0; i < 40; i++) hallPlay.step!(g, 1); expect(g.crowd.list.some(a => a.person === p)).toBe(true);
  });
  it('leave time to get from the freight office to the platform', () => {
    const { g } = inside(19, 'rail'); startVisit(g); for (let i = 0; i < 100; i++) smugglingPlay.step!(g, 1); expect(armoryClock(g)!.left).toBe(SMUGGLING.armory.time); for (let i = 0; i < 140; i++) smugglingPlay.step!(g, 1); expect(armoryClock(g)).toBeNull();
  });
});
