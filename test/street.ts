import * as THREE from 'three';
import type { Actor } from '../src/game/actors';
import { Game, type Hooks } from '../src/game/game';
import { Interiors } from '../src/game/interiors';
import { doorStep } from '../src/game/locks';
import { buildCity } from '../src/render/cityMesh';
import { Doors } from '../src/render/doors';
import { Glass } from '../src/render/glass';
import { Sim } from '../src/sim/sim';
import { SIDEWALK, blockAt } from '../src/world/city';

/** A canvas that swallows whatever is drawn on it, for the shop signs. */
const blank = (): unknown => new Proxy(() => {}, { get: (_, k) => (k === Symbol.toPrimitive ? () => 0 : k === 'width' ? 10 : blank()), set: () => true, apply: () => blank() });

/** The whole game without a screen: a real city with its walls, doors, furnished rooms and people, but nobody in the street until a test puts them there. */
export function street(seed: number, sim: Sim = new Sim(seed), lively = false) {
  const doc = globalThis as { document?: unknown }, had = doc.document; doc.document = { createElement: () => blank() };
  const hooks = new Proxy({}, { get: () => () => {} }) as Hooks, g = new Game(sim, hooks), mat = new THREE.MeshBasicMaterial(), glass = new Glass(3000);
  buildCity(g.city, mat, g.walls, glass); doc.document = had;
  const doors = new Doors(g.city, mat, g.walls, glass);
  g.start(doors, new Interiors(g.city, mat, g.walls, doors, { owned: p => g.sim.bizAt(p)?.status === 'owned', arrive: (n, l, s) => g.arrive(n, l, s), leave: n => g.leave(n) }));
  if (!lively) g.city.life = undefined;
  (g.crowd as unknown as { populate(): void }).populate = () => {};
  return g;
}
export function put(g: Game, x: number, y: number, z: number) {
  Object.assign(g.player, { x, y, z }); g.crowd.list = []; g.interiors.clear();
  for (let i = 0; i < 12; i++) g.interiors.update(g.player);
}
/** An officer on the pavement corner nearest to this distance from the player. */
export function officer(g: Game, away: number): Actor {
  const p = g.player, m = SIDEWALK / 2, spots = g.city.blocks.flatMap(b => [[b.x0 + m, b.z0 + m], [b.x1 - m, b.z0 + m], [b.x1 - m, b.z1 - m], [b.x0 + m, b.z1 - m]]);
  const off = (s: number[]) => Math.abs(Math.hypot(s[0] - p.x, s[1] - p.z) - away), [x, z] = spots.reduce((a, b) => (off(a) < off(b) ? a : b)), a = g.crowd.make('cop', x, z, null);
  a.block = blockAt(g.city, x, z)!.id; a.mode = 'walk'; a.tx = x; a.tz = z; return a;
}
/** Runs the people and the doors, and nothing else. */
export function pass(g: Game, dt = 1 / 30) { g.interiors.update(g.player); g.crowd.update(dt); doorStep(g, dt); }
