import { describe, expect, it } from 'vitest';
import { cornersPlay, sellingNow, standOf } from '../src/game/corners';
import { schedulePlay } from '../src/game/schedule';
import { ASK, CORNERS, askOf, crowdAt, setAsk, closeCorner, cornerOf, cornerPrice, customers, forecast, kindOf, lookOf, moodOf, mostOf, openCorner, pitchAt, refuses, supply, swing, trend, wants, type Good } from '../src/sim/corners';
import { Sim, type Biz, type State } from '../src/sim/sim';
import { FURN, TIERS } from '../src/sim/data';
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
    expect(supply(s, p, 'weed').n).toBe(0); b.store.shake = 5; expect(supply(s, p, 'weed').n).toBe(0); b.store.drybags = 5; expect(supply(s, p, 'weed')).toEqual({ item: 'drybags', n: 5 }); b.store.shake = 0; b.store.drybags = 0;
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
    const old = copy(s); delete (old.x as unknown as Record<string, unknown>).corners; expect(new Sim(old).state.x.corners).toEqual({ pitches: {}, moods: {}, had: {}, looks: {}, press: {}, raid: null });
    keep(s, c, false); s.advance(1.01); expect(s.state.x.corners.pitches[c]).toBeUndefined(); expect(cornerOf(s, p)).toBe(-1);
  });
  it('brings the price down as it sells, and stops once the corner has had enough for the day', () => {
    const { s, b, c, p } = set(new Sim(4), 'chip', 4000), d = s.city.corners[c].district, was = s.state.market[d].chip!, most = Math.round(mostOf(s, c, 'chip')); s.state.hour = 0.5;
    let most1 = 0; for (let h = 0; h < 23; h++) { keep(s, c); s.state.heat.fill(0); s.advance(1); most1 = Math.max(most1, pitchAt(s, c)!.today.n); }
    expect(most1).toBe(most); expect(wants(s, c, 'chip')).toBe(0); expect(s.state.market[d].chip!).toBeLessThan(was);
    // Neither another product nor another seller finds fresh customers there on the same day.
    expect(openCorner(s, c, p, 'weed').ok).toBe(true); expect(wants(s, c, 'weed')).toBe(0); const weed = b.store.weed; s.advance(0.3); expect(b.store.weed).toBe(weed);
    keep(s, c); s.advance(3); expect(wants(s, c, 'weed')).toBeGreaterThan(0);
  });
  it('says about what a seller will bring in, police included', () => {
    for (const good of ['weed', 'vapes', 'chip'] as const) {
      let said = 0, took = 0; for (const seed of [4, 7, 11, 23]) { const { s, b, c, p } = set(new Sim(seed), good); said += forecast(s, c, good, p).took * 7; const bump = s.bump.bind(s); s.bump = (k, n) => { if (k === 'earned') took += n ?? 1; bump(k, n); }; for (let h = 0; h < 168; h++) { keep(s, c); b.store[good] = 200; if (!pitchAt(s, c) && p.crew === 'runner') openCorner(s, c, p, good); s.advance(1); } }
      expect(took / said, good).toBeGreaterThan(0.7); expect(took / said, good).toBeLessThan(1.4);
    }
    const { s, c, p } = set(new Sim(4), null), d = s.city.corners[c].district, calm = forecast(s, c, 'chip', p); s.state.heat[d] = 90; const hot = forecast(s, c, 'chip', p); expect(hot.took).toBeLessThan(calm.took); expect(hot.lost).toBeGreaterThan(calm.lost);
  });
  it('keeps eight corners in a similar range, about $900 a day after wages and stock', () => {
    const cost = { weed: 2, vapes: 7.3, chip: 16 };
    for (const good of ['weed', 'vapes', 'chip'] as const) {
      let net = 0; const D = 28, seeds = [4, 23];
      for (const seed of seeds) {
        const s = new Sim(seed), b = own(s, shop(s, 'corner', 'laundry', 'diner', 'video')), crew = s.state.people.filter(q => q.job === 'street').slice(-8), cs: number[] = [s.lot(b).corner]; furnish(s, b.lot, 'shelf'); for (const p of crew) s.assign(p, 'runner', b.lot);
        // Spread across town: one to a district, then round again.
        for (let i = 0; cs.length < 8; i++) for (let k = 0; k < s.city.districts.length && cs.length < 8; k++) { const c = s.city.corners.filter(q => q.district === k && q.adj.length)[i]?.id; if (c !== undefined && !cs.includes(c)) cs.push(c); }
        const bump = s.bump.bind(s); s.bump = (k, n) => { if (k === 'earned') net += n ?? 1; bump(k, n); };
        for (let h = 0; h < D * 24; h++) {
          cs.forEach((c, i) => { keep(s, c); if (crew[i].crew !== 'runner') s.assign(crew[i], 'runner', b.lot); if (!pitchAt(s, c)) openCorner(s, c, crew[i], good); }); b.store[good === 'weed' ? 'baggies' : good] = 150; s.state.dirty = 5000; const day = s.state.day; s.advance(1);
          // Anything bigger is a thief at the racks, not a sale.
          const used = 150 - b.store[good === 'weed' ? 'baggies' : good]; if (used < 60) net -= used * cost[good]; if (s.state.day !== day) net -= s.payroll();
        }
      }
      const each = net / D / seeds.length; expect(each, good).toBeGreaterThan(650); expect(each, good).toBeLessThan(1200);
    }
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

describe('what a corner charges', () => {
  it('trades buyers for money on each sale, and stays with the corner', () => {
    const { s, c, p } = set(new Sim(4)), was = { price: cornerPrice(s, c, 'weed'), crowd: customers(s, c, 'weed'), most: mostOf(s, c, 'weed') };
    expect(setAsk(s, c, 'high').ok).toBe(true); expect(cornerPrice(s, c, 'weed')).toBeCloseTo(was.price * 1.3); expect(customers(s, c, 'weed')).toBeCloseTo(was.crowd * crowdAt(s, c)); expect(mostOf(s, c, 'weed')).toBeCloseTo(was.most * crowdAt(s, c));
    openCorner(s, c, p, 'chip'); closeCorner(s, c); expect(askOf(s, c)).toBe('high'); expect(new Sim(copy(s)).state.x.corners.asks).toEqual({ [c]: 'high' });
    setAsk(s, c, 'standard'); expect(s.state.x.corners.asks).toEqual({}); expect(cornerPrice(s, c, 'weed')).toBe(was.price);
    keep(s, c, false); expect(setAsk(s, c, 'high').ok).toBe(false);
  });
  it('sells more at a discount and less at a high price', () => {
    const sold = (['discount', 'standard', 'high'] as const).map(t => { const { s, b, c } = set(new Sim(4), 'weed', 4000); setAsk(s, c, t); let n = 0; for (let d = 0; d < 6; d++) { b.store.weed = 4000; days(s, c, 1); n += pitchAt(s, c)!.last.n; } return n; });
    expect(sold[0]).toBeGreaterThan(sold[1]); expect(sold[1]).toBeGreaterThan(sold[2]);
  });
});

describe('who lives round the corner', () => {
  it('decides which price earns the most', () => {
    const { s, c } = set(new Sim(4)), d = s.city.corners[c].district, takes = (t: 'discount' | 'high') => TIERS[t].mult * crowdAt(s, c, t);
    s.state.wealth[d] = 0.7; expect(crowdAt(s, c, 'high')).toBe(ASK.high.poor); expect(takes('discount')).toBeGreaterThan(1); expect(takes('high')).toBeLessThan(1);
    s.state.wealth[d] = 1.4; expect(crowdAt(s, c, 'high')).toBe(ASK.high.rich); expect(takes('high')).toBeGreaterThan(1); expect(takes('discount')).toBeLessThan(1);
    expect(crowdAt(s, c, 'standard')).toBe(1);
  });
});
