import { describe, expect, it } from 'vitest';
import { closeCorner, corners, customers, forecast, goodsOf, hiding, lookOf, moodOf, onCorner, openCorner, pitchAt, shareOf, swing, wants, type Good } from '../src/sim/corners';
import { callOff, checkCount, gangOn, lookoutAt, muscle, postLookout, pressAt, pushIn, pushOdds, RISK, skimOdds, theirCorners, warnSeller, wareOf, watchFor, watching } from '../src/sim/pressure';
import { gradeOf } from '../src/sim/grade';
import { inJail, memberOf } from '../src/sim/crew';
import { GANGS, type Gang } from '../src/sim/data';
import { outfitOf } from '../src/sim/rivals';
import { Sim, type State } from '../src/sim/sim';
import { furnish, own, shop } from '../src/tour/stage';
import { cornersPlay, gather, sellingNow, standsOf } from '../src/game/corners';
import { schedulePlay } from '../src/game/schedule';
import type { Game } from '../src/game/game';
import { wallsAt } from '../src/render/corners';
import { entryU, groundHeight, lotFrame, shopLevel, shopSpan } from '../src/world/city';
import { pass, put, street } from './street';

const keep = (s: Sim, c: number, f = 0) => { s.state.influence[c] = s.state.influence[c].map((_, i) => (i === f ? 80 : 0)); };
const stock = { weed: 900, vapes: 900, chip: 900 };
function set(seed: number | Sim = 4, good: Good = 'weed', second?: Good) {
  const s = typeof seed === 'number' ? new Sim(seed) : seed, b = own(s, shop(s, 'corner', 'laundry', 'diner', 'video')), c = s.lot(b).corner, [p, w] = s.state.people.filter(q => q.job === 'street').slice(-2);
  furnish(s, b.lot, 'shelf'); Object.assign(b.store, stock); s.assign(p, 'runner', b.lot); s.assign(w, 'guard', b.lot); keep(s, c); s.state.dirty = 5000; s.state.hour = 12;
  expect(openCorner(s, c, p, good, second).ok).toBe(true); return { s, b, c, p, w };
}
/** Makes every roll of the dice with odds like these come up, and no other. */
const fix = (s: Sim, yes: (n: number) => boolean) => { s.rng.chance = yes; };
const hours = (s: Sim, c: number, n: number, each?: () => void) => { for (let h = 0; h < n; h++) { keep(s, c); each?.(); s.advance(1); } };

describe('two products on one corner', () => {
  it('sells both on what one corner buys, and turns the corner both ways', () => {
    const take = (second?: Good, seed = 4) => {
      const { s, c, b, p } = set(seed, 'weed', second), said = forecast(s, c, 'weed', p, second).took * 7, bump = s.bump.bind(s); let n = 0; s.bump = (k, v) => { if (k === 'cornerCash') n += v ?? 1; bump(k, v); };
      hours(s, c, 24 * 7, () => { s.state.heat.fill(0); Object.assign(b.store, stock); }); return { n, s, c, said };
    };
    const one = take(), two = take('vapes'); expect(goodsOf(pitchAt(two.s, two.c)!)).toEqual(['weed', 'vapes']); expect(goodsOf(pitchAt(one.s, one.c)!)).toEqual(['weed']);
    expect(moodOf(two.s, two.c, 'relaxed')).toBeGreaterThan(5); expect(moodOf(two.s, two.c, 'trendy')).toBeGreaterThan(5); expect(moodOf(one.s, one.c, 'trendy')).toBe(0);
    // One city's week swings from 0.6 to 1.7 times, so the takings are compared over three.
    const more = [5, 6]; expect(more.reduce((n, x) => n + take('vapes', x).n, two.n)).toBeGreaterThan(more.reduce((n, x) => n + take(undefined, x).n, one.n) * 0.9);
    expect(two.n / two.said).toBeGreaterThan(0.7); expect(two.n / two.said).toBeLessThan(1.4); expect(two.s.state.x.corners.had[two.c] ?? 0).toBeLessThanOrEqual(1);
  });
  it('keeps the trendy crowd away from Brick, and the same thing twice is one thing', () => {
    expect(shareOf(['vapes', 'chip'], 'vapes')).toBeLessThan(shareOf(['vapes', 'weed'], 'vapes')); expect(shareOf(['weed'], 'weed')).toBe(1);
    const { s, c, p } = set(); openCorner(s, c, p, 'weed', 'weed'); expect(pitchAt(s, c)!.second).toBeUndefined();
    openCorner(s, c, p, 'weed', 'chip'); s.advance(3); const had = pitchAt(s, c)!.today.n; openCorner(s, c, p, 'weed', 'chip'); expect(pitchAt(s, c)!.today.n).toBe(had);
  });
});

describe('police sweeps', () => {
  const swept = (lookout: boolean) => {
    const o = set(4, 'chip'), { s, c, w } = o; if (lookout) expect(postLookout(s, c, w).ok).toBe(true);
    const odds = RISK.quiet + RISK.sweep, spot = gradeOf(s, w, 'guard');
    s.state.heat.fill(100); fix(s, n => (n > odds * 0.9 && n <= odds) || n === RISK.taken || n === spot); return o;
  };
  it('cost goods and maybe the seller without a lookout', () => {
    const { s, b, c, p } = swept(false), was = b.store.chip; s.advance(1); expect(s.state.x.corners.raid).toMatchObject({ corner: c, warned: false });
    expect(b.store.chip).toBe(was - RISK.grab); expect(inJail(s, p)).toBe(true); expect(s.state.stats.sweptGoods).toBe(RISK.grab);
  });
  it('cost a couple of hours with one, who also covers the corners next to it', () => {
    const { s, b, c, p, w } = swept(true), was = b.store.chip; expect(watchFor(s, s.city.corners[c].adj[0])).toBe(w); s.advance(1);
    expect(b.store.chip).toBe(was); expect(inJail(s, p)).toBe(false); expect(hiding(s, pitchAt(s, c)!)).toBe(true); expect(onCorner(s, p)).toBe(false);
    fix(s, () => false); hours(s, c, 3); expect(hiding(s, pitchAt(s, c)!)).toBe(false); expect(onCorner(s, p)).toBe(true);
  });
  it('take a guard off the door, until they are called off or posted elsewhere', () => {
    const { s, b, c, w, p } = set(); expect(s.guards(b)).toContain(w); expect(postLookout(s, c, p).ok).toBe(false); postLookout(s, c, w); expect(watching(s, w)).toBe(c); expect(s.guards(b)).toHaveLength(0); expect(muscle(s, c)).toEqual([w]);
    const back = new Sim(JSON.parse(JSON.stringify(s.snapshot())) as State); expect(lookoutAt(back, c)?.id).toBe(w.id); callOff(s, c); expect(s.guards(b)).toContain(w);
    postLookout(s, c, w); s.assign(w, 'runner', b.lot); expect(lookoutAt(s, c)).toBeUndefined(); s.advance(1.01); expect(s.state.x.corners.looks[c]).toBeUndefined();
  });
  it('are part of the estimate', () => {
    const { s, c, p, w } = set(4, 'chip'); s.state.heat.fill(90); const bare = forecast(s, c, 'chip', p); postLookout(s, c, w); const safe = forecast(s, c, 'chip', p);
    expect(safe.took).toBeGreaterThan(bare.took);
  });
});

describe('gangs pushing in', () => {
  const g = 1 as Gang, deal = (s: Sim) => { outfitOf(s, g).treaties = [{ kind: 'turf', until: s.now() + 99, against: 0 }]; };
  it('comes from a gang next door, less with a guard about, and never through a deal', () => {
    const { s, c, w } = set(), far = s.city.corners.find(k => k.id !== c && !s.city.corners[c].adj.includes(k.id))!.id, theirs = s.state.biz.filter(q => q.faction === g);
    for (const b of theirs) s.lot(b).corner = far; expect(pushOdds(s, c, g)).toBe(0); s.lot(theirs[0]).corner = s.city.corners[c].adj[0];
    const guarded = pushOdds(s, c, g); w.crew = 'idle'; expect(pushOdds(s, c, g)).toBeGreaterThan(guarded); expect(guarded).toBeGreaterThan(0); deal(s); expect(pushOdds(s, c, g)).toBe(0);
  });
  it('takes trade, asks for a sit-down, and ends with a deal', () => {
    const { s, c } = set(), was = customers(s, c, 'weed'), all = wants(s, c, 'weed'); outfitOf(s, g).temper = 'greedy'; pushIn(s, c, g);
    expect(customers(s, c, 'weed')).toBeCloseTo(was * RISK.left); expect(wants(s, c, 'weed')).toBeLessThan(all); expect(outfitOf(s, g).wants?.kind).toBe('turf');
    const turf = s.state.influence.map(() => [0, 0, 0, 0, 0]); corners.turf(s, turf); expect(turf[c][g]).toBe(RISK.turf);
    deal(s); keep(s, c); s.advance(1.01); expect(pressAt(s, c)).toBeUndefined();
  });
  it('ends when a guard sees them off', () => { const { s, c } = set(); pushIn(s, c, g); fix(s, n => n > 0.15 && n < 0.9); hours(s, c, 24, () => s.state.heat.fill(0)); expect(pressAt(s, c)).toBeUndefined(); });
  it('gets the seller hurt when nobody stands up to them', () => {
    const { s, c, p, w } = set(); w.crew = 'idle'; pushIn(s, c, g); fix(s, n => n === RISK.beat); hours(s, c, 24 * 5, () => { s.state.heat.fill(0); s.state.hostility.fill(0); });
    expect(memberOf(s, p).health).toBeLessThan(100); closeCorner(s, c); s.advance(1.01); expect(pressAt(s, c)).toBeUndefined();
  });
});

describe('sellers who skim', () => {
  it('is down to trust and character', () => { const { s, p } = set(); p.rel = 0; const low = skimOdds(s, p); p.rel = 30; expect(skimOdds(s, p)).toBeLessThan(low); p.rel = RISK.loyal; expect(skimOdds(s, p)).toBe(0); });
  it('costs a share of the money until the count is checked', () => {
    const { s, c, p } = set(), said: string[] = [], say = s.say.bind(s); s.say = (t, ...r) => { said.push(t); say(t, ...r); };
    s.state.heat.fill(0); expect(checkCount(s, c).text).toMatch(/adds up/); expect(checkCount(s, c).ok).toBe(false);
    pitchAt(s, c)!.skim = { on: true, kept: 0, day: s.state.day, told: false, caught: false }; p.rel = 90; hours(s, c, 72, () => s.state.heat.fill(0));
    const { kept } = pitchAt(s, c)!.skim!; expect(kept).toBeGreaterThan(5); expect(said.some(t => t.includes('a little light'))).toBe(true); expect(warnSeller(s, c).ok).toBe(false);
    expect(checkCount(s, c).text).toContain(`$${kept}`); const cash = s.state.dirty; expect(warnSeller(s, c).ok).toBe(true); expect(s.state.dirty).toBe(cash + Math.round(kept * RISK.back)); expect(pitchAt(s, c)!.skim!.on).toBe(false);
  });
});

describe('corners the gangs sell on', () => {
  it('gives each gang a product that stays, and turns its corners only so far', () => {
    const { s } = set(), wares = GANGS.map(g => wareOf(s, g)), mood = { weed: 'relaxed', vapes: 'trendy', chip: 'rough' } as const; expect(new Set(wares).size).toBe(3);
    const all = GANGS.flatMap(g => theirCorners(s, g).map(c => [c, g] as const)); expect(all.length).toBeGreaterThan(2); const [c, g] = all[0], ware = wareOf(s, g);
    for (let h = 0; h < 24 * 14; h++) { keep(s, c, g); s.advance(1); } expect(lookOf(s, c)).toBe(mood[ware]); expect(moodOf(s, c, mood[ware])).toBeLessThanOrEqual(RISK.theirs); if (ware === 'chip') expect(swing(s, c, 'diner')).toBeLessThan(0);
    keep(s, c, 0); expect(gangOn(s, c)).toBe(0);
  });
});

describe('trouble in the street', () => {
  const run = (g: Game, seconds: number, each?: () => void) => { const dt = 1 / 30; for (let t = 0; t < seconds; t += dt) { pass(g, dt); schedulePlay.step!(g, dt); cornersPlay.step!(g, dt); each?.(); } };
  const by = (g: Game, c: number, away = 12) => { const q = standsOf(g, c)[0], x = q.x - Math.sin(q.yaw) * away, z = q.z - Math.cos(q.yaw) * away; put(g, x, groundHeight(g.city, x, z), z); g.player.yaw = q.yaw; };
  it('shows the lookout, and a sweep brings a whistle and two officers who leave again', () => {
    const g = street(4), { s, c, w } = set(g.sim); postLookout(s, c, w); by(g, c); gather(g); expect(g.crowd.list.find(a => a.person === w)?.kept).toBe(`watch${c}`); expect(sellingNow(g, w.id)).toMatch(/lookout/);
    const heard: string[] = []; g.sfx = n => { heard.push(n); }; s.state.x.corners.raid = { corner: c, at: s.now(), warned: true }; pitchAt(s, c)!.hide = s.now() + 2; run(g, 2); expect(heard).toContain('whistle');
    const cops = () => g.crowd.list.filter(a => a.kind === 'cop' && a.kept); expect(cops().length).toBeGreaterThan(0); run(g, 75); expect(cops()).toHaveLength(0); expect(g.crowd.list.some(a => a.kept === `pitch${c}b`)).toBe(false);
  });
  it('puts a rival by the seller, who gives up the corner when knocked down', () => {
    const g = street(4), { s, c, p } = set(g.sim); s.state.hostility.fill(0); pushIn(s, c, 1); by(g, c); gather(g); const man = g.crowd.list.find(a => a.kept === `press${c}`)!; expect(man.gang).toBe(1); expect(g.crowd.list.some(a => a.person === p)).toBe(true);
    g.crowd.hurt(man, 500, true); run(g, 1.2); expect(pressAt(s, c)).toBeUndefined(); expect(g.crowd.list.some(a => a.kept === `press${c}`)).toBe(false);
  });
  it('has the gangs sell on their own corners, in their hours', () => {
    const g = street(4), { sim: s } = g, gang = GANGS.find(k => theirCorners(s, k).length)!, c = theirCorners(s, gang)[0]; s.state.hostility.fill(0); s.state.hour = 21; by(g, c); gather(g);
    const man = g.crowd.list.find(a => a.kept === `gang${c}`)!; expect(man.kind).toBe('goon'); expect(man.gang).toBe(gang); expect(g.crowd.list.some(a => a.kept === `gang${c}b`)).toBe(true); s.state.hour = 9; put(g, 9999, 0, 9999); run(g, 1.2); expect(g.crowd.list.some(a => a.kept?.startsWith('gang'))).toBe(false);
  });
  it('pastes nothing over a door or a shop front', () => {
    const { city } = new Sim(4); let bills = 0, glass = 0;
    for (const { id } of city.corners) { const w = wallsAt(city, id); bills += w.bills.length; glass += w.glass.length; expect(w.bills.length).toBeLessThan(90);
      for (const b of w.bills) for (const l of city.lots) { if (l.corner !== id || l.slant || l.mark) continue; const f = lotFrame(l), [ox, oz] = f.at(0, 0), v = (b.x - ox) * f.nx + (b.z - oz) * f.nz, u = (b.x - ox) * f.rx + (b.z - oz) * f.rz; if (Math.abs(v) > 0.1 || b.rx !== f.rx || b.rz !== f.rz || u < 0 || u > f.w) continue;
        expect(u + b.w <= entryU(l) - 0.6 || u >= entryU(l) + 0.6).toBe(true); if (l.biz && !shopLevel(l)) { const [a, e] = shopSpan(l); expect(u + b.w <= a || u >= e).toBe(true); } } }
    expect(bills).toBeGreaterThan(100); expect(glass).toBeGreaterThan(300);
  });
});
