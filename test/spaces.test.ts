import { describe, expect, it } from 'vitest';
import { buildLevel } from '../src/interiors/build';
import { Sim, type State } from '../src/sim/sim';
import { WALL, baysIn, besideShop, generateCity, isSettled, lotFrame, settle, shedOf, shopDepth, shopLevel, shopSpan, type BizKind, type City, type Lot } from '../src/world/city';
import { hits, mainRoom, placeLevel, planOf, roomsOf } from '../src/world/interior';

const CITIES = [1, 7920, 23758, 15839].map(n => generateCity(n));
const size = (l: Lot) => { const [a, b] = shopSpan(l); return (b - a) * shopDepth(l); };
const middle = (list: number[]) => [...list].sort((a, b) => a - b)[Math.floor(list.length / 2)];
const shops = (kind: BizKind) => CITIES.flatMap(c => c.lots.filter(l => l.biz === kind && !l.slant));

describe('the size of a business', () => {
  it('depends on what it is', () => {
    const typical = (k: BizKind) => middle(shops(k).map(size)), small = ['jewelry', 'barber', 'phones', 'pawn'] as const, big = ['garden', 'garage', 'miner'] as const;
    for (const s of small) for (const b of big) expect(typical(b), `${b} against ${s}`).toBeGreaterThan(typical(s) * 1.8);
    expect(typical('jewelry')).toBeLessThan(45); expect(typical('garage')).toBeGreaterThan(80);
  });
  it('lets what a small shop does not need, or gives it a storeroom', () => {
    const list = CITIES.flatMap(c => c.lots.filter(l => l.biz && !l.slant && !shopLevel(l)).map(l => besideShop(l)!));
    expect(list.filter(b => b.rest && !b.store).length).toBeGreaterThan(20); expect(list.filter(b => b.store).length).toBeGreaterThan(5);
  });
  it('puts office work, and some shops, up a floor behind the stairs, with nothing of theirs on the street', () => {
    for (const c of CITIES) {
      const up = c.lots.filter(l => shopLevel(l)); expect(up.length).toBeGreaterThan(8); expect(up.length).toBeLessThan(c.lots.filter(l => l.biz).length * 0.35);
      for (const l of up) { const p = planOf(c, l.id); expect(placeLevel(c, l.id)).toBe(1); expect(mainRoom(c, l.id).kind).toBe('shop'); expect(p.levels.find(v => v.n === 0)!.rooms.some(r => r.kind === 'shop')).toBe(false); expect(p.units.has(l.id)).toBe(false); }
    }
    expect(shops('render').concat(shops('clicks')).every(l => l.floors < 2 || shopLevel(l) === 1)).toBe(true);
  });
  it('leaves the numbers of all other rooms alone', () => {
    // Below 80000 a number is one the building had before sizes differed.
    const was = generateCity(7920), now = CITIES[1]; for (const l of was.lots) settle(l);
    const list = (c: City, id: number) => { const p = planOf(c, id); return [...[...p.units.values()].filter(u => u.place < 80000).map(u => `${u.place} ${u.kind}`), ...[...p.gone].map(([place, kind]) => `${place} ${kind}`)].sort(); };
    for (const l of now.lots) if (!shedOf(l)) expect(list(now, l.id), `${l.id}`).toEqual(list(was, l.id));
    for (const l of now.lots) if (shedOf(l)) expect(list(now, l.id).filter(q => !q.startsWith(`${l.id} `)), `${l.id}`).toEqual(list(was, l.id).filter(q => !q.startsWith(`${l.id} `)));
  });
});

describe('warehouses', () => {
  const all = CITIES.flatMap(c => c.lots.filter(l => shedOf(l)).map(l => ({ c, l, kind: shedOf(l)! })));
  it('come as halls two floors high, rows of small units and open floors', () => {
    for (const k of ['hall', 'row', 'floor'] as const) expect(all.filter(q => q.kind === k).length, k).toBeGreaterThan(3);
    const areas = all.map(({ c, l }) => roomsOf(c, l.id).reduce((n, r) => n + (r.u1 - r.u0) * (r.v1 - r.v0), 0)); expect(Math.max(...areas)).toBeGreaterThan(Math.min(...areas) * 3);
    for (const { c, l } of all.filter(q => q.kind === 'hall')) {
      const main = mainRoom(c, l.id), above = planOf(c, l.id).levels.find(v => v.n === 1)!.rooms; expect(main.high).toBeGreaterThan(6);
      expect(above.some(r => hits(r, main)), `${c.seed}/${l.id} floor in the hall`).toBe(false);
    }
  });
  it('have a big door to the street that nothing stands behind', () => {
    const bad: string[] = [];
    for (const { c, l } of all) {
      const v = planOf(c, l.id).levels.find(q => q.n === 0)!, b = buildLevel(c, planOf(c, l.id), v, () => false), bays = baysIn(l); expect(bays.length).toBeGreaterThan(0);
      for (const o of bays) {
        if (o.u - o.w / 2 < WALL || o.u + o.w / 2 > lotFrame(l).w - WALL) bad.push(`${c.seed}/${l.id} door past the wall`);
        const way = { u0: o.u - o.w / 2 + 0.1, u1: o.u + o.w / 2 - 0.1, v0: 0, v1: WALL + 1.8 }; if (b.solids.some(s => s.y0 < v.y + 2 && s.y1 > v.y + 0.1 && hits(s, way))) bad.push(`${c.seed}/${l.id} blocked`);
      }
    }
    expect(bad.slice(0, 10)).toEqual([]);
  });
  it('cost more the bigger they are', () => {
    const sim = new Sim(7920), rooms = sim.city.lots.filter(l => shedOf(l) && !l.nightspot).map(l => ({ m: sim.space(l.id), cost: sim.unitCost(l.id) })).sort((a, b) => a.m - b.m);
    expect(rooms[rooms.length - 1].cost).toBeGreaterThan(rooms[0].cost); for (let i = 1; i < rooms.length; i++) expect(rooms[i].cost).toBeGreaterThanOrEqual(rooms[i - 1].cost * 0.8);
  });
});

describe('a game from before rooms came in different sizes', () => {
  /** What a save looked like then. */
  const old = (change: (s: State, city: City) => void) => { const sim = new Sim(7920), s = JSON.parse(JSON.stringify(sim.snapshot())) as State; delete (s.x as Partial<State['x']>).layout; change(s, sim.city); return s; };
  it('keeps the rooms of places the player owns or uses, and changes the rest', () => {
    const fresh = generateCity(7920), shop = fresh.lots.find(l => shopLevel(l))!, hall = fresh.lots.find(l => shedOf(l) === 'hall')!, gone = fresh.lots.map(l => [...planOf(fresh, l.id).gone.keys()][0]).filter((id, i) => id && i !== shop.id && i !== hall.id)[0], left = fresh.lots.find(l => l.biz === 'barber' && shopLevel(l) && l !== shop)!;
    const s = old((q, city) => {
      Object.assign(q.biz.find(b => b.lot === shop.id)!, { faction: 0, status: 'owned' });
      const [x, z] = lotFrame(city.lots[hall.id]).at(5, 4); q.crates.push({ id: q.nextId++, item: 'weed', furn: null, n: 1, x, y: 0.2, z });
      q.furn.push({ id: q.nextId++, kind: 'shelf', lot: gone, u: 3, v: 3, rot: 0, load: {}, left: 0, done: 0 });
    });
    const sim = new Sim(s), kept = [shop.id, hall.id, gone % 1000]; for (const id of kept) expect(isSettled(sim.city.lots[id]), `${id}`).toBe(true);
    expect(placeLevel(sim.city, shop.id)).toBe(0); expect(planOf(sim.city, gone % 1000).units.has(gone)).toBe(true); expect(shedOf(sim.city.lots[hall.id])).toBe(null);
    expect(isSettled(sim.city.lots[left.id])).toBe(false); expect(sim.state.x.layout.keep.length).toBeLessThan(60);
    // It stays that way, whatever the player does next.
    const next = JSON.parse(JSON.stringify(sim.snapshot())) as State; next.furn = next.furn.filter(f => f.lot !== gone); const again = new Sim(next); expect(isSettled(again.city.lots[gone % 1000])).toBe(true); expect(again.state.x.layout.keep).toEqual(sim.state.x.layout.keep);
  });
  it('settles nothing in a new game', () => { const sim = new Sim(7920); expect(sim.state.x.layout.keep).toEqual([]); const again = new Sim(JSON.parse(JSON.stringify(sim.snapshot())) as State); expect(again.city.lots.some(isSettled)).toBe(false); });
});
