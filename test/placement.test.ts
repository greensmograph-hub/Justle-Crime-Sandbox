import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import type { Game } from '../src/game/game';
import { GOODS, lookAround, looseSize, looseThings, shelvesNear } from '../src/game/security';
import { streetShopMesh } from '../src/game/surfaces';
import { lotFrame, streetShop, type Lot } from '../src/world/city';
import { levelY, planOf } from '../src/world/interior';
import { put, street } from './street';

const down = new THREE.Vector3(0, -1, 0), ray = new THREE.Raycaster();
/** Whether something is drawn right under every corner and the middle of a thing, as seen by a ray against the meshes. */
function held(meshes: THREE.Mesh[], x: number, y: number, z: number, hx: number, hz: number) {
  return [[0, 0], [-1, -1], [1, -1], [1, 1], [-1, 1]].every(([a, b]) => {
    ray.set(new THREE.Vector3(x + a * hx * 0.98, y + 0.01, z + b * hz * 0.98), down);
    const hit = ray.intersectObjects(meshes)[0]; return !!hit && hit.distance < 0.02;
  });
}
function check(g: Game, l: Lot, n: number, bad: string[]) {
  const floor = g.interiors.active.get(l.id)!.floors.get(n)!, meshes = [floor.mesh], shop = n === 0 ? streetShopMesh(l, levelY(0)) : null, what = `${g.city.seed}/${l.id} ${l.biz} floor ${n}`;
  if (shop) meshes.push(new THREE.Mesh(shop, floor.mesh.material));
  const places = new Set(planOf(g.city, l.id).levels.find(v => v.n === n)!.rooms.map(r => r.place));
  let loose = 0, shelves = 0;
  for (const q of looseThings(g).filter(q => places.has(q.place) && Math.abs(q.y - levelY(n)) < 1.5)) { const [hx, hz] = looseSize(q.item.thing.kind); loose++; if (!held(meshes, q.x, q.y, q.z, hx, hz)) bad.push(`${what}: ${q.item.thing.kind} in the air`); }
  if (n === 0) for (const q of shelvesNear(g).filter(q => q.place === l.id)) { shelves++; if (!held(meshes, q.x, q.y, q.z, q.turn ? GOODS.across : GOODS.along, q.turn ? GOODS.along : GOODS.across)) bad.push(`${what}: shelf goods in the air at ${(q.y - levelY(0)).toFixed(2)}`); }
  return { loose, shelves };
}

describe('loose things and shelf goods', () => {
  it('rest on something that is drawn, in every kind of shop and in homes', () => {
    const bad: string[] = [], kinds = new Map<string, number>(); let loose = 0, shelves = 0;
    for (const seed of [1, 7920, 23758]) {
      const g = street(seed), seen = new Map<string, number>();
      for (const l of g.city.lots) {
        const key = `${l.biz}`, n = streetShop(l) ? 0 : 1, want = l.biz ? 4 : 3; if (l.mark || l.slant || (!l.biz && l.floors < 2) || (seen.get(key) ?? 0) >= want) continue;
        if (l.biz && !streetShop(l)) continue;
        seen.set(key, (seen.get(key) ?? 0) + 1);
        const [x, z] = lotFrame(l).at(lotFrame(l).w / 2, 3); put(g, x, levelY(n), z); lookAround(g);
        if (!g.interiors.active.get(l.id)?.floors.has(n)) continue;
        const c = check(g, l, n, bad); loose += c.loose; shelves += c.shelves;
        if (l.biz && g.sim.state.biz.some(b => b.lot === l.id && b.faction !== 0 && b.status !== 'shut') && !['bank', 'checks', 'home', 'gallery'].includes(l.biz)) kinds.set(l.biz, (kinds.get(l.biz) ?? 0) + c.shelves);
      }
    }
    expect(bad.slice(0, 15), `${bad.length} of ${loose + shelves}`).toEqual([]);
    expect(loose).toBeGreaterThan(50); expect(shelves).toBeGreaterThan(100);
    // Every kind of shop still has somewhere to set its goods out.
    expect([...kinds].filter(([, n]) => !n)).toEqual([]);
  });
});
