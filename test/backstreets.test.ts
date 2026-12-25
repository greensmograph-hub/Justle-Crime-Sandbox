import { describe, expect, it } from 'vitest';
import { burst, steamSounds, ventsOf } from '../src/game/steam';
import type { Emitter } from '../src/game/hums';
import { FIRES, FumesView, STEAMING } from '../src/render/fumes';
import { MeshBuilder } from '../src/render/mesh';
import { dressBack } from '../src/render/rooftops';
import { streetProp } from '../src/render/street';
import { Colliders } from '../src/game/physics';
import { Sim } from '../src/sim/sim';
import type { State } from '../src/sim/sim';
import { BACK_KEY, backDoor, backDoors, backStep, footing, meets } from '../src/world/backdoors';
import { cutOff, lanes } from '../src/world/backyards';
import { CURB, SIDEWALK, generateCity, isDockHall, lotFrame, openBarn, type City } from '../src/world/city';
import { planOf, wayThrough } from '../src/world/interior';
import { litter } from '../src/world/litter';
import { put, street } from './street';

const SEEDS = [1, 2, 7920, 23758], make = (seed: number, fenced: boolean, size = 7) => generateCity(seed, size, 'classic', true, true, 'metro', null, true, fenced), CITIES = SEEDS.map(s => make(s, true));
const inside = (s: { x0: number; x1: number; z0: number; z1: number }, p: { x: number; z: number }, g = 0) => p.x > s.x0 - g && p.x < s.x1 + g && p.z > s.z0 - g && p.z < s.z1 + g;

describe('things in the street', () => {
  it('are all drawn and solid, those in alleys between blocks too', () => {
    const g = street(7920); let out = 0;
    for (const p of g.city.props) if (['cafe', 'chess', 'stall', 'firebarrel'].includes(p.kind) && !g.city.blocks.some(b => inside(b, p))) { out++; expect(g.walls.resolve({ x: p.x, z: p.z }, 0.3, CURB), `${p.kind} at ${p.x}, ${p.z}`).toBeTruthy(); }
    expect(out).toBeGreaterThan(5);
  });
  it('turn phones, news boxes and mailboxes to the pavement, away from the road they were noted down as facing', () => {
    const middle = (kind: 'payphone', face: 0 | 1) => { const m = new MeshBuilder(); streetProp(m, { kind, x: 0, z: 0, s: 1, face, tint: 0 }, new Colliders(), false); const a = m.build().getAttribute('position'); let far = 0; for (let i = 0; i < a.count; i++) if (a.getY(i) > CURB + 0.8 && a.getY(i) < CURB + 1.4) far += a.getZ(i); return far / a.count; };
    // Most of a phone is its backing, which stands toward the road. Facing 0 is a road to the north, along -z.
    expect(middle('payphone', 0)).toBeLessThan(0); expect(middle('payphone', 1)).toBeGreaterThan(0);
  });
});

describe('steam', () => {
  it('comes in short bursts with long quiet spells, and never from many places at once', () => {
    for (const c of CITIES) {
      const all = ventsOf(c); expect(all.length).toBeGreaterThan(20); let on = 0, of = 0;
      for (const v of all) { const seen = new Set<number>(); for (let t = 0; t < 400; t += 0.5) { const b = burst(v, t); expect(b.to - b.from).toBeGreaterThan(3.9); expect(b.to - b.from).toBeLessThan(10.1); seen.add(Math.round(b.from * 10)); of++; if (t > b.from && t < b.to) on++; } expect(seen.size).toBeGreaterThan(9); }
      expect(on / of).toBeGreaterThan(0.12); expect(on / of).toBeLessThan(0.3);
    }
  });
  it('is only drawn and heard close by, and uses nothing while everything is quiet', () => {
    const c = CITIES[0], view = new FumesView(c), count = () => (view.mesh.geometry as unknown as { instanceCount: number }).instanceCount, v = ventsOf(c).find(q => !c.props.some(p => p.kind === 'firebarrel' && Math.hypot(p.x - q.x, p.z - q.z) < 80))!, b = burst(v, 1000);
    view.update(v, (b.from + b.to) / 2); expect(count()).toBeGreaterThan(0); expect(view.mesh.visible).toBe(true); view.update({ x: 5000, z: 5000 }, b.to + 20); expect(count()).toBe(0); expect(view.mesh.visible).toBe(false);
    const heard: Emitter[] = []; steamSounds(c, { x: 5000, y: 1, z: 5000 }, heard); expect(heard).toEqual([]);
    const f = c.props.find(p => p.kind === 'firebarrel')!; view.update(f, 2000); expect(count()).toBeGreaterThan(20); expect(count()).toBeLessThanOrEqual(FIRES * 32 + STEAMING * 26);
  });
});

describe('back doors', () => {
  it('are on most buildings, with clear ground behind them', () => {
    for (const c of CITIES) {
      const doors = backDoors(c); expect(doors.size / c.lots.length).toBeGreaterThan(0.65); const { heaps } = litter(c);
      for (const [id, u] of doors) {
        const l = c.lots[id], s = backStep(l, u), at = `${c.seed}/${id}`; expect(c.lots.some(o => o !== l && meets(s, o)), at).toBe(false); expect(heaps.some(h => inside(s, h)), `${at} rubbish`).toBe(false);
        const m = new MeshBuilder(); dressBack(m, l, u, false); expect(m.triangles).toBeLessThan(260);
      }
    }
  }, 30000);
  it('are kept by cities from before the fences, in the same places', () => { for (const [i, s] of SEEDS.entries()) expect([...backDoors(make(s, false))]).toEqual([...backDoors(CITIES[i])]); });
  it('lead from the yard through the staff room to the hall, on foot', () => {
    const g = street(7920); let tried = 0;
    for (const l of g.city.lots) {
      const u = backDoor(g.city, l.id); if (u === undefined || l.id % 5) continue; tried++;
      const f = lotFrame(l), at = (a: number, v: number) => { const [x, z] = f.at(a, v); return { x, z }; }, hall = planOf(g.city, l.id).levels.find(v => v.n === 0)!.rooms.find(r => r.kind === 'corridor'), from = at(u, f.d + 1.2); put(g, from.x, CURB, from.z);
      const d = g.doors.all.get(BACK_KEY(l.id))!, p = { ...from }, name = `lot ${l.id}`; expect(d, name).toBeTruthy();
      const walk = (to: { u: number; v: number }) => { const q = at(to.u, to.v); for (let i = 0; i < 400 && Math.hypot(q.x - p.x, q.z - p.z) > 0.12; i++) { const k = Math.min(1, 0.06 / Math.hypot(q.x - p.x, q.z - p.z)); p.x += (q.x - p.x) * k; p.z += (q.z - p.z) * k; g.walls.resolve(p, 0.3, CURB); } return Math.hypot(q.x - p.x, q.z - p.z) < 0.2; };
      expect(walk({ u, v: f.d - 1 }), `${name} shut`).toBe(false);
      for (const q of g.doors.all.values()) if (q.lot === l.id) g.doors.set(q, true, p, true); Object.assign(p, from);
      expect(walk({ u, v: f.d - 1 }), `${name} open`).toBe(true);
      // A barn is one open floor with no staff room or hall: the back door opens straight onto it.
      expect(!!hall, name).toBe(!openBarn(l));
      if (!hall) { expect(walk({ u: f.w / 2, v: f.d / 2 }), `${name} floor`).toBe(true); continue; }
      const goal = { u: (hall.u0 + hall.u1) / 2, v: (hall.v0 + hall.v1) / 2 };
      // The longshoremen's hall has no staff room: its back door opens straight into the warehouse.
      if (isDockHall(l)) continue;
      for (let i = 0; i < 12; i++) { const [ox, oz] = f.at(0, 0), here = { u: (p.x - ox) * f.rx + (p.z - oz) * f.rz, v: (p.x - ox) * f.nx + (p.z - oz) * f.nz }, q = wayThrough(g.city, l.id, 0, here, goal, () => false); if (!q) break; expect(walk(q), `${name} step ${i}`).toBe(true); }
      expect(inside({ x0: Math.min(at(hall.u0, hall.v0).x, at(hall.u1, hall.v1).x), x1: Math.max(at(hall.u0, hall.v0).x, at(hall.u1, hall.v1).x), z0: Math.min(at(hall.u0, hall.v0).z, at(hall.u1, hall.v1).z), z1: Math.max(at(hall.u0, hall.v0).z, at(hall.u1, hall.v1).z) }, p, 0.4), `${name} hall`).toBe(true);
    }
    expect(tried).toBeGreaterThan(30);
  }, 60000);
});

describe('chain link behind the buildings', () => {
  const added = (c: City) => c.props.slice(make(c.seed, false).props.length);
  it('only comes with new games, and moves nothing else', () => {
    for (const c of CITIES) { const old = make(c.seed, false); expect({ ...c, props: c.props.slice(0, old.props.length) }).toEqual(old); expect(added(c).length).toBeGreaterThan(80); expect(added(c).every(p => p.kind === 'fence')).toBe(true); }
    const s = new Sim(5); expect(s.options.fenced).toBe(true); const old = JSON.parse(JSON.stringify(s.snapshot())) as State; delete old.options!.fenced; expect(new Sim(old).city.props.some(p => p.fence === 'gate')).toBe(false);
  });
  it('keeps off pavements, doorsteps, cars and people, and cuts nobody off', () => {
    for (const c of CITIES) {
      const more = added(c), doors = backDoors(c);
      for (const p of more) {
        const s = footing(p), at = `${c.seed}: ${p.fence} at ${p.x.toFixed(1)}, ${p.z.toFixed(1)}`, b = c.blocks.find(q => inside(q, p))!;
        expect(s.x0 > b.x0 + SIDEWALK && s.x1 < b.x1 - SIDEWALK && s.z0 > b.z0 + SIDEWALK - 0.01 && s.z1 < b.z1 - SIDEWALK + 0.01, `${at} pavement`).toBe(true);
        if (p.fence !== 'chain') continue; for (const l of c.lots) if (l.block === b.id && doors.has(l.id)) expect(meets(s, backStep(l, doors.get(l.id)!)), `${at} door ${l.id}`).toBe(false);
        for (const q of c.life!.spots) expect(inside(s, q, 1.5), `${at} ${q.kind}`).toBe(false); for (const q of c.parked) expect(inside(s, q, 2.4), `${at} car`).toBe(false);
      }
      for (const b of c.blocks) if (b.kind === 'built' && more.some(p => inside(b, p))) {
        const mine = c.lots.filter(l => l.block === b.id), feet = (list: City['props']) => list.filter(p => inside(b, p) && p.kind !== 'vent' && p.kind !== 'lights' && p.fence !== 'gate').map(p => footing(p)), steps = mine.flatMap(l => (doors.has(l.id) ? [backStep(l, doors.get(l.id)!)] : [])), base = [...mine, ...feet(c.props.filter(p => !more.includes(p)))];
        expect(cutOff(b, base, feet(more), steps), `${c.seed} block ${b.id}`).toBe(cutOff(b, base, [], steps)); if (steps.length) expect(lanes(mine).length).toBeGreaterThan(0);
      }
    }
  }, 30000);
});
