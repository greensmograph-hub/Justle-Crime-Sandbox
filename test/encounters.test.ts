import { describe, expect, it } from 'vitest';
import { SMASH, breakingPlay, callingIn, strike } from '../src/game/breaking';
import { JACK, answerJack, jackAsking } from '../src/game/cartrouble';
import type { Game, Input } from '../src/game/game';
import { enterCar } from '../src/game/drive';
import { CHECKS } from '../src/tour/checks';
import { setScene, tourSim } from '../src/tour/run';
import { street } from './street';

const still: Input = { x: 0, z: 0, run: false, jump: false, brake: false, up: 0, crouch: false };
const run = (g: Game, seconds: number) => { for (let t = 0; t < seconds; t += 1 / 30) g.update(1 / 30, still); };
const scene = (id: string) => { const go = CHECKS.find(c => c.id === id)!.go!, g = street(0, tourSim(go)); setScene(g, go); return g; };
/** Runs until the hijackers are at the doors and waiting to be answered. */
const atTheWindow = () => { const g = scene('carjack'); for (let i = 0; i < 600 && !jackAsking(g); i++) g.update(1 / 30, still); expect(jackAsking(g)).toBeTruthy(); return g; };

describe('smashing a place up', () => {
  const inShop = () => {
    const g = scene('bust-up'), lot = g.sim.state.x.bust.jobs[0].lot, door = breakingPlay.markers!(g)[0];
    Object.assign(g.player, { x: door.x, z: door.z }); for (let i = 0; i < 60; i++) g.interiors.update(g.player); g.syncRooms(true);
    const q = g.hittable().find(p => p.site === 'shop' && p.id === lot)!; expect(q).toBeTruthy(); Object.assign(g.player, { x: (q.x0 + q.x1) / 2 + 0.6, z: (q.z0 + q.z1) / 2 });
    g.walls.clear = () => true; g.crowd.list = []; return { g, q, lot };
  };
  it('points at each thing to wreck once the player is close', () => {
    const { g, q } = inShop(); expect(breakingPlay.markers!(g).filter(m => m.kind === 'smash').length).toBe(2);
    strike(g, q, 200); expect(breakingPlay.markers!(g).filter(m => m.kind === 'smash').length).toBe(1);
  });
  it('gives the player time while somebody rings it in', () => {
    const { g, q } = inShop(); g.crowd.make('civ', g.player.x + 2, g.player.z, null).y = g.player.y;
    strike(g, q, 200); expect(g.wanted).toBe(0); expect(callingIn(g)).toBeGreaterThan(10);
    for (let t = 0; t < SMASH.call + 1; t++) breakingPlay.step!(g, 1); expect(g.wanted).toBe(1); expect(callingIn(g)).toBeNull();
  });
  it('loses them for a player who has left, and brings an officer who saw it at once', () => {
    const a = inShop(); a.g.crowd.make('civ', a.g.player.x + 2, a.g.player.z, null).y = a.g.player.y; strike(a.g, a.q, 200); a.g.player.x += SMASH.gone + 10;
    for (let t = 0; t < SMASH.call + 1; t++) breakingPlay.step!(a.g, 1); expect(a.g.wanted).toBe(0);
    const b = inShop(); b.g.crowd.make('cop', b.g.player.x + 4, b.g.player.z, null).y = b.g.player.y; strike(b.g, b.q, 200); expect(b.g.wanted).toBe(2); expect(callingIn(b.g)).toBeNull();
  });
});

describe('detectives in the van', () => {
  it('pull up and jump out after the bait car dies', () => {
    const g = scene('bait-car'), c = g.traffic.cars.find(q => q.mark?.bait)!; c.stolen = false; enterCar(g, Object.assign(c, { mode: 'traffic' })); g.wanted = 0; run(g, 6);
    const out = g.crowd.list.filter(a => a.kind === 'cop' && a.role === 'detective'), van = g.traffic.cars.find(q => q.mark?.watch)!;
    expect(out.length).toBe(2); expect(Math.hypot(van.x - c.x, van.z - c.z)).toBeLessThan(20);
  });
});

describe('two at the car doors', () => {
  it('can be fought for the car', () => {
    const g = atTheWindow(), c = g.driving!, two = jackAsking(g)!.who, health = g.sim.state.health;
    answerJack(g, 'fight'); expect(g.driving).toBeNull(); expect(g.sim.state.health).toBeLessThan(health); expect(two.every(a => a.mode === 'fight')).toBe(true);
    for (const a of two) g.crowd.hurt(a, 100, true); run(g, 0.2); expect(g.sim.state.stats.jackEscaped).toBe(1); expect(g.traffic.bought()).toBe(c); expect(g.sim.state.stats.jacked ?? 0).toBe(0);
  });
  it('take it if the player walks away from the fight', () => {
    const g = atTheWindow(); answerJack(g, 'fight'); g.player.x += JACK.left + 20; run(g, 0.2); expect(g.sim.state.stats.jacked).toBe(1);
  });
  it('can be outdriven, paid or given the keys', () => {
    const a = atTheWindow(); answerJack(a, 'floor', 0); expect(a.driving).toBeTruthy(); expect(a.sim.state.stats.jackEscaped).toBe(1);
    const b = atTheWindow(); answerJack(b, 'floor', 0.99); expect(b.driving).toBeNull(); expect(b.sim.state.stats.jacked).toBe(1);
    const p = atTheWindow(); p.sim.state.dirty = 500; answerJack(p, 'pay'); expect(p.sim.state.dirty).toBe(500 - JACK.pay); expect(p.driving).toBeTruthy();
    const k = atTheWindow(); answerJack(k, 'give'); expect(k.driving).toBeNull(); expect(k.sim.state.stats.jacked).toBe(1);
  });
});
