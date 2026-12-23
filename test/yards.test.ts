import { describe, expect, it } from 'vitest';
import { Crowd } from '../src/game/actors';
import { Colliders } from '../src/game/physics';
import type { Game } from '../src/game/game';
import { MeshBuilder } from '../src/render/mesh';
import { streetProp } from '../src/render/street';
import { SIDEWALK, generateCity, lotHeight, type City } from '../src/world/city';

const SEEDS = [1, 7920, 23758], isFence = (p: { kind: string }) => p.kind === 'fence';

describe('fences and walls', () => {
  it('stay off pavements, away from buildings and clear of parked cars', () => {
    for (const seed of SEEDS) {
      const c = generateCity(seed), all = c.props.filter(isFence); expect(all.length).toBeGreaterThan(40);
      for (const p of all) {
        const half = p.fence === 'brick' ? 2.15 : p.fence === 'slabs' ? 1.53 : 1.34, w = p.face! < 2 ? half : 0.15, d = p.face! < 2 ? 0.15 : half, at = `${seed}: ${p.fence} at ${p.x.toFixed(1)}, ${p.z.toFixed(1)}`;
        const b = c.blocks.find(q => p.x > q.x0 && p.x < q.x1 && p.z > q.z0 && p.z < q.z1)!; expect(b, at).toBeTruthy();
        expect(p.x - w - b.x0 > SIDEWALK && b.x1 - p.x - w > SIDEWALK && p.z - d - b.z0 > SIDEWALK && b.z1 - p.z - d > SIDEWALK, `${at} is on the pavement`).toBe(true);
        for (const l of c.lots) if (l.block === b.id) expect(p.x + w < l.x0 - 1.8 || p.x - w > l.x1 + 1.8 || p.z + d < l.z0 - 1.8 || p.z - d > l.z1 + 1.8, `${at} crowds lot ${l.id}`).toBe(true);
        for (const q of c.parked) expect(Math.abs(q.x - p.x) > w + 2.5 || Math.abs(q.z - p.z) > d + 2.5, `${at} is in a parking space`).toBe(true);
      }
    }
  });
  it('let the police through to somebody hiding behind them', () => {
    let tries = 0; const lost: string[] = [];
    for (const [seed, late] of SEEDS.flatMap(s => [[s, false], [s, true]] as const)) {
      const city = late ? generateCity(seed, 7, 'classic', true, true, 'metro', null, true, true) : generateCity(seed);
      for (const b of city.blocks) {
        const mine = city.props.filter(p => isFence(p) && p.x > b.x0 && p.x < b.x1 && p.z > b.z0 && p.z < b.z1); if (!mine.length) continue;
        const walls = wallsOf(city, b), p = mine[mine.length >> 1];
        for (const s of [1.2, -1.2, 7, -7]) {
          const to = { x: p.x + (p.face! < 2 ? 0 : s), z: p.z + (p.face! < 2 ? s : 0) }, free = { ...to }; if (walls.resolve(free, 0.3, 0.15)) continue; // nobody can stand there
          for (const from of [{ x: b.x0 + 1.5, z: b.z0 + 1.5 }, { x: b.x1 - 1.5, z: b.z1 - 1.5 }]) { tries++; if (!caught(city, walls, from, to)) lost.push(`${seed}: block ${b.id} (${b.kind}), hiding at ${to.x.toFixed(1)}, ${to.z.toFixed(1)}`); }
        }
      }
    }
    expect(tries).toBeGreaterThan(500); expect(lost.length / tries, lost.join('\n')).toBeLessThan(0.01);
  }, 60000);
});

function wallsOf(city: City, b: City['blocks'][number]) {
  const walls = new Colliders(), m = new MeshBuilder();
  for (const p of city.props) if (p.x > b.x0 - 9 && p.x < b.x1 + 9 && p.z > b.z0 - 9 && p.z < b.z1 + 9) streetProp(m, p, walls, false);
  for (const l of city.lots) if (l.block === b.id) walls.add(l.x0, l.z0, l.x1, l.z1, 0, lotHeight(l)); return walls;
}
/** Whether an officer gets to somebody within 40 seconds. */
function caught(city: City, walls: Colliders, from: { x: number; z: number }, to: { x: number; z: number }) {
  const g = { city, walls, roomAt: () => null, player: { ...to, y: 0.15 } } as unknown as Game, crowd = new Crowd(g) as unknown as { chase(a: object, x: number, z: number, speed: number, dt: number): void };
  const a = { x: from.x, z: from.z, y: 0.15, yaw: 0, walk: 0, swing: 0, via: null };
  for (let t = 0; t < 40; t += 1 / 30) { crowd.chase(a, to.x, to.z, 4.4, 1 / 30); walls.resolve(a, 0.3, a.y); if (Math.hypot(a.x - to.x, a.z - to.z) < 1.7 && walls.clear(a.x, a.z, to.x, to.z, 0.15)) return true; }
  return false;
}
