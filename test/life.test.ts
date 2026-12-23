import { describe, expect, it } from 'vitest';
import { animalPlay, beasts, startle } from '../src/game/animals';
import { LIFE, going, lifePlay, scenes, settle } from '../src/game/life';
import type { Game } from '../src/game/game';
import { Sim } from '../src/sim/sim';
import { lookFor } from '../src/render/peopleLooks';
import { onLot } from '../src/world/city';
import type { Doing } from '../src/world/variety';
import { street } from './street';

const town = (seed: number, city: 'metro' | 'resort' | 'capital') => street(seed, new Sim(seed, { size: 7, variety: true, city }), true);
const cities = [town(3, 'metro'), town(4, 'resort'), town(5, 'capital')], folk = (g: Game) => g.crowd.list.filter(a => a.kept === 'life');
const go = (g: Game, s: { x: number; z: number }, hour: number) => { g.crowd.list = []; g.sim.state.hour = hour; Object.assign(g.player, { x: s.x + 3, y: 0.15, z: s.z + 3 }); settle(g); };
const run = (g: Game, seconds: number) => { for (let t = 0; t < seconds; t += 0.05) { lifePlay.step!(g, 0.05); g.crowd.update(0.05); animalPlay.step!(g, 0.05); } };

describe('people with something to do', () => {
  it('turn up for every kind of thing there is to do, clear of walls', () => {
    const tried = new Map<Doing, [number, number]>();
    for (const g of cities) {
      const kinds = new Map<Doing, number>();
      for (const s of g.city.life!.spots) {
        const n = kinds.get(s.kind) ?? 0; if (n > 5) continue; kinds.set(s.kind, n + 1); const hour = Array.from({ length: 24 }, (_, h) => h).find(h => going(s.kind, h) && going(s.kind, h + 0.9))!; go(g, s, hour);
        const t = tried.get(s.kind) ?? [0, 0]; t[1]++; if (scenes(g).some(q => q.kind === s.kind && q.x === s.x && q.z === s.z)) t[0]++; tried.set(s.kind, t); expect(folk(g).length).toBeLessThanOrEqual(LIFE.most);
        for (const a of folk(g)) expect(g.city.lots.some(l => onLot(l, a.x, a.z)), `${s.kind} at ${a.x},${a.z}`).toBe(false);
      }
    }
    expect([...tried].filter(([, [ok, of]]) => ok < of * 0.7).map(([k, [ok, of]]) => `${k} ${ok}/${of}`)).toEqual([]); expect(tried.size).toBeGreaterThan(24);
  });
  it('leave when the player has gone, and scatter when there is trouble', () => {
    const g = cities[0], s = g.city.life!.spots.find(q => q.kind === 'chess')!; go(g, s, 13); run(g, 3); expect(folk(g).length).toBeGreaterThan(1);
    const [a] = folk(g); g.crowd.hurt(a, 5, false); run(g, 0.2); expect(scenes(g).some(q => q.x === s.x && q.z === s.z)).toBe(false); expect(a.kept).toBeUndefined(); expect(a.pose).toBeUndefined();
    g.player.x += 400; run(g, 1.2); expect(scenes(g).every(q => Math.hypot(q.x - g.player.x, q.z - g.player.z) < LIFE.far + 40)).toBe(true);
  });
  it('are all grown adults, none of them old', () => { for (let seed = 1; seed < 4000; seed++) { const k = lookFor({ seed, kind: 'civ' }); expect(k.shape.old ?? 0).toBeLessThanOrEqual(0.45); expect(k.tall).toBeGreaterThan(0.9); } });
});
describe('loaders', () => {
  it('have the box in their arms on the way over and not on the way back', () => {
    const g = cities.find(c => c.city.life!.spots.some(s => s.kind === 'haul'))!, s = g.city.life!.spots.find(q => q.kind === 'haul')!; go(g, s, 12);
    const seen = new Set<string>(); for (let i = 0; i < 600; i++) { run(g, 0.05); for (const a of folk(g).filter(a => a.title === 'the loader')) { if (a.carries) { expect(a.working).toBe(false); seen.add('loaded'); } else if (!a.working) seen.add('empty'); } }
    expect([...seen].sort()).toEqual(['empty', 'loaded']);
  });
});
describe('animals', () => {
  it('birds fly off when startled and come back', () => {
    const g = cities[0], c = g.city.life!.animals.find(q => q.kind === 'pigeons')!; go(g, { x: c.x + 15, z: c.z }, 12); run(g, 1); const mine = () => [...beasts(g)].map(b => b[0]).filter(b => b.kind === 'pigeons' && Math.hypot(b.hx - c.x, b.hz - c.z) < 6);
    expect(mine().length).toBe(c.n); startle(g, c, 12); expect(mine().every(b => b.mode === 'fly')).toBe(true); run(g, 3); expect(Math.max(...mine().map(b => b.y))).toBeGreaterThan(3); run(g, 40); expect(mine().filter(b => b.y < 0.5).length).toBeGreaterThan(c.n / 2);
  });
  it('rats keep to the night', () => { const g = cities[0], c = g.city.life!.animals.find(q => q.kind === 'rats')!, rats = () => [...beasts(g)].some(b => b[0].kind === 'rats'); go(g, { x: c.x + 30, z: c.z }, 12); run(g, 1); expect(rats()).toBe(false); g.sim.state.hour = 22; run(g, 1); expect(rats()).toBe(true); });
});
