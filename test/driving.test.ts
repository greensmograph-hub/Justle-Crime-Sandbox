import { expect, it } from 'vitest';
import { KINDS, SPECS, bounce, driveCar, type CarKind, type Motion, type Pedals } from '../src/game/carPhysics';
import { LEADS, SlimJim, WireUp } from '../src/game/theft';
import { isDoor, partsOf, swing, trunk, turnHinges, type Doored } from '../src/game/carDoors';
import { DATA } from '../src/render/carData';
import { KIND } from '../src/render/vehicles';
import { UNIT, loadCars } from '../src/render/carModels';

const car = (kind: CarKind, v = 0): Motion => ({ kind, x: 0, z: 0, yaw: 0, vx: 0, vz: -v, spin: 0, speed: v, steer: 0, y: 0, pitch: 0, roll: 0, vy: 0, vp: 0, vr: 0, turnF: 0, turnR: 0, skid: 0, braking: false, reversing: false, damage: 0 });
const REST: Pedals = { gas: 0, steer: 0, handbrake: false, burnout: false };
function run(c: Motion, seconds: number, p: Partial<Pedals>, each?: () => void) { for (let i = 0; i < seconds * 60; i++) { driveCar(c, SPECS[c.kind], { ...REST, ...p }, 1 / 60); each?.(); } }
/** Degrees between where the car points and where it goes. */
const slide = (c: Motion) => { const s = Math.sin(c.yaw), k = Math.cos(c.yaw), u = -c.vx * s - c.vz * k, w = c.vx * k - c.vz * s; return Math.hypot(u, w) < 3 ? 0 : (Math.abs(Math.atan2(w, u)) * 180) / Math.PI; };
const turned = (c: Motion) => (Math.abs(c.yaw) * 180) / Math.PI;

// Motorcycles stay planted: motorcycles.test.ts has how they turn.
it.each(KINDS.filter(k => !SPECS[k].bike))('%s swings round on the handbrake, slides under power, and can be caught', kind => {
  const quarter = car(kind, 12); run(quarter, 0.9, { steer: 1, handbrake: true }); run(quarter, 0.6, { gas: 1 });
  expect(turned(quarter)).toBeGreaterThan(kind === 'limo' ? 55 : 70);
  const drift = car(kind, 19); let most = 0; run(drift, 2.5, { gas: 1, steer: 1 }, () => { most = Math.max(most, slide(drift)); });
  expect(most).toBeGreaterThan(10); expect(most).toBeLessThan(40);
  run(drift, 1.2, { gas: 1 }); expect(slide(drift)).toBeLessThan(4); expect(Math.abs(drift.spin)).toBeLessThan(0.15);
});
it.each(KINDS)('%s goes, stops, reverses and settles', kind => {
  const c = car(kind); run(c, 15, { gas: 1 }); expect(c.speed).toBeGreaterThan(SPECS[kind].top * 0.9); expect(c.speed).toBeLessThanOrEqual(SPECS[kind].top); expect(Math.abs(c.x)).toBeLessThan(0.01);
  run(c, 3.2, {}); run(c, 3, { gas: -1 }); run(c, 3, { gas: -1 }); expect(c.speed).toBeLessThan(SPECS[kind].pedal ? -1 : -3); // A bicycle is only walked backward.
  run(c, 8, {}); expect(Math.hypot(c.vx, c.vz)).toBeLessThan(0.05); expect(Math.abs(c.pitch) + Math.abs(c.roll) + Math.abs(c.y)).toBeLessThan(0.01);
});
it('handles the same at any frame rate', () => {
  const end = [30, 144].map(fps => { const c = car('sedan', 14); for (let i = 0; i < fps * 2; i++) driveCar(c, SPECS.sedan, { gas: 1, steer: 0.6, handbrake: false, burnout: false }, 1 / fps); return c; });
  expect(Math.hypot(end[0].x - end[1].x, end[0].z - end[1].z)).toBeLessThan(1.5);
});
it('turns away from the side that was hit', () => {
  const c = car('sedan', 10); bounce(c, 1.4, 1, 0, 6, 0); expect(c.spin).toBeLessThan(0); expect(c.vx).toBeGreaterThan(0); // pushed right at the nose, so it turns right
  const wall = car('sedan', 10); expect(bounce(wall, 1.4, 0, 1)).toBeCloseTo(10); expect(wall.vz).toBeGreaterThan(-0.1);
});
it('keeps car models light, whole and the size they drive at', async () => {
  const m = await loadCars(); expect(DATA.length).toBeLessThan(230_000); expect(m.layers).toBeLessThanOrEqual(48); // 36 car skins and 9 motorcycle ones
  for (const [name, k] of Object.entries(m.kinds)) {
    const s = SPECS[name as CarKind], tris = (g: { index: { count: number } | null } | null) => (g?.index?.count ?? 0) / 3, box = (k.whole.computeBoundingBox(), k.whole.boundingBox!);
    expect(tris(k.whole), name).toBeLessThanOrEqual(850); expect(tris(k.far), name).toBeLessThanOrEqual(1100); expect(tris(k.whole)).toBe(tris(k.open) + k.parts.reduce((a, g) => a + tris(g), 0));
    // The model fits the box it crashes with, give or take a mirror or a roof rack.
    expect(Math.abs((box.max.z - box.min.z) * UNIT - s.len), name).toBeLessThan(0.3); expect((box.max.x - box.min.x) * UNIT - s.wide, name).toBeLessThan(0.5); if (name !== 'wreck' && !s.bike) expect(box.min.y * UNIT, name).toBeGreaterThan(0.05);
    for (const g of [k.whole, k.open, k.inside, ...k.parts]) if (g) expect(Math.max(...g.index!.array)).toBeLessThan(g.attributes.position.count);
    for (const skin of KIND[name].skins) expect(skin).toBeLessThan(m.layers);
  }
});
it.each(KINDS.filter(k => !SPECS[k].bike))('%s has working doors, and a trunk unless it is the old timer', kind => {
  const parts = partsOf(kind); expect(parts.filter(p => isDoor(p) && p.row === 0).map(p => p.side).sort()).toEqual([-1, 1]); expect(parts.some(trunk)).toBe(kind !== 'vintage');
  const c: Doored = { kind, hinges: null }; let shut = 0; const run = (t: number) => { for (let i = 0; i < t * 60; i++) turnHinges(c, 1 / 60, () => shut++); };
  swing(c, isDoor, true, 0.5); run(0.4); expect(c.hinges!.filter(h => h.at > 0.9).length).toBe(parts.filter(isDoor).length); run(1.5); expect(c.hinges).toBeNull(); expect(shut).toBe(parts.filter(isDoor).length);
  swing(c, () => true, true); run(20); expect(c.hinges!.every(h => h.at > 0.99)).toBe(true); swing(c, () => true, false); run(1); expect(c.hinges).toBeNull();
});

/** Repeatable numbers for the puzzles. */
const dice = (n: number) => () => (n = (n * 16807) % 2147483647) / 2147483647;
it('opens a door only when the rod is on the link, and sets the alarm off after three misses', () => {
  for (let seed = 1; seed < 60; seed++) for (const lock of [0.1, 0.8]) {
    const j = new SlimJim(lock, dice(seed * 77)); expect(Math.abs(j.rod - j.link)).toBeGreaterThan(j.tight);
    j.press(true); for (let i = 0; i < 40; i++) j.step(1 / 60); j.press(false); expect(j.strikes).toBe(1);
    j.slide((j.link - j.rod) / 0.0011); expect(j.rod).toBeCloseTo(j.link); j.press(true); let o = null; for (let i = 0; i < 90 && !o; i++) o = j.step(1 / 60); expect(o).toBe('won');
  }
  const bad = new SlimJim(0.5, dice(5)); let o = null; for (let k = 0; k < 3; k++) { bad.press(true); for (let i = 0; i < 40 && !o; i++) o = bad.step(1 / 60); bad.press(false); } expect(o ?? bad.done).toBe('lost');
});
it('starts once the right two leads are joined and the starter is let go in time', () => {
  for (let seed = 1; seed < 60; seed++) {
    const j = new WireUp(seed % 2 ? 0.1 : 0.8, dice(seed * 31)); expect([...j.ends].sort()).toEqual(LEADS.slice(0, j.ends.length).map((_, i) => i));
    for (const lead of [0, 1]) { const at = j.ends.indexOf(lead); for (let i = 0; i < 9 && j.at !== at; i++) j.nudge(Math.sign(at - j.at)); j.press(true); j.press(false); }
    expect(j.cranking).toBe(true); expect(j.turning).toBe(false); expect(j.strikes).toBe(0);
    j.press(true); while (j.revs < (j.zone[0] + j.zone[1]) / 2) j.step(1 / 60); j.press(false); expect(j.done).toBe('won');
  }
});
