import { describe, expect, it } from 'vitest';
import type { Game, Input } from '../src/game/game';
import { isLocked } from '../src/game/locks';
import { askIn, visitAt } from '../src/game/visits';
import { inPlace } from '../src/sim/lease';
import { askWorker } from '../src/sim/favors';
import { outHours } from '../src/sim/schedule';
import { Sim } from '../src/sim/sim';
import { isIn, livesAt, residentsOf, whereLives } from '../src/sim/visits';
import { frontDoors, houseOf, lotFrame, CURB } from '../src/world/city';
import { street, put, pass } from './street';

const still: Input = { x: 0, z: 0, run: false, jump: false, brake: false, up: 0, crouch: false };
const run = (g: Game, seconds: number) => { for (let t = 0; t < seconds; t += 1 / 30) g.update(1 / 30, still); };

/** A recruit who lives in half of a duplex, and the player on the step outside their door. */
function duplex(hour = 13) {
  const sim = new Sim(5); sim.state.hour = hour;
  const lot = sim.city.lots.find(l => houseOf(l) === 'duplex' && sim.state.people.some(p => p.job === 'street' && p.lot === l.id)) ?? sim.city.lots.find(l => houseOf(l) === 'duplex')!;
  const p = sim.state.people.find(q => q.job === 'street' && q.lot === lot.id) ?? sim.state.people.find(q => q.job === 'street')!;
  p.lot = lot.id; p.rel = 12; p.met = true;
  const place = livesAt(sim, p)!, front = frontDoors(lot).find(q => q.place === place)!;
  const g = street(5, sim), f = lotFrame(lot), [x, z] = f.at(front.u, -1);
  return { sim, g, p, lot, place, front, at: { x, y: CURB, z } };
}
function atDoor(s: ReturnType<typeof duplex>) {
  const { g, at, front } = s; put(g, at.x, at.y, at.z);
  const d = g.doors.all.get(front.key)!; g.player.yaw = Math.atan2(-(d.x - at.x), -(d.z - at.z));
  return d;
}

describe('knocking', () => {
  it('sends the player to a door when a contact names somebody looking for work', () => {
    const sim = new Sim(3), p = sim.state.people.find(q => q.job === 'owner')!; p.favors = 1;
    const r = askWorker(sim, p); expect(r.ok).toBe(true);
    const q = sim.state.people.find(k => sim.state.x.visits.waiting[k.id])!;
    expect(r.text).toContain(whereLives(sim, q)!); expect(isIn(sim, q)).toBe(true);
    sim.state.hour = outHours(q)[0]; expect(isIn(sim, q)).toBe(true);
  });
  it('gives everybody on the street a home', () => {
    const sim = new Sim(7);
    for (const p of sim.state.people.filter(q => q.job === 'street')) { const place = livesAt(sim, p); expect(place, sim.name(p)).not.toBeNull(); expect(residentsOf(sim, place!)).toContain(p); }
  });
  it('brings them to the door of their duplex, and lets the player in when asked', () => {
    const s = duplex(), { g, p, place } = s, d = atDoor(s);
    sim_expect(s.sim, p);
    const t = g.targets().find(k => k.label.startsWith('Knock'))!; expect(t.label).toContain(s.sim.name(p)); expect(t.alt?.label).toMatch(/Try the lock/);
    (g as unknown as { hooks: unknown }).hooks = new Proxy({} as Record<string, unknown>, { get: () => () => {} });
    t.act(); const v = visitAt(g)!; expect(v.actor.person).toBe(p); expect(d.open).toBe(false); expect(isLocked(g, d)).toBe(true);
    expect(askIn(g, p).ok).toBe(true); expect(d.open).toBe(true); expect(isLocked(g, d)).toBe(false);
    const f = lotFrame(s.lot), [x, z] = [v.actor.x - f.nx * -0.2, v.actor.z - f.nz * -0.2];
    Object.assign(g.player, { x, z }); expect(inPlace(s.sim, place, g.player)).toBe(true);
    run(g, 10); expect(g.wanted).toBe(0); expect(visitAt(g)).not.toBeNull();
    Object.assign(g.player, s.at, { z: s.at.z - f.nz * 8, x: s.at.x - f.nx * 8 }); run(g, 1); expect(visitAt(g)).toBeNull(); expect(isLocked(g, d)).toBe(true);
  });
  it('calls the police on somebody who walks in without being asked', () => {
    const s = duplex(), { g } = s; atDoor(s); sim_expect(s.sim, s.p);
    g.targets().find(k => k.label.startsWith('Knock'))!.act(); const a = visitAt(g)!.actor;
    Object.assign(g.player, { x: a.x, z: a.z }); pass(g); run(g, 8); expect(g.wanted).toBeGreaterThan(0); expect(visitAt(g)).toBeNull();
  });
  it('says when somebody who is out will be back', () => {
    const s = duplex(), { g, p, sim } = s; sim.state.hour = outHours(p)[0]; atDoor(s);
    const said: string[] = []; (g as unknown as { hooks: unknown }).hooks = new Proxy({ toast: (m: string) => said.push(m) } as Record<string, unknown>, { get: (o, k: string) => o[k] ?? (() => {}) });
    g.crowd.list = []; g.targets().find(k => k.label.startsWith('Knock'))!.act();
    expect(said.join()).toMatch(/usually back after/); expect(visitAt(g)).toBeNull();
  });
  it('adds noise-complaint heat when knocking during quiet hours (9 PM–8 AM) on uninvited doors', () => {
    const s = duplex(23), { g, sim, lot } = s; atDoor(s);
    const dId = sim.district(lot.id), before = sim.state.heat[dId];
    (g as unknown as { hooks: unknown }).hooks = new Proxy({} as Record<string, unknown>, { get: () => () => {} });
    g.targets().find(k => k.label.startsWith('Knock'))!.act();
    expect(sim.state.heat[dId]).toBeGreaterThan(before);
  });
});
function sim_expect(sim: Sim, p: Sim['state']['people'][number]) { sim.state.x.visits.waiting[p.id] = { until: sim.now() + 24, seen: false }; }
