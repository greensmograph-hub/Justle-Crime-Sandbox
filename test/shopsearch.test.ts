import { describe, expect, it } from 'vitest';
import type { Input } from '../src/game/game';
import { isPicked, lookAround, rummagingOf, searchables, startSearch } from '../src/game/security';
import { markSearched, search, spotsFor, stashStock, SEARCH_TIME } from '../src/sim/burglary';
import { covered, owedOf } from '../src/sim/seize';
import { Sim, type Job } from '../src/sim/sim';
import { lotFrame, lotOf } from '../src/world/city';
import { levelY, planOf } from '../src/world/interior';
import { put, street } from './street';

const still: Input = { x: 0, z: 0, run: false, jump: false, brake: false, up: 0, crouch: false };
type G = ReturnType<typeof street>;
const run = (g: G, seconds: number) => { for (let t = 0; t < seconds; t += 1 / 30) g.update(1 / 30, still); };
/** Loads the floor a business's shop is on and returns what can be searched there. */
const goTo = (g: G, lot: number) => {
  const l = g.city.lots[lotOf(lot)], level = planOf(g.city, l.id).levels.find(v => v.rooms.some(r => r.kind === 'shop' && r.place === lot))!, room = level.rooms.find(r => r.kind === 'shop' && r.place === lot)!;
  const [x, z] = lotFrame(l).at((room.u0 + room.u1) / 2, room.v0 + 1); put(g, x, levelY(level.n) || 0.15, z); lookAround(g);
  return searchables(g).filter(c => c.place === lot);
};

describe('searching a shop', () => {
  it('has places round every counter, each one somewhere a person can reach', () => {
    const g = street(1), sim = g.sim, stuck: string[] = [], seen = new Set<string>(); let all = 0;
    for (const b of sim.state.biz) {
      const kind = sim.kind(b); if (b.faction === 0 || b.status === 'shut' || !spotsFor(kind).length || seen.has(kind)) continue; seen.add(kind);
      const here = goTo(g, b.lot), level = g.player.y;
      for (const want of spotsFor(kind)) expect(here.some(c => c.kind === want), `${kind} ${want}`).toBe(true);
      for (const c of here.filter(q => q.room === 'shop' && spotsFor(kind).includes(q.kind as never))) {
        all++;
        const open = [0.5, 0.8, 1.1, 1.4].some(r => Array.from({ length: 24 }, (_, i) => (i * Math.PI) / 12).some(a => {
          const px = c.x + Math.cos(a) * r, pz = c.z + Math.sin(a) * r;
          if (c.behind && (px - c.behind.px) * c.behind.nx + (pz - c.behind.pz) * c.behind.nz < 0) return false;
          const d = Math.hypot(c.x - px, c.z - pz), k = d > 0.3 ? (d - 0.3) / d : 0;
          return !g.walls.resolve({ x: px, z: pz }, 0.2, level, 0.3, 1.7) && g.walls.clear(px, pz, px + (c.x - px) * k, pz + (c.z - pz) * k, level);
        }));
        if (!open) stuck.push(`${kind} ${b.lot} ${c.kind}`);
      }
    }
    console.log(seen.size, all, stuck);
    expect(seen.size).toBeGreaterThan(15); expect(stuck).toEqual([]);
  });
  it('takes a few seconds, and walking off drops it', () => {
    const g = street(1), sim = g.sim, b = sim.state.biz.find(q => q.faction === -1 && q.status === 'free' && sim.kind(q) === 'corner')!;
    const till = goTo(g, b.lot).find(c => c.kind === 'register')!;
    g.crowd.list = []; startSearch(g, till); run(g, 0.5); expect(rummagingOf(g)).not.toBeNull();
    g.player.x += 1; run(g, 0.1); expect(rummagingOf(g)).toBeNull();
    const had = stashStock(sim, till.stash).length; expect(had).toBeGreaterThan(0);
    g.crowd.list = []; startSearch(g, till); run(g, SEARCH_TIME.register + 0.3); expect(rummagingOf(g)).toBeNull();
    expect(stashStock(sim, till.stash).length).toBeLessThan(had);
  });
  it('asks for the safe to be picked before it is searched, and remembers that it was', () => {
    const g = street(1), sim = g.sim, b = sim.state.biz.find(q => q.faction === -1 && q.status === 'free' && sim.kind(q) === 'corner')!;
    const safe = goTo(g, b.lot).find(c => c.kind === 'safe')!; g.crowd.list = [];
    startSearch(g, safe); expect(g.mini).not.toBeNull(); expect(rummagingOf(g)).toBeNull();
    g.endMini('quit'); expect(isPicked(g, safe)).toBe(false);
    startSearch(g, safe); g.endMini('won'); expect(isPicked(g, safe)).toBe(true); expect(rummagingOf(g)).not.toBeNull();
    const cash = sim.state.dirty; run(g, SEARCH_TIME.safe + 0.3); expect(sim.state.dirty).toBeGreaterThan(cash);
  });
  it('still gives up what is owed from a place that had been gone through', () => {
    const sim = new Sim(7), [at, from] = sim.state.biz.filter(q => q.faction === -1 && q.owner >= 0 && q.status === 'free' && sim.kind(q) === 'corner');
    for (const [id, kind] of [[1900, 'register'], [1901, 'counter']] as const) { const s = { key: at.lot, id, kind }; search(sim, s); markSearched(sim, s); }
    sim.state.x.street.loot = [];
    const job: Job = { id: 1, giver: sim.state.people[from.owner].id, kind: 'collect', target: at.lot, item: 'snacks', n: 1, pay: 110, due: sim.now() + 26, done: false };
    sim.state.jobs.push(job);
    search(sim, { key: at.lot, id: 1900, kind: 'register' }); search(sim, { key: at.lot, id: 1901, kind: 'counter' });
    expect(job.got).toBeGreaterThanOrEqual(owedOf(job)); expect(covered(job)).toBe(true);
  });
});
