import * as THREE from 'three';
import { ShopSafes } from '../src/render/shopSafe';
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

function safeModel(g: G, safe: ReturnType<typeof goTo>[number]) {
  const floor = [...g.interiors.active.get(lotOf(safe.place))!.floors.values()].find(f => f.caches.some(c => c.id === safe.id))!;
  const { nx, nz } = safe.behind!;
  const front = new THREE.Vector3(safe.x + nx * 0.06, safe.y - 0.35, safe.z + nz * 0.06);
  const body = floor.mesh.children.find(c => c instanceof THREE.Mesh && c.position.distanceTo(front) < 0.001) as THREE.Mesh;
  // Aim below the dial. Through an open door the same ray reaches the rear wall.
  const ray = new THREE.Raycaster(new THREE.Vector3(safe.x + nx, safe.y - 0.15, safe.z + nz), new THREE.Vector3(-nx, 0, -nz));
  body.updateMatrixWorld(true);
  return { body, ray };
}

describe('searching a shop', () => {
  it('has places round every counter, each one somewhere a person can reach', () => {
    const g = street(1), sim = g.sim, stuck: string[] = [], seen = new Set<string>(); let all = 0;
    const view = new ShopSafes();
    for (const b of sim.state.biz) {
      const kind = sim.kind(b); if (b.faction === 0 || b.status === 'shut' || !spotsFor(kind).length || seen.has(kind)) continue; seen.add(kind);
      const here = goTo(g, b.lot), level = g.player.y;
      view.update(g, 0);
      for (const want of spotsFor(kind)) expect(here.some(c => c.kind === want), `${kind} ${want}`).toBe(true);
      for (const c of here.filter(q => q.room === 'shop' && spotsFor(kind).includes(q.kind as never))) {
        if (c.kind === 'safe') {
          const { body, ray } = safeModel(g, c);
          expect(ray.intersectObject(body, false)[0].distance, kind).toBeCloseTo(0.94);
        }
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
  it('keeps the safe on its hinge and shows only what is left after searching', () => {
    const g = street(1), sim = g.sim, view = new ShopSafes();
    const b = sim.state.biz.find(q => q.faction === -1 && q.status === 'free' && sim.kind(q) === 'corner')!;
    const safe = goTo(g, b.lot).find(c => c.kind === 'safe')!;
    g.crowd.list = [];
    view.update(g, 0);
    const { body, ray } = safeModel(g, safe);
    expect(body.geometry.index!.count / 3).toBeLessThanOrEqual(130);
    const panel = body.children[0], pivot = new THREE.Vector3();
    panel.getWorldPosition(pivot);
    startSearch(g, safe); g.endMini('won');
    view.update(g, 0.2);
    expect(panel.rotation.y).toBeGreaterThan(0);
    expect(panel.rotation.y).toBeLessThan(Math.PI / 2);
    view.update(g, 0.4);
    expect(panel.getWorldPosition(new THREE.Vector3()).distanceTo(pivot)).toBeCloseTo(0);
    expect(panel.rotation.y).toBeGreaterThan(Math.PI / 2);
    expect(ray.intersectObject(body, false)[0].distance).toBeCloseTo(1.26);
    expect(body.children[1].visible).toBe(true);
    run(g, SEARCH_TIME.safe + 0.3);
    view.update(g, 0.1);
    expect(stashStock(sim, safe.stash)).toHaveLength(0);
    expect(body.children[1].visible).toBe(false);
    expect(panel.visible).toBe(true);
    sim.advance(13);
    view.update(g, 1);
    expect(panel.visible).toBe(false);
    expect(ray.intersectObject(body, false)[0].distance).toBeCloseTo(0.94);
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
