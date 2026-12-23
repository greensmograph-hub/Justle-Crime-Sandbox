import { describe, expect, it, vi } from 'vitest';
import { SPECS, driveCar, type Motion } from '../src/game/carPhysics';
import { enterCar } from '../src/game/drive';
import type { Game, Input } from '../src/game/game';
import type { Car } from '../src/game/traffic';
import { loadCars } from '../src/render/carModels';
import { META } from '../src/render/carData';
import { CHOP_PAY, carWorth } from '../src/sim/data';
import { FIRE, SHARE, batter, burnOut, faults, fireOdds, fresh, harmFor, lostTires, type Harm } from '../src/sim/damage';
import { me } from '../src/sim/needs';
import { keepStolen, mendAt } from '../src/sim/routes';
import { Sim, type State } from '../src/sim/sim';
import { CHECKS } from '../src/tour/checks';
import { setScene, tourSim } from '../src/tour/run';
import { checkOver } from '../src/ui/damage';
import { street } from './street';

const still: Input = { x: 0, z: 0, run: false, jump: false, brake: false, up: 0, crouch: false };
const scene = (id: string) => { const go = CHECKS.find(c => c.id === id)!.go!, g = street(0, tourSim(go)); setScene(g, go); return g; };
const run = (g: Game, seconds: number, i: Partial<Input> = {}) => { for (let t = 0; t < seconds; t += 1 / 30) g.update(1 / 30, { ...still, ...i }); };
const S = SPECS.sedan, total = (d: number, h?: Harm) => faults(d, h).reduce((n, f) => n + f.share, 0);
const bare = (tires: number[], v = 0, damage = 0): Motion => ({ kind: 'sedan', x: 0, z: 0, yaw: 0, vx: 0, vz: -v, spin: 0, speed: v, steer: 0, y: 0, pitch: 0, roll: 0, vy: 0, vp: 0, vr: 0, turnF: 0, turnR: 0, skid: 0, braking: false, reversing: false, damage, harm: { ...fresh(), tires } });
const drive = (c: Motion, seconds: number, gas = 1, steer = 0) => { for (let i = 0; i < seconds * 60; i++) driveCar(c, SPECS[c.kind], { gas, steer, handbrake: false, burnout: false }, 1 / 60); return c; };

describe('where the damage is', () => {
  it('dents where it was hit, cracks and then smashes that side, and takes the tire nearest', () => {
    const h = fresh(); let d = 0; const knock = (x: number, z: number, hit = 13) => batter(h, S, d = Math.min(1, d + (hit - 3.5) * 0.013), hit, x, z);
    expect(knock(-0.8, -0.95).glass).toEqual([0]); expect(h.glass).toEqual([1, 0, 0, 0]); expect(h.dents).toHaveLength(1); expect(h.dents[0].deep).toBeGreaterThan(0.1);
    expect(knock(-0.8, -0.95).glass).toEqual([0]); expect(h.glass[0]).toBe(2); expect(h.dents).toHaveLength(1);
    let n = 2; while (!h.tires.some(t => t >= 1) && n < 12) { knock(-0.8, -0.95); n++; }
    expect(h.tires.map(t => t >= 1)).toEqual([true, false, false, false]); expect(n).toBeLessThan(7);
    knock(1, 0); expect(h.glass[3]).toBe(1); expect(h.dents).toHaveLength(2);
  });
  it('leaves glass and tires alone in a bump', () => { const h = fresh(); for (let i = 0; i < 6; i++) batter(h, S, 0.3, 4.5, 0, -1); expect(h.glass).toEqual([0, 0, 0, 0]); expect(h.tires).toEqual([0, 0, 0, 0]); expect(h.dents).toHaveLength(1); });
  it('always adds up to the damage, whatever happens to the car', () => {
    let seed = 5; const r = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let k = 0; k < 40; k++) {
      const h = fresh(); let d = 0;
      for (let i = 0; i < 25; i++) { const hit = 4 + r() * 18; d = Math.min(1, d + (hit - 3.5) * 0.013); batter(h, S, d, hit, r() * 2 - 1, r() * 2 - 1); expect(total(d, h)).toBeGreaterThan(d - 0.005); expect(total(d, h)).toBeLessThan(d + 1e-6); }
      burnOut(h); expect(total(1, h)).toBeCloseTo(1); expect(h.dents.length).toBeLessThanOrEqual(8);
    }
    for (let d = 0; d <= 1; d += 0.05) for (let s = 0; s < 20; s++) { const h = harmFor(d, s); expect(lostTires(h)).toBe(0); expect(total(d, h)).toBeLessThan(d + 1e-6); }
  });
});

describe('driving a broken car', () => {
  it('is slower and pulls towards a missing tire, but can be held straight', () => {
    const whole = drive(bare([0, 0, 0, 0]), 14), left = drive(bare([1, 0, 0, 0]), 14), right = drive(bare([0, 1, 0, 0]), 14), none = drive(bare([1, 1, 1, 1]), 14);
    expect(left.yaw).toBeGreaterThan(0.3); expect(right.yaw).toBeCloseTo(-left.yaw, 3); expect(Math.abs(whole.yaw)).toBeLessThan(0.01);
    expect(left.speed).toBeLessThan(whole.speed * 0.93); expect(none.speed).toBeLessThan(whole.speed * 0.7);
    const held = drive(bare([1, 0, 0, 0], 12), 3, 1, 0.12); expect(Math.abs(held.yaw)).toBeLessThan(Math.abs(drive(bare([1, 0, 0, 0], 12), 3).yaw));
    if (import.meta.env.VITE_SHOW) console.log({ whole: whole.speed, left: left.speed, none: none.speed, yaw3: drive(bare([1, 0, 0, 0], 12), 3).yaw, held: held.yaw });
  });
  it('still crawls on four rims, and not at all once burned out', () => {
    for (const kind of ['sedan', 'truck', 'icecream'] as const) { const c = { ...bare([1, 1, 1, 1], 0, 1), kind }; expect(drive(c, 8).speed).toBeGreaterThan(3); expect(drive({ ...bare([1, 1, 1, 1], 0, 1), kind }, 6, -1).speed).toBeLessThan(-1); }
    const shell = bare([1, 1, 1, 1], 0, 1); shell.harm!.burnt = true; expect(Math.abs(drive(shell, 4).speed)).toBeLessThan(0.05);
  });
  it('drops the corner that lost its tire', () => {
    const g = scene('car-damage'), c = g.lastCar!; c.harm.tires = [1, 0, 0, 0]; g.traffic.look(c, c.harm); expect(c.roll).toBeGreaterThan(0.01); expect(c.pitch).toBeLessThan(-0.01);
  });
});

describe('in the street', () => {
  const ram = (g: Game, c: Car, hit: number, times: number) => { for (let i = 0; i < times; i++) { const sn = Math.sin(c.yaw), cs = Math.cos(c.yaw); c.dent = 0; g.traffic.knock(c, hit, 1.5, sn * 0.8 + cs * 0.6, cs * 0.8 - sn * 0.6); } };
  it('sheds a tire that rolls away and falls over', () => {
    const g = scene('car-damage'), c = g.lastCar!; enterCar(g, c); expect(g.driving).toBe(c); ram(g, c, 13, 3);
    expect(c.harm.tires[0]).toBe(1); expect(g.traffic.tires).toHaveLength(1); const t = g.traffic.tires[0], from = [t.x, t.z]; vi.spyOn(Math, 'random').mockReturnValue(0.99); run(g, 9); vi.restoreAllMocks();
    expect(Math.hypot(t.x - from[0], t.z - from[1])).toBeGreaterThan(1); expect(t.lean).toBeCloseTo(Math.PI / 2, 1); expect(t.y).toBeLessThan(0.4);
  });
  it('dents the other car too, and never strands traffic', () => {
    const g = scene('car-damage'), other = g.traffic.cars.find(c => c.kind === 'taxi' && c.mode === 'parked')!, me = g.lastCar!; enterCar(g, me);
    Object.assign(me, { x: other.x + Math.sin(other.yaw) * 6, z: other.z + Math.cos(other.yaw) * 6, yaw: other.yaw, vx: -Math.sin(other.yaw) * 14, vz: -Math.cos(other.yaw) * 14 }); run(g, 0.6);
    expect(other.damage).toBeGreaterThan(0.02); expect(other.harm.dents[0].z).toBeGreaterThan(0.7); expect(me.harm.dents.length).toBeGreaterThan(0);
    const t = g.traffic.cars.find(c => c.mode === 'traffic')!; ram(g, t, 15, 12); expect(lostTires(t.harm)).toBe(0);
  });
  it('can catch fire once badly damaged, burns the driver, and leaves a shell with nothing in the trunk', () => {
    expect(fireOdds(0.69, 1)).toBe(0); expect(fireOdds(1, FIRE.knock)).toBe(FIRE.knock);
    const g = scene('wreck'), c = g.lastCar!; enterCar(g, c); expect(g.sim.state.trunk).toHaveLength(3); g.traffic.ignite(c); run(g, 3); expect(g.sim.state.health).toBe(100); run(g, 7); expect(g.sim.state.health).toBeLessThan(80); expect(g.driving).toBe(c); expect(g.sim.state.trunk).toHaveLength(3);
    g.sim.state.health = 100; run(g, 11); expect(c.harm.burnt).toBe(true); expect(c.damage).toBe(1); expect(g.driving).toBeNull(); expect(g.sim.state.trunk).toHaveLength(0);
    const at = { x: c.x + Math.cos(c.yaw) * 1.8, z: c.z - Math.sin(c.yaw) * 1.8 }; Object.assign(g.player, at); expect(g.targets().some(t => t.label === 'Drive')).toBe(false); expect(g.targets().some(t => t.label.startsWith('Burned out'))).toBe(true);
  });
  it('lets the player save the load from a burning car', () => {
    const g = scene('wreck'), c = g.lastCar!; g.traffic.ignite(c); g.sim.state.trunk = []; run(g, FIRE.length + 1); expect(c.harm.burnt).toBe(true); expect(g.sim.state.health).toBe(100);
  });
  it('keeps the damage through a save, and gives older saves a likely look', () => {
    const g = scene('car-sale'), saved = JSON.parse(JSON.stringify(g.snapshot())) as State; expect(saved.car!.harm).toEqual(g.lastCar!.harm);
    expect(street(0, new Sim(JSON.parse(JSON.stringify(saved)))).lastCar!.harm).toEqual(g.lastCar!.harm);
    delete saved.car!.harm; const old = street(0, new Sim(saved)).lastCar!; expect(old.damage).toBeCloseTo(0.35); expect(old.harm.dents.length).toBeGreaterThan(0);
  });
});

describe('what a garage makes of it', () => {
  it('lists every fault, and the list comes to what the offer is down by', () => {
    const g = scene('car-sale'), c = g.lastCar!, car = { damage: c.damage, harm: c.harm, seen: c.seen }, mid = (CHOP_PAY[0] + CHOP_PAY[1]) / 2, rows = checkOver(car, mid), off = rows.flatMap(r => ('mem' in r ? [+r.mem[0].replace(/[^\d]/g, '')] : []));
    const said = rows.flatMap(r => ('mem' in r ? [r.mem[1]] : [])); expect(said).toEqual(expect.arrayContaining(['One tire missing', 'Left windows smashed', 'Windscreen cracked', 'People saw it being taken']));
    expect(Math.abs(mid - off.reduce((a, b) => a + b, 0) - mid * carWorth(car))).toBeLessThan(4);
    const b = g.sim.state.biz.find(b => ['garage', 'chop'].includes(g.sim.kind(b)) && g.sim.canDeal(b))!; const r = g.sim.chopCar(b, { ...car, harm: { ...c.harm, fire: 2 } }); expect(r.ok).toBe(false); expect(g.sim.chopCar(b, car).text).toMatch(/tire missing/);
  });
  it('puts everything right when it mends one', () => {
    const s = new Sim(3); s.state.people.find(p => p.job === 'street')!.crew = 'idle'; const h = harmFor(0.5, 1); h.tires[2] = 1; const kept = { kind: 'sedan', color: 1, damage: 0.5, harm: h, x: 0, z: 0, yaw: 0 };
    expect(keepStolen(s, { ...kept, harm: { ...h, burnt: true } }).ok).toBe(false); expect(keepStolen(s, kept).ok).toBe(true); const v = s.state.x.routes.vans[0]; expect(v.harm).toBe(h);
    const b = s.state.biz.find(b => s.kind(b) === 'garage' && b.faction < 0)!; s.state.people[b.owner].rel = 5; s.state.dirty = 5000; expect(mendAt(s, b, v).ok).toBe(true); expect(v.wear).toBe(0); expect(v.harm).toBeUndefined(); expect(me(s).ride).toBeNull();
  });
  it('takes no more for parts than they are worth', () => { expect(4 * (SHARE.tire + SHARE.smash) + SHARE.burnt).toBeLessThan(1); });
});

it('knows the glass on every kind of car', async () => {
  const m = await loadCars(), size = 128 * 128; for (const [k, v] of Object.entries(META.kinds)) for (const l of v.skins) { let n = 0; for (let i = 0; i < size; i++) if (!m.skins[(l * size + i) * 4 + 3]) n++; if (k === 'wreck') expect(n).toBe(0); else { expect(n, `${k} ${l}`).toBeGreaterThan(250); expect(n, `${k} ${l}`).toBeLessThan(2600); } }
});
