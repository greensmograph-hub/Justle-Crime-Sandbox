import { expect, it } from 'vitest';
import { Colliders } from '../src/game/physics';
import { Walker } from '../src/game/walker';
import { Fill } from '../src/game/craftRules';
import { Sim } from '../src/sim/sim';
import { generateCity, isWater, groundHeight, SEA } from '../src/world/city';

it('drops a walker into the water, keeps them in it, and lets them haul out', () => {
  const walls = new Colliders(), water = (x: number) => x > 0, body = new Walker(), p = { x: 1, y: 0, z: 0, yaw: Math.PI / 2, pitch: 0, vy: 0, bob: 0, lag: 0 };
  const f = { walls, laden: false, ground: (x: number) => (water(x) ? SEA : 0), water, sea: SEA }, still = { x: 0, z: 0, run: false, jump: false, crouch: false };
  for (let i = 0; i < 240; i++) body.step(p, still, 1 / 60, f);
  expect(body.swimming).toBe(true);
  expect(p.y + body.eye).toBeGreaterThan(SEA);
  expect(p.y).toBeLessThan(SEA - 1);
  // Facing away from the bank (yaw looks toward -x), swimming forward reaches it and stops.
  for (let i = 0; i < 240; i++) body.step(p, { ...still, z: -1 }, 1 / 60, f);
  expect(p.x).toBeGreaterThan(0);
  body.step(p, { ...still, jump: true }, 1 / 60, f);
  for (let i = 0; i < 120; i++) body.step(p, still, 1 / 60, f);
  expect(p.x).toBeLessThan(0); expect(p.y).toBeCloseTo(0); expect(body.swimming).toBe(false);
});

it('rings the hill maps with hills, and leaves older saves as they were', () => {
  for (const map of ['hills', 'forks'] as const) {
    const c = generateCity(7920, 9, map), n = 9;
    for (const b of c.blocks) if (b.kind === 'hill') expect(b.i === 0 || b.j === 0 || b.i === n - 1 || b.j === n - 1, `${map} ${b.i},${b.j}`).toBe(true);
    expect(c.ringed).toBe(true);
    // What a save from before the ring rebuilds: hills among the streets, and sea all round.
    const old = generateCity(7920, 9, map, false);
    expect(old.ringed).toBe(false);
    expect(old.blocks.some(b => b.kind === 'hill' && b.i > 0 && b.j > 0 && b.i < n - 1 && b.j < n - 1)).toBe(true);
    const fresh = new Sim(7920, { map, size: 9 });
    expect(new Sim(JSON.parse(JSON.stringify(fresh.snapshot()))).city.ringed).toBe(true);
  }
  const c = generateCity(1), w = generateCity(1, 7, 'river').water[0];
  expect(isWater(c, c.roadX[0] - 200, 0)).toBe(true);
  expect(groundHeight(generateCity(1, 7, 'river'), (w.x0 + w.x1) / 2, (w.z0 + w.z1) / 2)).toBe(SEA);
});

it('jars faster the longer the button is held', () => {
  const gaps = (job: Fill) => { job.press(true); const at: number[] = []; let was = 0; for (let t = 0; t < 240 && at.length < 6; t++) { job.step(1 / 120); if (job.level[0] > was) { at.push(t); was = job.level[0]; } } return at.slice(1).map((v, i) => v - at[i]); };
  const g = gaps(new Fill(true, 1, () => 0));
  expect(g[g.length - 1]).toBeLessThan(g[0]);
});
