import { describe, expect, it } from 'vitest';
import { buildLevel } from '../src/interiors/build';
import { THEMES, themeOf, wornAt } from '../src/sim/decor';
import { callOff, closedForWork, coatKey, coatOf, deliver, jobAt, needsFor, planLook, reno, sendRound, workStep } from '../src/sim/reno';
import { Sim } from '../src/sim/sim';
import { lotOf } from '../src/world/city';
import { planOf } from '../src/world/interior';

const start = () => { const sim = new Sim(7); return { sim, c: sim.city }; };

describe('wall and floor themes', () => {
  const shopOf = (sim: Sim) => { const b = sim.state.biz.find(q => q.faction === -1 && q.lot !== sim.city.home)!; b.faction = 0; b.status = 'owned'; return b; };
  const stocked = (sim: Sim, lot: number) => Object.assign(sim.bizAt(lot)!.store, { paint: 80, lumber: 80, bricks: 80, tile: 80, marble: 80, sheet: 80 });
  const run = (sim: Sim, hours: number) => { for (let i = 0; i < hours * 2; i++) reno.flow!(sim, 0.5); };

  it('takes materials, then work a side at a time', () => {
    const { sim } = start(), shop = shopOf(sim), lot = shop.lot;
    expect(planLook(sim, lot, 'brick').ok).toBe(true); expect(wornAt(sim, lot)).toBeUndefined();
    const j = jobAt(sim, lot)!; expect(j.need.bricks).toBeGreaterThan(0); expect(workStep(sim, lot, 1).ok).toBe(false);
    sim.state.hand = { item: 'bricks', furn: null, n: j.need.bricks! }; expect(deliver(sim, lot).ok).toBe(true); expect(sim.state.hand).toBeNull();
    stocked(sim, lot); deliver(sim, lot); expect(j.need).toEqual({});
    expect(closedForWork(sim, lot)).toBe(false);
    expect(workStep(sim, lot, 1).ok).toBe(true); expect(workStep(sim, lot, 1).ok).toBe(false);
    expect(coatOf(sim, lot, 0)?.id).toBe('brick'); expect(coatOf(sim, lot, 1)).toBeUndefined(); expect(coatKey(sim, lot)).not.toBe('');
    expect(closedForWork(sim, lot)).toBe(true); expect(sim.bend('income', undefined, lot)).toBe(0); expect(planLook(sim, lot, 'fresh').ok).toBe(false);
    for (let i = 1; i < 5; i++) { j.again = 0; expect(workStep(sim, lot, 1).ok).toBe(true); }
    expect(jobAt(sim, lot)).toBeUndefined(); expect(wornAt(sim, lot)?.id).toBe('brick'); expect(sim.state.x.reno.finish[lot]).toBe(1); expect(sim.bend('income', undefined, lot)).toBeGreaterThan(0);
  });
  it('is done by crew posted there, over about a day', () => {
    const { sim } = start(), lot = shopOf(sim).lot; stocked(sim, lot);
    expect(planLook(sim, lot, 'fresh').ok).toBe(true); run(sim, 4); expect(jobAt(sim, lot)!.done).toBe(0);
    const p = sim.state.people.find(q => q.job === 'street' && !q.crew)!; p.crew = 'guard'; p.post = lot; p.rel = 50; sim.state.hour = 12;
    let hours = 0; for (; jobAt(sim, lot) && hours < 72; hours++) { sim.state.hour = 12; run(sim, 1); }
    expect(wornAt(sim, lot)?.id).toBe('fresh'); expect(hours).toBeGreaterThanOrEqual(12); expect(hours).toBeLessThanOrEqual(40);
  });
  it('needs no materials for a look bought before, and gives them back when called off', () => {
    const { sim } = start(), lot = shopOf(sim).lot;
    sim.state.x.decor.paid[lot] = ['marble']; expect(needsFor(sim, lot, 'marble')).toEqual({});
    stocked(sim, lot); planLook(sim, lot, 'brick'); expect(sim.bizAt(lot)!.store.bricks).toBeLessThan(80);
    expect(callOff(sim, lot).ok).toBe(true); expect(sim.bizAt(lot)!.store.bricks).toBe(80); expect(jobAt(sim, lot)).toBeUndefined();
  });
  it('has materials sent round to the door', () => {
    const { sim } = start(), lot = shopOf(sim).lot; planLook(sim, lot, 'checker'); sim.state.dirty = 5000;
    for (const b of sim.state.biz) if (b.status !== 'shut') { b.stock.paint = 16; b.stock.tile = 32; }
    expect(sendRound(sim, lot).ok).toBe(true); expect(sim.state.crates.some(c => c.porch?.lot === lot && c.item === 'tile')).toBe(true); expect(sim.state.dirty).toBeLessThan(5000);
    expect(sendRound(sim, lot).ok).toBe(false);
  });
  it('redraws the rooms of a place without moving anything', () => {
    const { c } = start(), home = c.lots.flatMap(l => [...planOf(c, l.id).units.keys()]).find(p => p > 999)!, level = planOf(c, lotOf(home)).levels.find(l => l.rooms.some(r => r.place === home))!;
    const build = (id?: string) => buildLevel(c, planOf(c, lotOf(home)), level, p => p === home, p => (p === home ? themeOf(id) : undefined));
    const plain = build(), themed = build('parlour');
    expect(themed.solids).toEqual(plain.solids); expect(themed.triangles).toBe(plain.triangles);
    expect(themed.geometry.getAttribute('aData').array).not.toEqual(plain.geometry.getAttribute('aData').array);
  });
  it('lets a club take any of the club looks, or another pair, and keep standing', () => {
    const { c } = start(), lot = c.lots.find(l => planOf(c, l.id).levels.some(v => v.rooms.some(r => r.kind === 'club')))!;
    const level = planOf(c, lot.id).levels.find(v => v.rooms.some(r => r.kind === 'club'))!, place = level.rooms.find(r => r.kind === 'club')!.place;
    const build = (id?: string) => buildLevel(c, planOf(c, lot.id), level, p => p === place, p => (p === place ? themeOf(id) : undefined));
    const own = build();
    for (const id of ['neon', 'deco', 'rave', 'marble']) { const b = build(id); expect(b.triangles).toBeGreaterThan(500); expect(b.people.length).toBeGreaterThanOrEqual(0); }
    expect(build('marble').solids).toEqual(own.solids);
  });
  it('has a look for each name and a name for each look', () => expect(new Set(THEMES.map(t => t.id)).size).toBe(THEMES.length));
});
