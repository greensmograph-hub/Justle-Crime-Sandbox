import { describe, expect, it } from 'vitest';
import { postsPlay, doing, standAt, wayIn } from '../src/game/posts';
import { furnish, own, shop } from '../src/tour/stage';
import { crowded, giveChain, looksAfter, roomForCrew, toggleStation } from '../src/sim/posts';
import { Sim } from '../src/sim/sim';
import { lotFrame, lotOf, shopDepth } from '../src/world/city';
import { planOf, placeLevel } from '../src/world/interior';
import { put, street, pass } from './street';
import type { Game } from '../src/game/game';

const hands = (s: Sim, n: number) => s.state.people.filter(p => p.job === 'street').slice(-n);
/** A shop of the player's with these pieces in it, and the player standing outside its door. */
function works(seed: number, pieces: Parameters<typeof furnish>[2][]) {
  const g = street(seed), s = g.sim, b = own(s, shop(s, 'corner', 'laundry', 'diner', 'video')), made = pieces.map(k => furnish(s, b.lot, k)!);
  const door = wayIn(g, b.lot); put(g, door.x + 6, door.y, door.z); g.syncRooms(true);
  return { g, s, b, made };
}
const run = (g: Game, seconds: number, each?: () => void) => { const dt = 1 / 30; for (let t = 0; t < seconds; t += dt) { pass(g, dt); postsPlay.step!(g, dt); each?.(); } };
const actorOf = (g: Game, id: number) => g.crowd.list.find(a => a.person?.id === id);

describe('crew work', () => {
  it('looks after everything until told otherwise, then only what was chosen', () => {
    const { s, b, made: [planter, dryer, still] } = works(4, ['planter', 'dryer', 'still']), p = hands(s, 1)[0];
    s.assign(p, 'operator', b.lot); expect([planter, dryer, still].map(f => looksAfter(s, p, f))).toEqual([true, true, true]);
    giveChain(s, p, 'jars'); expect([planter, dryer, still].map(f => looksAfter(s, p, f))).toEqual([true, true, false]);
    toggleStation(s, p, still.id); expect([planter, dryer, still].map(f => looksAfter(s, p, f))).toEqual([true, true, true]);
    toggleStation(s, p, planter.id); toggleStation(s, p, dryer.id); expect([planter, dryer, still].map(f => looksAfter(s, p, f))).toEqual([false, false, true]);
    s.assign(p, 'operator', s.city.home); expect(looksAfter(s, p, { ...still, lot: s.city.home })).toBe(true);
  });
  it('carries goods between the machines, the rack and the door', () => {
    const { g, s, b } = works(4, ['still', 'shelf']), [o, r] = hands(s, 2);
    Object.assign(b.store, { mash: 3, propane: 3, empties: 48, weed: 24 }); s.state.dirty = 500; s.assign(o, 'operator', b.lot); s.assign(r, 'runner', b.lot);
    const held = new Map<number, Set<string>>([[o.id, new Set()], [r.id, new Set()]]); let atWork = 0;
    run(g, 90, () => { for (const [id, seen] of held) { const a = actorOf(g, id); if (a?.carries) { seen.add(a.carries); if (a.working) atWork++; } } });
    expect([...held.get(o.id)!]).toContain('mash'); expect(held.get(r.id)!.size).toBeGreaterThan(0); expect(atWork).toBe(0);
  });
  it('runs only the machines that are theirs', () => {
    const { s, b, made: [still, dryer] } = works(4, ['still', 'dryer', 'shelf']), p = hands(s, 1)[0];
    Object.assign(b.store, { mash: 1, propane: 1, empties: 16, weed: 16 }); s.state.dirty = 500; s.assign(p, 'operator', b.lot); giveChain(s, p, 'topshelf'); s.advance(1.01);
    expect(still.left).toBeGreaterThan(0); expect(dryer.left).toBe(0);
  });
  it('goes back to the same save without the new field', () => {
    const { s } = works(4, []), old = JSON.parse(JSON.stringify(s.state)); delete old.x.posts;
    expect(new Sim(old).state.x.posts).toEqual({ jobs: {}, told: [] });
  });
  it('moves the jobs of a save from 0.9.0 to where they are kept now', () => {
    const { s } = works(4, []), p = hands(s, 1)[0], old = JSON.parse(JSON.stringify(s.state)); const jobs = { [p.id]: { post: p.post, at: [1] } }; old.x.crew = { jobs, told: [7] }; delete old.x.posts;
    const back = new Sim(old).state.x; expect(back.posts).toEqual({ jobs, told: [7] }); expect(back.crew).toEqual({ members: {}, lost: [] });
  });
});

describe('crew on the floor', () => {
  for (const seed of [4, 7, 9]) it(`walks in by the door and goes round the machines, city ${seed}`, () => {
    const { g, s, b, made } = works(seed, ['still', 'dryer', 'shelf']), p = hands(s, 1)[0];
    for (const f of made) expect(standAt(g, f)).not.toBeNull();
    run(g, 1); s.assign(p, 'operator', b.lot);
    run(g, 0.1); const a = actorOf(g, p.id)!; expect(a).toBeDefined();
    const l = g.city.lots[lotOf(b.lot)], f = lotFrame(l), [ox, oz] = f.at(0, 0), v = () => (a.x - ox) * f.nx + (a.z - oz) * f.nz;
    expect(v()).toBeLessThan(0);
    const worked = new Set<string>(); let deepest = -9;
    run(g, 75, () => { deepest = Math.max(deepest, v()); if (a.working) worked.add(doing(g, p)); });
    expect(deepest).toBeGreaterThan(1); expect(deepest).toBeLessThan(shopDepth(l) + 0.5);
    expect([...worked].sort()).toEqual(['At the storage rack', 'Working the drying rack', 'Working the still']);
    s.assign(p, 'idle', b.lot); run(g, 30); expect(actorOf(g, p.id)).toBeUndefined();
  });
  it('sends a runner out of the door and has them come back', () => {
    const { g, s, b } = works(4, ['shelf']), p = hands(s, 1)[0];
    s.assign(p, 'runner', b.lot); const seen = new Set<string>(); let outside = false, back = false;
    run(g, 90, () => { const a = actorOf(g, p.id); seen.add(doing(g, p)); if (!a) outside = true; else if (outside && a.working) back = true; });
    expect(seen).toContain('Loading up at the storage rack'); expect(seen).toContain('Out selling'); expect(back).toBe(true);
  });
  it('works upstairs, coming and going by the landing', () => {
    const g = street(4), s = g.sim, l = g.city.lots.find(l => !l.biz && !l.mark && !l.slant && [...planOf(g.city, l.id).units.values()].some(u => u.level === 1))!;
    const unit = [...planOf(g.city, l.id).units.values()].find(u => u.level === 1)!; s.state.bank = 1e6; expect(s.buyFlat(unit.place).ok).toBe(true);
    const made = furnish(s, unit.place, 'still'); expect(made).not.toBeNull();
    const door = wayIn(g, unit.place); put(g, door.x, door.y, door.z); g.syncRooms(true); expect(placeLevel(g.city, unit.place)).toBe(1);
    const p = hands(s, 1)[0]; run(g, 1); s.assign(p, 'operator', unit.place); let at = false; run(g, 45, () => { if (actorOf(g, p.id)?.working) at = true; });
    expect(at).toBe(true);
  });
  it('draws no more than six of them', () => {
    const { g, s, b } = works(4, ['still']); for (const p of hands(s, 10)) s.assign(p, 'operator', b.lot);
    run(g, 2); expect(g.crowd.list.filter(a => a.person?.crew).length).toBeLessThanOrEqual(6);
  });
});

describe('crowding', () => {
  it('counts only those on duty, and feeds the federal file', () => {
    const { s, b } = works(4, []), room = roomForCrew(s, b), them = hands(s, room + 3); s.state.furn = s.state.furn.filter(f => f.kind !== 'planter'); // nothing growing at home, so only the crowd is on file
    for (const p of them) s.assign(p, 'idle', b.lot); expect(crowded(s)).toEqual([]);
    for (const p of them) s.assign(p, 'guard', b.lot); expect(crowded(s)).toEqual([{ b, over: 3 }]);
    s.state.dirty = 1e5; const file = () => s.state.x.feds.file; s.advance(72); expect(file()).toBeGreaterThan(5); expect(s.state.x.feds.proof[0]).toContain('Too many people'); expect(s.state.x.posts.told).toContain(b.lot);
    for (const p of them) s.assign(p, 'idle', b.lot); const was = file(); s.advance(72); expect(file()).toBeLessThan(was);
  });
});
