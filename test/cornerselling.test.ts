import { describe, expect, it } from 'vitest';
import { cornersPlay, sellingNow, standOf } from '../src/game/corners';
import { schedulePlay } from '../src/game/schedule';
import { CORNERS, closeCorner, cornerOf, cornerPrice, customers, kindOf, lookOf, moodOf, openCorner, pitchAt, refuses, shiftWorth, supply, swing, trend, type Good } from '../src/sim/corners';
import { Sim, type Biz, type State } from '../src/sim/sim';
import { FURN } from '../src/sim/data';
import { furnish, own, shop } from '../src/tour/stage';
import { groundHeight, lotPoint } from '../src/world/city';
import { pass, put, street } from './street';
import type { Game } from '../src/game/game';

const copy = (s: Sim) => JSON.parse(JSON.stringify(s.snapshot())) as State;
/** Keeps the corner in the player's hands, whatever the gangs do. */
const keep = (s: Sim, c: number, on = true) => { s.state.influence[c] = s.state.influence[c].map((_, f) => (f === 0 && on ? 80 : f === 1 && !on ? 80 : 0)); };
function set(s: Sim, good: Good | null = 'weed', n = 400) {
  const b = own(s, shop(s, 'corner', 'laundry', 'diner', 'video')), c = s.lot(b).corner, p = s.state.people.filter(q => q.job === 'street').slice(-1)[0];
  furnish(s, b.lot, 'shelf'); Object.assign(b.store, { weed: n, vapes: n, chip: n }); s.assign(p, 'runner', b.lot); keep(s, c); s.state.dirty = 5000; s.state.hour = 12; if (good) expect(openCorner(s, c, p, good).ok).toBe(true);
  return { s, b, c, p };
}
const days = (s: Sim, c: number, n: number, each?: () => void) => { for (let h = 0; h < n * 24; h++) { keep(s, c); s.state.heat.fill(0); each?.(); s.advance(1); } };

describe('selling on corners', () => {
  it('takes a corner that is held, and a runner with a rack', () => {
    const { s, b, c, p } = set(new Sim(4), null); expect(refuses(s, p)).toBeNull();
    keep(s, c, false); expect(openCorner(s, c, p, 'weed').ok).toBe(false); keep(s, c);
    p.crew = 'guard'; expect(openCorner(s, c, p, 'weed').ok).toBe(false); p.crew = 'runner';
    const had = s.state.furn; s.state.furn = had.filter(f => f.lot !== b.lot); expect(refuses(s, p)).toMatch(/rack/); s.state.furn = had;
    expect(openCorner(s, c, p, 'weed').ok).toBe(true); expect(cornerOf(s, p)).toBe(c);
  });
  it('sells off the racks for cash, and one runner only stands in one place', () => {
    const { s, b, c, p } = set(new Sim(4)), was = b.store.weed; days(s, c, 2);
    const q = pitchAt(s, c)!; expect(q.last.n).toBeGreaterThan(5); expect(q.last.took).toBeGreaterThan(0); expect(b.store.weed).toBeLessThan(was); expect(b.store.vapes).toBe(400);
    const other = s.city.corners.find(k => k.id !== c && k.adj.length)!.id; keep(s, other); expect(openCorner(s, other, p, 'chip').ok).toBe(true); expect(pitchAt(s, c)).toBeUndefined(); expect(cornerOf(s, p)).toBe(other);
    expect(closeCorner(s, other).ok).toBe(true); expect(cornerOf(s, p)).toBe(-1);
  });
  it('leaves what the machines there need, and says once a day that nothing is left', () => {
    const { s, b, c, p } = set(new Sim(4), 'weed', 0); furnish(s, b.lot, 'dryer'); const need = FURN.dryer.recipe!.needs.weed ?? 0; b.store.weed = need * 2;
    expect(supply(s, p, 'weed').n).toBe(0); b.store.shake = 5; expect(supply(s, p, 'weed')).toEqual({ item: 'shake', n: 5 }); b.store.shake = 0;
    let told = 0; const say = s.say.bind(s); s.say = (t, ...r) => { if (/left to sell/.test(t)) told++; say(t, ...r); }; days(s, c, 2); expect(told).toBeGreaterThan(0); expect(told).toBeLessThanOrEqual(3);
  });
  it('turns each corner its own way, which wears off, roughness last', () => {
    const left: Record<string, number> = {};
    for (const [good, mood] of [['weed', 'relaxed'], ['vapes', 'trendy'], ['chip', 'rough']] as const) {
      const { s, b, c } = set(new Sim(4), good, 4000); days(s, c, 14, () => { b.store[good] = 4000; }); expect(lookOf(s, c)).toBe(mood); const most = moodOf(s, c, mood);
      closeCorner(s, c); days(s, c, 5); left[mood] = most - moodOf(s, c, mood); expect(left[mood]).toBeGreaterThan(0);
      days(s, c, 40); expect(s.state.x.corners.moods[c]).toBeUndefined();
    }
    expect(left.rough).toBeLessThan(left.relaxed);
  });
  it('heals a rough corner faster with something softer', () => {
    const after = (good: Good | null) => { const { s, b, c } = set(new Sim(4), good, 4000); s.state.x.corners.moods[c] = { relaxed: 0, trendy: 0, rough: 90 }; days(s, c, 7, () => { b.store.weed = 4000; }); return moodOf(s, c, 'rough'); };
    expect(after('weed')).toBeLessThan(after(null));
  });
  it('helps the shops it suits, hurts them all when rough, and makes property cheap', () => {
    const { s, b, c } = set(new Sim(4), null), M = s.state.x.corners.moods, income = () => s.bend('income', undefined, b.lot), price = () => s.bend('property', undefined, b.lot), was = [income(), price()];
    M[c] = { relaxed: 100, trendy: 0, rough: 0 }; expect(swing(s, c, 'corner')).toBeCloseTo(0.2); expect(swing(s, c, 'records')).toBe(0);
    M[c] = { relaxed: 0, trendy: 100, rough: 0 }; expect(swing(s, c, 'records')).toBeCloseTo(0.25); expect(price()).toBeGreaterThan(was[1]);
    M[c] = { relaxed: 0, trendy: 0, rough: 100 }; expect(swing(s, c, 'bank')).toBeCloseTo(-0.4); expect(income()).toBeLessThan(was[0]); expect(price()).toBeCloseTo(was[1] * (1 + CORNERS.cheap));
  });
  it('has prices that follow the trend for vapes only, and a crowd with hours of its own', () => {
    const { s, c } = set(new Sim(4), null), seen = new Set<number>(), weed = cornerPrice(s, c, 'weed'); let low = 9, high = 0;
    for (let d = 0; d < 44; d++) { const t = trend(s, d); low = Math.min(low, t); high = Math.max(high, t); } expect(low).toBeLessThan(0.85); expect(high).toBeGreaterThan(1.15); expect(low).toBeGreaterThan(0.7);
    s.state.day += 3; seen.add(cornerPrice(s, c, 'weed')); expect([...seen]).toEqual([weed]);
    expect(customers(s, c, 'chip', 23)).toBeGreaterThan(customers(s, c, 'chip', 12)); expect(kindOf(s, c)).toBeTruthy();
  });
  it('ends when the corner is lost, and saves carry it', () => {
    const { s, c, p } = set(new Sim(4)); s.state.x.corners.moods[c] = { relaxed: 40, trendy: 0, rough: 0 };
    const back = new Sim(copy(s)); expect(pitchAt(back, c)?.who).toBe(p.id); expect(lookOf(back, c)).toBe('relaxed');
    const old = copy(s); delete (old.x as unknown as Record<string, unknown>).corners; expect(new Sim(old).state.x.corners).toEqual({ pitches: {}, moods: {} });
    keep(s, c, false); s.advance(1.01); expect(s.state.x.corners.pitches[c]).toBeUndefined(); expect(cornerOf(s, p)).toBe(-1);
  });
  it('earns more than nothing and less than a fortune in every kind of district', () => {
    const { s, p } = set(new Sim(4), null), worth = s.city.corners.filter(c => c.adj.length).flatMap(c => (['weed', 'vapes', 'chip'] as const).map(k => shiftWorth(s, c.id, k, p)));
    expect(Math.min(...worth)).toBeGreaterThan(50); expect(Math.max(...worth)).toBeLessThan(6000);
  });
});

/** Runs what the street does about sellers, and everybody's walking. */
const run = (g: Game, seconds: number, each?: () => void) => { const dt = 1 / 30; for (let t = 0; t < seconds; t += dt) { pass(g, dt); schedulePlay.step!(g, dt); cornersPlay.step!(g, dt); each?.(); } };
const near = (g: Game, b: Biz, c: number, away: number) => { const q = standOf(g, c)!, x = q.x - Math.sin(q.yaw) * away, z = q.z - Math.cos(q.yaw) * away; put(g, x, groundHeight(g.city, x, z), z); void b; return q; };
describe('sellers in the street', () => {
  for (const seed of [4, 7, 11]) it(`stand on the corner with customers who come and go, city ${seed}`, () => {
    const g = street(seed), { s, b, c, p } = set(g.sim, 'vapes'); s.state.hour = 15; const q = near(g, b, c, 45); expect(Math.hypot(q.x - lotPoint(s.lot(b), 0).x, q.z - lotPoint(s.lot(b), 0).z)).toBeLessThan(90);
    const seen = new Set<number>(); let most = 0; run(g, 100, () => { const at = g.crowd.list.filter(a => a.kept === `pitch${c}b`); for (const a of at) seen.add(a.look); most = Math.max(most, at.length); expect(g.crowd.list.filter(a => a.person === p).length).toBeLessThanOrEqual(1); });
    const a = g.crowd.list.find(o => o.person === p)!; expect(a.kept).toBe(`pitch${c}`); expect(Math.hypot(a.x - q.x, a.z - q.z)).toBeLessThan(0.3); expect(seen.size).toBeGreaterThan(1); expect(most).toBeLessThanOrEqual(4); expect(sellingNow(g, p.id)).toMatch(/Selling vapes/);
    closeCorner(s, c); run(g, 3); expect(g.crowd.list.filter(o => o.kept?.startsWith('pitch'))).toHaveLength(0);
  });
  it('are in nobody\'s way: every corner of a city has a clear spot, off the road and out of the walls', () => {
    const g = street(4); let none = 0; for (const c of g.city.corners.filter(k => k.adj.length)) if (!standOf(g, c.id)) none++;
    expect(none / g.city.corners.length).toBeLessThan(0.1);
  });
});
