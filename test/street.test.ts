import { describe, expect, it } from 'vitest';
import { Rng } from '../src/core/rng';
import type { Target } from '../src/game/game';
import { doorTargets, isLocked } from '../src/game/locks';
import { streetPlay } from '../src/game/street';
import { PocketRules } from '../src/game/pockets';
import { Sim } from '../src/sim/sim';
import { FINDS, consume, handBack, homeOf, isEmptied, keep, nerveOf, owedTo, pawn, pawnQuote, rollPockets, rollWorn, standOff, type Mark } from '../src/sim/street';
import { SIDEWALK, lotFrame, lotOf } from '../src/world/city';
import { mainRoom, placeY, unitOf } from '../src/world/interior';
import { pass, put, street } from './street';

const DT = 1 / 60, sim = new Sim(21), folk = sim.state.people.filter(p => p.job === 'street');
const mark = (i: number, bag = false): Mark => ({ person: folk[i % folk.length], kind: 'civ', bag, district: i % sim.city.districts.length });

/** Plays the pocket game the way a careful person would: reacts after a delay, and stops when it gets risky. */
export function lift(rules: PocketRules, r: Rng, react = 0.28, nerve = 0.72) {
  let t = 0, seen = rules.mood, since = 0, aim = -1, got = 0;
  for (; t < 90 && rules.state === 'open'; t += DT) {
    if (rules.mood !== seen) { since += DT; if (since > react) { seen = rules.mood; since = 0; } }
    const s = rules.lifting;
    if (rules.notice > nerve && !s) break;
    if (seen !== 'busy') { rules.nudge(0); rules.press(false); }
    else if (s) { const off = s.x - rules.hand; if (Math.abs(off) > 0.012) rules.slide(Math.sign(off) * (r.next() < 0.8 ? 1 : -0.6) * 2.2); }
    else { if (aim < 0 || rules.slots[aim].taken) aim = rules.slots.findIndex(q => !q.taken); const q = rules.slots[aim], off = q.x - rules.hand; if (Math.abs(off) > q.half * 0.25) { rules.press(false); rules.slide(Math.sign(off) * 5); } else rules.press(true); }
    rules.step(DT); got += rules.out.splice(0).length;
  }
  return { t, got, caught: rules.state === 'lost' };
}

describe('what people carry', () => {
  it('is random, everyday, and never twice the same thing', () => {
    const r = new Rng(3), seen = new Set<string>(), sets = new Set<string>();
    for (let i = 0; i < 600; i++) {
      const bag = i % 2 > 0, m = mark(i, bag), all = rollPockets(sim, m, () => r.next()), kinds = all.map(t => t.kind);
      expect(all.length).toBeGreaterThanOrEqual(bag ? 5 : 3); expect(all.length).toBeLessThanOrEqual(bag ? 7 : 5); expect(new Set(kinds).size).toBe(kinds.length);
      for (const t of all) { seen.add(t.kind); expect(FINDS[t.kind][bag ? 'bag' : 'pocket']).toBeGreaterThan(0); expect(FINDS[t.kind].worn).toBeUndefined(); expect(t.cash).toBeLessThan(80); if (t.kind === 'keys') expect(unitOf(sim.city, t.place!)).toBeDefined(); }
      sets.add([...kinds].sort().join());
    }
    expect(seen.size).toBe(Object.values(FINDS).filter(f => !f.worn).length); expect(sets.size).toBeGreaterThan(400);
  });
  it('is gone for two days once taken', () => {
    const s = new Sim(21), p = s.state.people.find(q => q.job === 'street')!, m: Mark = { person: p, kind: 'civ', bag: false, district: 0 };
    keep(s, rollPockets(s, m)[0], p); expect(isEmptied(s, p)).toBe(true); expect(rollPockets(s, m)).toEqual([]); expect(rollWorn(s, m, () => 0)).toEqual([]);
    s.state.day += 2; expect(rollPockets(s, m).length).toBeGreaterThan(0);
  });
  it('can be sold, used, handed back, or taken by the police', () => {
    const s = new Sim(21), p = s.state.people.find(q => q.job === 'street' && homeOf(s, q) !== undefined)!, x = s.state.x.street, b = s.state.biz.find(q => s.kind(q) === 'pawn')!, was = s.state.dirty;
    keep(s, { kind: 'wallet', cash: 20 }, p); keep(s, { kind: 'phone', cash: 0 }, p); keep(s, { kind: 'pills', cash: 0 }, p); keep(s, { kind: 'receipt', cash: 0 }, p); keep(s, { kind: 'keys', cash: 0, place: homeOf(s, p) }, p);
    expect(s.state.dirty).toBe(was + 20); expect(x.loot).toHaveLength(4);
    s.state.health = 50; expect(consume(s, 'pills').ok).toBe(true); expect(s.state.health).toBeGreaterThan(50);
    const rel = p.rel; expect(owedTo(s, p)).toHaveLength(3); expect(handBack(s, p).ok).toBe(true); expect(p.rel).toBeGreaterThan(rel); expect(x.loot).toHaveLength(2);
    const q = pawnQuote(s, b), cash = s.state.dirty; expect(q.n).toBe(1); expect(pawn(s, b).ok).toBe(true); expect(s.state.dirty).toBe(cash + q.pay); expect(x.loot.map(l => l.kind)).toEqual(['keys']);
    expect(s.busted()).toContain('1 stolen thing'); expect(x.loot.length + s.state.x.street.loot.length).toBeLessThanOrEqual(1); expect(s.state.x.street.loot).toHaveLength(0);
    // On easy they let the player keep their pockets.
    const e = new Sim(6); e.state.x.needs.arrest = 'easy'; e.state.x.street.loot.push({ kind: 'ring', from: -1 }); e.busted(); expect(e.state.x.street.loot).toHaveLength(1);
  });
});

describe('the pocket game', () => {
  const play = (n: number, wary: number, steady: number, touch: number, react?: number) => { const r = new Rng(9), all = Array.from({ length: n }, (_, i) => lift(new PocketRules(rollPockets(sim, mark(i, i % 3 === 0), () => r.next()), { wary, steady, touch }, () => r.next()), r, react)); return { caught: all.filter(a => a.caught).length / n, got: all.reduce((a, b) => a + b.got, 0) / n, t: all.reduce((a, b) => a + b.t, 0) / n }; };
  it('can be won with care, and is harder when tired, watched or careless', () => {
    const good = play(200, 0.05, 1, 0), tired = play(200, 0.05, 0.6, 0), hot = play(200, 0.5, 1, 0), slow = play(200, 0.05, 1, 0, 0.75), skilled = play(200, 0.05, 1, 1);
    if (import.meta.env.VITE_SHOW) console.log({ good, tired, hot, slow, skilled });
    expect(good.caught).toBeLessThan(0.2); expect(good.got).toBeGreaterThan(2);
    for (const worse of [tired, hot, slow]) expect(worse.got).toBeLessThan(good.got); expect(skilled.got).toBeGreaterThan(good.got);
  });
  it('is worth a modest amount', () => { const r = new Rng(12), worth = (bag: boolean) => { let n = 0; for (let i = 0; i < 2000; i++) for (const t of rollPockets(sim, mark(i, bag), () => r.next())) n += t.cash + FINDS[t.kind].value; return n / 2000; }; if (import.meta.env.VITE_SHOW) console.log(worth(false), worth(true)); expect(worth(false)).toBeLessThan(60); expect(worth(true)).toBeLessThan(80); });
  it('is lost by somebody who just grabs', () => { const r = new Rng(4); let lost = 0; for (let i = 0; i < 100; i++) { const q = new PocketRules(rollPockets(sim, mark(i), () => r.next()), { wary: 0.1, steady: 1, touch: 0 }, () => r.next()); for (let t = 0; t < 40 && q.state === 'open'; t += DT) { q.press(Math.floor(t * 3) % 2 === 0); q.slide((r.next() - 0.5) * 60); q.step(DT); } if (q.state === 'lost') lost++; } expect(lost).toBeGreaterThan(80); });
});

describe('a stolen key', () => {
  it('opens the home of whoever it belonged to, and no other', () => {
    const g = street(7920), who = g.sim.state.people.find(q => q.job === 'street' && homeOf(g.sim, q) !== undefined)!, place = homeOf(g.sim, who)!, f = lotFrame(g.city.lots[lotOf(place)]), y = placeY(g.city, place), r = mainRoom(g.city, place), [x, z] = f.at((r.u0 + r.u1) / 2, (r.v0 + r.v1) / 2);
    put(g, x, y, z); keep(g.sim, { kind: 'keys', cash: 0, place }, who); const units = [...g.doors.all.values()].filter(d => d.lock?.kind === 'unit'), theirs = units.filter(d => d.lock!.place === place); expect(theirs.length).toBeGreaterThan(0);
    for (const d of units.slice(0, 12).concat(theirs)) { Object.assign(g.player, { x: d.x, y: d.y, z: d.z }); const out: Target[] = []; doorTargets(g, (a, b, m) => Math.hypot(a - d.x, b - d.z) < m, out); expect(out.some(t => t.alt?.label === 'Use the stolen key')).toBe(theirs.some(t => Math.hypot(t.x - d.x, t.z - d.z) < 2.2 && Math.abs(t.y - d.y) < 1.5)); }
    const d = theirs[0], out: Target[] = []; Object.assign(g.player, { x: d.x, y: d.y, z: d.z }); g.crowd.list = []; doorTargets(g, (a, b, m) => Math.hypot(a - d.x, b - d.z) < m, out); expect(isLocked(g, d)).toBe(true); out.find(t => t.alt)!.alt!.act(); expect(isLocked(g, d)).toBe(false); expect(g.wanted).toBe(0);
  });
});

describe('holding somebody up', () => {
  it('works better with a bigger weapon', () => {
    const r = new Rng(6), rate = [0, 1, 2].map(w => { let n = 0; for (let i = 0; i < 500; i++) if (standOff(nerveOf(sim, mark(i), i * 991, w, true), w, false, () => r.next()) === 'yield') n++; return n / 500; });
    if (import.meta.env.VITE_SHOW) console.log(rate); expect(rate[0]).toBeGreaterThan(0.15); expect(rate[1]).toBeGreaterThan(rate[0]); expect(rate[2]).toBeGreaterThan(0.75);
  });
  const g = street(7920), p = g.player, b = g.city.blocks.find(q => q.x1 - q.x0 > 40)!, z = b.z0 + SIDEWALK / 2;
  const run = (limit: number, done: () => boolean) => { for (let t = 0; t < limit; t += DT) { pass(g, DT); streetPlay.step!(g, DT); if (done()) return true; } return false; };
  const scene = () => { put(g, b.x0 + 14, 0.15, z); p.yaw = -Math.PI / 2; g.wanted = 0; g.weapon = 2; g.endMini('quit'); streetPlay.home!(g); g.sim.state.x.street.loot = []; const a = g.crowd.make('civ', p.x + 2, z, g.sim.state.people.find(q => q.job === 'street' && !isEmptied(g.sim, q))!); a.block = b.id; a.yaw = Math.PI / 2; a.mode = 'stand'; return a; };
  const yes = <T,>(f: () => T) => { const was = Math.random; Math.random = () => 0.999; try { return f(); } finally { Math.random = was; } };
  it('makes them put their hands up, hand things over, and report it where it happened', () => {
    const a = scene(), cash = g.sim.state.dirty, rel = a.person!.rel; g.interiors.clear();
    yes(() => streetPlay.person!(g, a)!.act()); expect(a.mode).toBe('held'); expect(a.person!.rel).toBeLessThan(rel);
    expect(run(12, () => a.mode === 'flee')).toBe(true); expect(g.sim.state.dirty + g.sim.state.x.street.loot.length).toBeGreaterThan(cash); expect(g.wanted).toBe(0);
    p.x += 30; expect(run(15, () => g.wanted === 1)).toBe(true); const known = (g.crowd as unknown as { known: { x: number } }).known; expect(Math.abs(known.x - p.x)).toBeGreaterThan(20);
  });
  it('fails if the player looks away', () => { const a = scene(); yes(() => streetPlay.person!(g, a)!.act()); p.yaw += Math.PI; expect(run(2, () => a.mode === 'flee')).toBe(true); });
  it('leaves nobody to report it if they are knocked out', () => { const a = scene(); yes(() => streetPlay.person!(g, a)!.act()); g.crowd.hurt(a, 200, false); expect(run(14, () => g.wanted > 0)).toBe(false); });
  it('can end in a fight that does not last for ever', () => { const a = scene(); a.mode = 'fight'; a.temper = 5; expect(run(8, () => a.mode !== 'fight')).toBe(true); g.sim.state.health = 100; });
  it('offers a pocket from behind, a hold-up from the front, and neither to crew', () => {
    const a = scene(); g.weapon = 0; expect(streetPlay.person!(g, a)!.label).toBe('Shake them down'); a.yaw = -Math.PI / 2; expect(streetPlay.person!(g, a)!.label).toMatch(/pocket|bag/);
    a.person!.crew = 'idle'; expect(streetPlay.person!(g, a)).toBeNull(); a.person!.crew = null;
  });
  it('follows somebody who walks off', () => {
    const a = scene(); g.weapon = 0; a.yaw = -Math.PI / 2; a.mode = 'walk'; a.tx = b.x1 - SIDEWALK / 2; a.tz = z; p.x = a.x - 1; a.purse = [{ kind: 'keys', cash: 0, place: homeOf(g.sim, a.person!) }, { kind: 'coins', cash: 2 }];
    streetPlay.person!(g, a)!.act(); expect(g.mini).not.toBeNull(); const x = p.x; for (let t = 0; t < 3; t += DT) { pass(g, DT); streetPlay.step!(g, DT); }
    expect(p.x - x).toBeGreaterThan(2.5); expect(Math.hypot(p.x - a.x, p.z - a.z)).toBeLessThan(1.4); g.endMini('quit');
  });
});
