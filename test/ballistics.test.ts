import { describe, expect, it } from 'vitest';
import { AIM, ballistic, fireAtPlayer, flyRounds, round } from '../src/game/ballistics';
import type { Game, Input } from '../src/game/game';
import { WEAPONS, giveWeapon } from '../src/sim/arms';
import { SIDEWALK } from '../src/world/city';
import { put, street } from './street';

const still: Input = { x: 0, z: 0, run: false, jump: false, brake: false, up: 0, crouch: false };
const run = (g: Game, seconds: number, i: Partial<Input> = {}) => { for (let t = 0; t < seconds; t += 1 / 60) g.update(1 / 60, { ...still, ...i }); };
/** The player on a pavement corner with a gun out, and an officer straight down the street from them. */
function range(away = 14, gun: 'pistol' | 'rifle' | 'shotgun' = 'pistol') {
  const g = street(1), b = g.city.blocks.filter(q => q.kind !== 'water' && q.kind !== 'hill').reduce((m, q) => (q.x1 - q.x0 > m.x1 - m.x0 ? q : m)), m = SIDEWALK / 2;
  put(g, b.x0 + m, 0.15, b.z0 + m); giveWeapon(g.sim, gun, 40); g.weapon = 2; g.player.yaw = -Math.PI / 2; g.player.pitch = 0;
  const a = g.crowd.make('cop', g.player.x + away, g.player.z, null); a.block = b.id; a.mode = 'held';
  return { g, a };
}

describe('aiming', () => {
  it('comes up while the button is held, and only for a gun', () => {
    const { g } = range(); run(g, 0.5, { aim: true }); expect(g.aiming).toBe(true); expect(g.ads).toBeGreaterThan(0.95);
    run(g, 0.5); expect(g.ads).toBeLessThan(0.05);
    g.weapon = 0; run(g, 0.3, { aim: true }); expect(g.aiming).toBe(false);
  });
  it('walks slower and does not sprint', () => {
    const far = (aim: boolean) => { const { g, a } = range(); g.crowd.list = g.crowd.list.filter(x => x !== a); const x = g.player.x; run(g, 1, { z: -1, run: true, aim }); return g.player.x - x; };
    expect(far(true)).toBeLessThan(far(false) * AIM.walk);
  });
});

describe('rounds', () => {
  it('take time to arrive and then hurt', () => {
    const { g, a } = range(20); run(g, 0.3, { aim: true }); const hp = a.hp;
    g.attack(); expect(g.rounds).toHaveLength(1); expect(a.hp).toBe(hp);
    run(g, 0.4, { aim: true }); expect(a.hp).toBeLessThan(hp); expect(g.rounds).toHaveLength(0);
  });
  it('drop, crossing the line of sight where the sights are set', () => {
    const b = ballistic('pistol');
    const height = (far: number) => { const r = round(0, 0, 0, 0, 0, b, { reach: 99, atPlayer: false, damage: 1, head: 1 }), t = far / -r.vz; return r.vy * t - 4.9 * t * t; };
    expect(height(b.zero)).toBeCloseTo(0, 2); expect(height(b.zero / 2)).toBeGreaterThan(0); expect(height(60)).toBeLessThan(-0.3);
  });
  it('stop at a wall', () => {
    const { g, a } = range(20); run(g, 0.3, { aim: true }); const hp = a.hp;
    g.walls.add(g.player.x + 8, g.player.z - 3, g.player.x + 8.5, g.player.z + 3, 0, 4);
    g.attack(); run(g, 0.4, { aim: true }); expect(a.hp).toBe(hp);
  });
  it('from the police reach a player who stands there, and miss one who has left', () => {
    const { g, a } = range(20); const health = g.sim.state.health;
    fireAtPlayer(g, a, 'pistol', true, 9); run(g, 0.4); expect(g.sim.state.health).toBeLessThan(health);
    const after = g.sim.state.health; fireAtPlayer(g, a, 'pistol', true, 9); g.player.z += 3; run(g, 0.4); expect(g.sim.state.health).toBe(after);
  });
  it('still find somebody walking across at twenty metres, and lose somebody sprinting', () => {
    const tries = (speed: number) => {
      const { g, a } = range(20); const { x, z } = g.player; let landed = 0;
      for (let i = 0; i < 10; i++) { Object.assign(g.player, { x, z }); g.sim.state.health = 100; g.body.vx = 0; g.body.vz = speed; fireAtPlayer(g, a, 'pistol', true, 9); for (let t = 0; t < 18; t++) { g.player.z += speed / 60; flyRounds(g, 1 / 60); } if (g.sim.state.health < 100) landed++; }
      return landed;
    };
    expect(tries(4)).toBe(10); expect(tries(8)).toBe(0);
  });
  it('that were never on target go past', () => {
    const { g, a } = range(15); const health = g.sim.state.health;
    for (let i = 0; i < 40; i++) fireAtPlayer(g, a, 'pistol', false, 9);
    run(g, 0.5); expect(g.sim.state.health).toBe(health);
  });
  it('that were on target nearly all land at fighting range', () => {
    for (const away of [5, 12, 21]) {
      const { g, a } = range(away); let landed = 0;
      for (let i = 0; i < 30; i++) { g.sim.state.health = 100; fireAtPlayer(g, a, 'pistol', true, 9); run(g, 0.3); if (g.sim.state.health < 100) landed++; }
      expect(landed, `${away} m`).toBe(30);
    }
  });
  it('hold tighter down the sights than from the hip', () => {
    const spread = (aim: boolean) => {
      const { g } = range(); g.crowd.list = []; let sum = 0;
      for (let i = 0; i < 200; i++) { run(g, WEAPONS.pistol.pause + 0.02, { aim }); g.rounds = []; g.sim.state.weapons.ammo = 9; g.cool = 0; g.attack(); const r = g.rounds[0]; sum += Math.abs(Math.atan2(r.vz, r.vx)); }
      return sum / 200;
    };
    expect(spread(true)).toBeLessThan(0.001); expect(spread(false)).toBeGreaterThan(0.004);
  });
});
