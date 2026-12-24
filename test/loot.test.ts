import { describe, expect, it } from 'vitest';
import { lookAround, rummage, searchables } from '../src/game/security';
import { markTaken, search, stashStock, RESTOCK } from '../src/sim/burglary';
import { lotFrame } from '../src/world/city';
import { levelY, planOf } from '../src/world/interior';
import { put, street } from './street';

describe('furniture and racks', () => {
  it('can be searched in homes, offices and back rooms, from somewhere a person can stand', () => {
    const rooms = new Map<string, number>(), kinds = new Map<string, number>(), stuck: string[] = []; let all = 0;
    for (const seed of [1, 7920]) {
      const g = street(seed); let done = 0;
      for (const l of g.city.lots) {
        if (l.mark || l.slant || done > 60) continue; done++;
        for (const level of planOf(g.city, l.id).levels.slice(0, 3)) {
          const [x, z] = lotFrame(l).at(lotFrame(l).w / 2, 6); put(g, x, levelY(level.n), z); lookAround(g);
          const floor = g.interiors.active.get(l.id)?.floors.get(level.n); if (!floor) continue;
          for (const c of floor.caches) {
            all++; rooms.set(c.room, (rooms.get(c.room) ?? 0) + 1); kinds.set(c.kind, (kinds.get(c.kind) ?? 0) + 1);
            const open = [0.5, 0.8, 1.1].some(r => Array.from({ length: 16 }, (_, i) => (i * Math.PI) / 8).some(a => { const px = c.x + Math.cos(a) * r, pz = c.z + Math.sin(a) * r; return !g.walls.resolve({ x: px, z: pz }, 0.2, level.y, 0.3, 1.7) && g.walls.clear(px, pz, c.x, c.z, c.y); }));
            if (!open) stuck.push(`${seed}/${l.id} floor ${level.n} ${c.room} ${c.kind}`);
          }
        }
      }
    }
    console.log(all, Object.fromEntries(kinds), Object.fromEntries(rooms), stuck.length, stuck.slice(0, 10));
    for (const k of ['drawers', 'wardrobe', 'cupboard', 'fridge', 'rack', 'locker']) expect(kinds.get(k) ?? 0, k).toBeGreaterThan(0);
    for (const r of ['stock', 'warehouse']) expect(rooms.get(r) ?? 0, r).toBeGreaterThan(0);
    expect(rooms.get('shop') ?? 0).toBeGreaterThan(0);
    expect(stuck.length / all).toBeLessThan(0.1);
  });
  it('gives up what is in it once, until it is restocked', () => {
    const g = street(1), sim = g.sim; let found = 0, bare = 0;
    for (let id = 0; id < 60; id++) {
      const at = { key: 5, id, kind: 'drawers' as const }, had = stashStock(sim, at).length, r = search(sim, at);
      if (had) found++; else bare++;
      if (r.took.length === had) expect(stashStock(sim, at)).toEqual([]);
      sim.state.x.street.loot = [];
    }
    expect(found).toBeGreaterThan(20); expect(bare).toBeGreaterThan(5);
    sim.state.day += RESTOCK; expect(stashStock(sim, { key: 5, id: 0, kind: 'rack' }).length).toBeGreaterThan(0);
  });
  it('holds different amounts on different racks', () => {
    const g = street(1), sizes = new Set(Array.from({ length: 30 }, (_, id) => stashStock(g.sim, { key: -3, id, kind: 'rack' }).length));
    expect(sizes.size).toBeGreaterThan(5);
    const at = { key: -3, id: 2, kind: 'rack' as const }, n = stashStock(g.sim, at).length; markTaken(g.sim, at.key, stashStock(g.sim, at)[0].id);
    expect(stashStock(g.sim, at).length).toBe(n - 1);
  });
  it('leaves a searched piece alone and leaves the player their own things', () => {
    const g = street(1), biz = g.sim.state.biz.find(b => b.faction !== 0 && b.status !== 'shut' && g.sim.kind(b) !== 'bank' && planOf(g.city, b.lot % 1000).levels.some(v => v.rooms.some(r => r.kind === 'stock' && r.place === b.lot)))!;
    const l = g.city.lots[biz.lot % 1000], level = planOf(g.city, l.id).levels.find(v => v.rooms.some(r => r.kind === 'stock' && r.place === biz.lot))!, [x, z] = lotFrame(l).at(lotFrame(l).w / 2, 3);
    put(g, x, levelY(level.n), z); lookAround(g);
    const mine = () => searchables(g).filter(c => c.place === biz.lot), before = mine(), piece = before.find(c => c.kind !== 'rack')!;
    if (piece) { rummage(g, piece); expect(mine().length).toBe(before.length - 1); }
    expect(before.length).toBeGreaterThan(0);
    g.sim.signOver(biz, 'front'); expect(mine()).toEqual([]);
  });
});
