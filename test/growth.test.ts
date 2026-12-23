import { describe, expect, it } from 'vitest';
import { GROWTH, comers, finish } from '../src/sim/growth';
import { fieldOffice } from '../src/sim/feds';
import { Sim, type State } from '../src/sim/sim';
import { addressOf } from '../src/world/address';
import { onLot, vacant } from '../src/world/city';
import { sites } from '../src/world/growth';
import { planOf } from '../src/world/interior';
import { directory, tenantOf } from '../src/world/tenants';

const save = (s: Sim) => new Sim(JSON.parse(JSON.stringify(s.snapshot())) as State);
const days = (s: Sim, n: number) => { for (let i = 0; i < n; i++) s.advance(24); };
const seed = (kind: string) => { for (let n = 1; n < 200; n++) { const s = new Sim(n); const site = sites(s.city).find(m => { const k = s.city.districts[s.city.blocks[m.block].district].kind; return kind === 'commercial' ? k === 'downtown' : kind === 'industrial' ? k === 'industrial' : k !== 'downtown' && k !== 'industrial'; }); if (site) return { n, block: site.block }; } throw new Error(`no ${kind} site`); };

describe('construction sites', () => {
  it('turn into buildings without moving anything else', () => {
    const sim = new Sim(seed('commercial').n), before = sim.city.lots.map(l => [l.id, l.x0, l.z0, addressOf(sim.city, l.id).text]), site = sites(sim.city)[0], office = fieldOffice(sim);
    const props = sim.city.props.length;
    days(sim, GROWTH.first + 1);
    const l = sim.city.lots.find(q => q.grown)!;
    expect(l.block).toBe(site.block);
    expect(sim.city.lots.slice(0, before.length).map(q => [q.id, q.x0, q.z0, addressOf(sim.city, q.id).text])).toEqual(before);
    expect(new Set(sim.city.lots.map(q => addressOf(sim.city, q.id).text)).size).toBe(sim.city.lots.length);
    expect(sim.city.props.length).toBe(props);
    expect(sim.city.props.some(p => onLot(l, p.x, p.z))).toBe(false);
    expect(sim.city.lots.filter(q => q !== l && q.x0 < l.x1 && q.x1 > l.x0 && q.z0 < l.z1 && q.z1 > l.z0)).toEqual([]);
    expect(fieldOffice(sim)).toBe(office);
  });

  for (const kind of ['commercial', 'residential', 'industrial']) it(`stands empty and then fills up: ${kind}`, () => {
    const { n, block } = seed(kind), sim = new Sim(n), l = finish(sim, block)!, all = comers(sim.city, l);
    expect(l.grown!.kind).toBe(kind);
    expect(all.length).toBeGreaterThan(0);
    expect(all.every(g => g.every(p => vacant(l, p)))).toBe(true);
    expect(directory(sim.city, l)).toEqual([]);
    if (kind === 'commercial') expect(sim.isClosed(sim.bizAt(l.id)!)).toBe(true);
    days(sim, GROWTH.wait + 2);
    const some = all.filter(g => g.every(p => !vacant(l, p))).length;
    expect(some).toBeGreaterThan(0);
    days(sim, 40);
    expect(all.every(g => g.every(p => !vacant(l, p)))).toBe(true);
    if (kind === 'commercial') { expect(sim.bizAt(l.id)!.status).not.toBe('shut'); expect([...planOf(sim.city, l.id).units.values()].some(u => tenantOf(sim.city, u.place))).toBe(true); }
    if (kind === 'residential') expect(sim.state.people.some(p => p.lot === l.id && p.job === 'street')).toBe(true);
  });

  it('are kept by a save, with whoever has moved in', () => {
    const sim = new Sim(seed('commercial').n);
    days(sim, GROWTH.first + GROWTH.apart + 4);
    const grown = (s: Sim) => s.city.lots.filter(l => l.grown).map(l => [l.id, l.block, l.floors, l.biz, l.name, [...l.grown!.in].sort(), s.lotName(l.id)]);
    expect(grown(sim).length).toBe(Math.min(2, sites(new Sim(sim.state.seed).city).length));
    expect(grown(save(sim))).toEqual(grown(sim));
    expect(grown(save(save(sim)))).toEqual(grown(sim));
  });

  it('start counting from the day an older save is loaded', () => {
    const old = new Sim(seed('commercial').n); old.state.day = 40;
    const s = JSON.parse(JSON.stringify(old.snapshot())) as State; delete (s.x as { growth?: unknown }).growth;
    const sim = new Sim(s);
    days(sim, GROWTH.first - 1);
    expect(sim.city.lots.some(l => l.grown)).toBe(false);
    days(sim, 2);
    expect(sim.city.lots.some(l => l.grown)).toBe(true);
  });

  it('leave a place the player took alone', () => {
    const { n, block } = seed('residential'), sim = new Sim(n), l = finish(sim, block)!, [first] = comers(sim.city, l)[0];
    sim.state.bank = 1e6;
    expect(sim.buyFlat(first).ok).toBe(true);
    days(sim, 40);
    expect(vacant(l, first)).toBe(true);
  });
});
