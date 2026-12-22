import { describe, expect, it } from 'vitest';
import { Colliders } from '../src/game/physics';
import { Walker, type Stance, type Steer } from '../src/game/walker';

const still: Steer = { x: 0, z: 0, run: false, jump: false, crouch: false }, ahead = { ...still, z: -1 };
/** A flat floor at 0. The player starts at the origin looking along -z. */
function world(fps = 60, laden = false) {
  const walls = new Colliders(), p: Stance = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0, vy: 0, bob: 0, lag: 0 }, body = new Walker(), log = { steps: 0, hurt: 0, high: 0 };
  const go = (i: Steer, seconds: number) => { for (let n = Math.round(seconds * fps); n > 0; n--) { body.step(p, i, 1 / fps, { walls, laden, ground: () => 0, foot: () => { log.steps++; }, hurt: h => { log.hurt += h; } }); log.high = Math.max(log.high, p.y); } };
  go(still, 0.1); return { walls, p, body, log, go };
}

describe('moving on foot', () => {
  it('builds up speed and comes to rest quickly, at any frame rate', () => {
    const ran = [30, 60, 144].map(fps => {
      const w = world(fps); w.go(ahead, 1 / 30); expect(w.body.speed).toBeLessThan(2); w.go(ahead, 1); expect(w.body.speed).toBeCloseTo(4, 1);
      w.go({ ...ahead, run: true }, 2); expect(w.body.speed).toBeCloseTo(6.6, 1); const far = -w.p.z; w.go(still, 0.5); expect(w.body.speed).toBeLessThan(0.1); return far;
    });
    expect(Math.max(...ran) - Math.min(...ran)).toBeLessThan(0.4);
  });
  it('sprints forwards only, and goes slower backwards and with full arms', () => {
    const back = world(); back.go({ ...still, z: 1, run: true }, 1); expect(back.body.speed).toBeLessThan(3.5);
    const full = world(60, true); full.go(ahead, 1); expect(full.body.speed).toBeCloseTo(3.28, 1);
  });
  it('slides along a wall instead of sticking to it', () => {
    const w = world(); w.walls.add(-20, -2, 20, -1); w.go({ ...ahead, x: 1 }, 2);
    expect(w.p.x).toBeGreaterThan(4); expect(w.p.z).toBeCloseTo(-0.65, 2);
  });
  it('jumps once per press, a little after an edge, and higher when held', () => {
    const w = world(); w.go({ ...still, jump: true }, 2); const held = w.log.high; expect(held).toBeGreaterThan(0.75); expect(w.p.y).toBe(0);
    w.log.high = 0; w.go({ ...still, jump: true }, 1); expect(w.log.high).toBe(0);
    w.go(still, 0.1); w.go({ ...still, jump: true }, 0.03); w.go(still, 1); expect(w.log.high).toBeGreaterThan(0.3); expect(w.log.high).toBeLessThan(held - 0.15);
    const e = world(); e.walls.add(-5, -1, 5, 5, -1, 3); e.p.y = 3; e.go(still, 0.1); while (e.body.grounded) e.go(ahead, 1 / 60); e.log.high = 0; e.go({ ...ahead, jump: true }, 0.3); expect(e.log.high).toBeGreaterThan(3.4);
  });
  it('bumps its head without being thrown sideways', () => {
    const w = world(); w.walls.add(-3, -3, 3, 3, 1.95, 3); w.go({ ...still, jump: true }, 1);
    expect(w.log.high).toBeLessThanOrEqual(0.26); expect(Math.hypot(w.p.x, w.p.z)).toBeLessThan(0.001);
  });
  it('crouches under low things and stays down until there is room', () => {
    const w = world(); w.walls.add(-3, -4, 3, -1, 1.3, 3); w.go(ahead, 1.5); expect(w.p.z).toBeGreaterThan(-0.7);
    w.go({ ...ahead, crouch: true }, 1); expect(w.p.z).toBeLessThan(-1.5); w.go(still, 0.5); expect(w.body.crouched).toBe(true); expect(w.p.z).toBeLessThan(-1);
    w.go(ahead, 3); expect(w.body.crouched).toBe(false); expect(w.p.z).toBeLessThan(-4);
  });
  it('slides out of a sprint, then ends in a crouch', () => {
    const w = world(); w.go({ ...ahead, run: true }, 1.5); const z = w.p.z; w.go({ ...ahead, run: true, crouch: true }, 0.3); expect(w.body.slide).toBeGreaterThan(0); expect(z - w.p.z).toBeGreaterThan(1.9);
    w.go({ ...ahead, crouch: true }, 2); expect(w.body.slide).toBe(0); expect(w.body.speed).toBeCloseTo(2, 1);
  });
  it('climbs a ledge at chest height, and nothing taller or with no room on top', () => {
    const up = (h: number, lid = 99, laden = false) => { const w = world(60, laden); w.walls.add(-3, -4, 3, -1, 0, h); if (lid < 99) w.walls.add(-3, -4, 3, -1, lid, lid + 1); w.go(ahead, 0.6); w.go({ ...ahead, jump: true }, 0.8); w.go(still, 0.4); return w; };
    const w = up(1.3); expect(w.p.y).toBeCloseTo(1.3); expect(w.p.z).toBeLessThan(-1); expect(w.body.crouched).toBe(false);
    expect(up(2.6).p.y).toBe(0); expect(up(1.3, 2).p.y).toBe(0); expect(up(1.3, 99, true).p.y).toBe(0);
  });
  it('catches a ledge in the middle of a jump', () => {
    const w = world(); w.walls.add(-3, -6, 3, -2, 0, 2.1); w.go(ahead, 0.25); w.go({ ...ahead, jump: true }, 1.2); w.go(still, 0.5); expect(w.p.y).toBeCloseTo(2.1);
  });
  it('walks up stairs with the view gliding rather than jumping', () => {
    const w = world(); for (let i = 0; i < 12; i++) w.walls.add(-1, -1 - (i + 1) * 0.28, 1, -1 - i * 0.28, 0, (i + 1) * 0.2);
    let last = 0, worst = 0; for (let i = 0; i < 70; i++) { w.go(ahead, 1 / 60); const y = w.p.y + w.p.lag; worst = Math.max(worst, Math.abs(y - last)); last = y; }
    expect(w.p.y).toBeGreaterThan(1.9); expect(worst).toBeLessThan(0.1);
  });
  it('is hurt by a long fall but not by a floor and a bit', () => {
    const fall = (h: number) => { const w = world(); w.p.y = h; w.go(still, 3); expect(w.p.y).toBe(0); return w.log.hurt; };
    expect(fall(3.6)).toBe(0); expect(fall(6.5)).toBeGreaterThan(15); expect(fall(14)).toBeGreaterThan(90);
  });
  it('forgets its momentum when something else moves the player', () => {
    const w = world(); w.go({ ...ahead, run: true }, 1); w.p.x = 40; w.go(still, 1 / 60); expect(w.body.speed).toBe(0);
  });
  it('takes evenly spaced footsteps', () => { const w = world(); w.go(ahead, 5); expect(w.log.steps).toBeGreaterThan(9); expect(w.log.steps).toBeLessThan(15); });
});
