import { describe, expect, it } from 'vitest';
import type { Game } from '../src/game/game';
import { doing, postsPlay, wayIn } from '../src/game/posts';
import { schedulePlay } from '../src/game/schedule';
import { securityPlay } from '../src/game/security';
import { burglaryChance } from '../src/sim/risks';
import { SCHEDULE, breakOf, bustle, clockText, crewFull, crewUsed, dueIn, hoursOf, inRoom, onClock, outHours, setShift, shiftOf, within } from '../src/sim/schedule';
import { refusal } from '../src/sim/features';
import { managerOf } from '../src/sim/gambling';
import { Sim, type Person } from '../src/sim/sim';
import { furnish, own, shop } from '../src/tour/stage';
import { lotFrame, lotPoint, streetShop } from '../src/world/city';
import { planOf } from '../src/world/interior';
import { tenantOf } from '../src/world/tenants';
import { pass, put, street } from './street';

const hands = (s: Sim, n: number) => s.state.people.filter(p => p.job === 'street' && !p.crew && !refusal(s, 'hire', p)).slice(-n);
const hire = (s: Sim, p: Person) => { p.rel = 50; s.state.dirty += 100; expect(s.recruit(p).ok).toBe(true); return p; };

describe('hours', () => {
  it('run past midnight', () => {
    expect([within(23, [20, 8]), within(7.9, [20, 8]), within(8, [20, 8]), within(12, [0, 24]), within(24, [0, 24]), within(24, [22, 2])]).toEqual([true, true, false, true, true, true]);
  });
  it('keep somebody about at every hour, and most people out by day', () => {
    const s = new Sim(3), out = (h: number) => s.state.people.filter(p => within(h, outHours(p))).length; for (let h = 0; h < 24; h++) expect(bustle(h)).toBeGreaterThan(0.15);
    expect(out(13)).toBeGreaterThan(out(3) * 4); expect(out(23)).toBeGreaterThan(5);
    const at = (role: 'worker' | 'resident', room: 'office' | 'living', h: number) => Array.from({ length: 200 }, (_, i) => inRoom(role, room, h, i)).filter(Boolean).length;
    expect(at('worker', 'office', 12)).toBe(200); expect(at('worker', 'office', 3)).toBe(0); expect(at('resident', 'living', 22)).toBe(200); expect(at('resident', 'living', 13)).toBeLessThan(120);
  });
});

describe('shifts', () => {
  it('leave the crew of an older save working around the clock', () => {
    const s = new Sim(5), p = hands(s, 1)[0]; s.assign(p, 'operator'); const old = JSON.parse(JSON.stringify(s.snapshot())); delete old.x.schedule;
    const t = new Sim(old), q = t.state.people[p.id]; expect(shiftOf(t, q)).toBe('all'); expect(crewUsed(t)).toBe(1); for (let h = 0; h < 24; h++) expect(onClock(t, q, h)).toBe(true); expect(clockText(t, q)).toBe('');
  });
  it('start new people on days, and fit two halves in one place', () => {
    const s = new Sim(5), [a, b, c, d, e] = hands(s, 5); const cap = s.crewCap(); expect(cap).toBe(2);
    hire(s, a); expect(shiftOf(s, a)).toBe('day'); expect(crewUsed(s)).toBe(0.5); hire(s, b); hire(s, c); expect(setShift(s, a, 'all').ok).toBe(true); expect(crewFull(s)).toBe(true); expect(setShift(s, b, 'all').ok).toBe(false);
    d.rel = 50; s.state.dirty = 500; expect(s.recruit(d).ok).toBe(false); expect(setShift(s, a, 'night').ok).toBe(true); expect(s.recruit(d).ok).toBe(true); e.rel = 50; expect(s.recruit(e).ok).toBe(false);
  });
  it('cost less than the whole day, and two halves more', () => {
    const s = new Sim(5), p = hire(s, hands(s, 1)[0]), half = s.wage(p); setShift(s, p, 'all'); const whole = s.wage(p); expect(half).toBeLessThan(whole); expect(half * 2).toBeGreaterThan(whole);
  });
  it('are worked, and nothing gets done outside them', () => {
    const s = new Sim(4), b = own(s, shop(s, 'laundry', 'diner')), p = hire(s, hands(s, 1)[0]), still = furnish(s, b.lot, 'still')!; s.assign(p, 'operator', b.lot); s.state.dirty = 5000; Object.assign(b.store, { mash: 1, propane: 1, empties: 16 });
    setShift(s, p, 'night'); s.state.hour = 10; s.advance(3); expect(still.left).toBe(0); expect(dueIn(s, p)).toBe(7); s.advance(8); expect(still.left).toBeGreaterThan(0);
  });
  it('survive any jump in time', () => {
    const run = (steps: number) => { const s = new Sim(8), p = hire(s, hands(s, 1)[0]), b = s.home(); s.assign(p, 'runner', b.lot); b.store.weed = 200; for (const q of s.state.people) q.rel = 30; for (let i = 0; i < steps; i++) s.advance(48 / steps); return b.store.weed; };
    expect(run(1)).toBe(run(48)); expect(run(1)).toBeLessThan(200);
  });
  it('put managers on nights, when the house is open', () => {
    const s = new Sim(4), b = own(s, shop(s, 'laundry', 'diner')), p = hire(s, hands(s, 1)[0]); s.assign(p, 'manager', b.lot); expect(shiftOf(s, p)).toBe('night'); expect(hoursOf(s, p)[0]).toBeLessThanOrEqual(18); expect(managerOf(s, b.lot)).toBe(p); expect(setShift(s, p, 'day').ok).toBe(false);
  });
  it('leave a place easier to break into when nobody works nights', () => {
    const s = new Sim(4), lot = s.city.home, p = hire(s, hands(s, 1)[0]); s.assign(p, 'guard', lot); const day = burglaryChance(s, lot); setShift(s, p, 'night'); const night = burglaryChance(s, lot); expect(night).toBeLessThan(day);
    s.assign(p, 'operator', lot); expect(burglaryChance(s, lot)).toBeLessThan(day); expect(burglaryChance(s, lot)).toBeGreaterThan(night);
    s.state.hour = 12; expect(s.guards(s.home())).toHaveLength(0);
  });
  it('draw less heat after dark', () => { const s = new Sim(4), p = hire(s, hands(s, 1)[0]); s.state.hour = 12; const day = s.bend('heat', p); s.state.hour = 23; expect(s.bend('heat', p)).toBeCloseTo(day * SCHEDULE.dark); });
});

/** Runs the street with its real comings and goings. Nobody may appear or vanish close in front of the player. */
function live(g: Game, seconds: number, each?: () => void) {
  const dt = 1 / 30; let had = new Map(g.crowd.list.map(a => [a, { x: a.x, z: a.z }]));
  const shows = (q: { x: number; z: number; y?: number }) => { const p = g.player, dx = q.x - p.x, dz = q.z - p.z, d = Math.hypot(dx, dz); return d < 17 && (dx * -Math.sin(p.yaw) + dz * -Math.cos(p.yaw)) / (d || 1) > 0.5 && g.walls.clear(p.x, p.z, q.x, q.z, p.y); };
  const pops: string[] = [];
  for (let t = 0; t < seconds; t += dt) {
    g.sim.tick(dt); pass(g, dt); for (const p of [securityPlay, schedulePlay, postsPlay]) p.step!(g, dt); each?.();
    const now = new Map(g.crowd.list.map(a => [a, { x: a.x, z: a.z }]));
    if (t > 1) { for (const [a, q] of now) if (!had.has(a) && Math.abs(a.y - g.player.y) < 2 && shows(q)) pops.push(`${a.kind} appeared at ${g.sim.state.hour.toFixed(2)}`); for (const [a, q] of had) if (!now.has(a) && Math.abs(a.y - g.player.y) < 2 && shows(q)) pops.push(`${a.kind} ${a.kept ?? ''} vanished at ${g.sim.state.hour.toFixed(2)}`); }
    had = now;
  }
  return pops;
}
const awake = (g: Game) => { delete (g.crowd as unknown as { populate?: unknown }).populate; };

describe('coming and going', () => {
  for (const seed of [2, 6, 11]) it(`the shopkeeper walks out at closing time and in at opening, city ${seed}`, () => {
    const g = street(seed), s = g.sim, l = g.city.lots.find(q => q.biz === 'garden' && streetShop(q))!, q = lotPoint(l, -5), f = lotFrame(l); put(g, q.x, 0.15, q.z); g.player.yaw = Math.atan2(-f.nx, -f.nz); awake(g);
    const clerk = () => g.crowd.list.find(a => a.person?.id === s.bizAt(l.id)!.owner), depth = () => { const a = clerk(), [ox, oz] = f.at(0, 0); return a ? (a.x - ox) * f.nx + (a.z - oz) * f.nz : NaN; };
    s.state.hour = 17.7; expect(live(g, 10)).toEqual([]); expect(depth()).toBeGreaterThan(0); let out = false; expect(live(g, 60, () => { if (depth() < -0.5) out = true; })).toEqual([]); expect(out).toBe(true);
    s.state.hour = 7.6; g.crowd.list = []; let from = NaN; expect(live(g, 60, () => { if (Number.isNaN(from) && clerk()) from = depth(); })).toEqual([]); expect(from).toBeLessThan(0); expect(depth()).toBeGreaterThan(0.5);
  });
  it('crew walk in for their shift, take a break and go home', () => {
    const g = street(4), s = g.sim, b = own(s, shop(s, 'corner', 'laundry', 'diner', 'video')); furnish(s, b.lot, 'still'); furnish(s, b.lot, 'shelf'); const door = wayIn(g, b.lot); put(g, door.x + 6, door.y, door.z); g.syncRooms(true);
    const p = hire(s, hands(s, 1)[0]); s.assign(p, 'operator', b.lot); const a = () => g.crowd.list.find(q => q.person === p), seen = new Set<string>();
    s.state.hour = 7.5; live(g, 5); expect(a()).toBeUndefined(); live(g, 40, () => seen.add(doing(g, p))); expect(a()).toBeDefined(); expect([...seen].some(t => t.startsWith('Working'))).toBe(true);
    s.state.hour = breakOf(s, p).hours[0] - 0.1; live(g, 40, () => seen.add(doing(g, p))); expect([...seen].some(t => t.startsWith('Having a smoke') || t.startsWith('Off to get'))).toBe(true);
    s.state.hour = 19.8; live(g, 60, () => seen.add(doing(g, p))); expect(seen).toContain('Heading home'); expect(a()).toBeUndefined();
  });
  it('offices empty in the evening', () => {
    const g = street(4), s = g.sim, l = g.city.lots.find(q => [...planOf(g.city, q.id).units.values()].some(u => u.kind === 'office' && tenantOf(g.city, u.place)))!, u = [...planOf(g.city, l.id).units.values()].find(q => q.kind === 'office' && tenantOf(g.city, q.place))!, at = wayIn(g, u.place), staff = () => g.crowd.list.filter(a => a.place === u.place).length;
    s.state.hour = 12; put(g, at.x, at.y, at.z); securityPlay.step!(g, 0.1); expect(staff()).toBeGreaterThan(0); s.state.hour = 3; put(g, at.x, at.y, at.z); securityPlay.step!(g, 0.1); expect(staff()).toBe(0);
  });
});
