import { isStraight } from '../src/sim/straight';
import { GROW } from '../src/sim/grow';
import { describe, expect, it } from 'vitest';
import { FRONTS, FRONT_COST } from '../src/sim/data';
import { around, canPush, closeFront, dailyTake, dropFor, frontAt, grit, grow, payersOf, pullBack, push, refusalOf, sendCrew, settle, tillOf, waiting } from '../src/sim/fronts';
import { crewAt } from '../src/sim/rivals';
import { is, type Quirk } from '../src/sim/persona';
import { Sim, type Biz, type State } from '../src/sim/sim';

const seeds = [3, 11, 42];
/** A city without rivals, so that only the player's own places count. */
const quiet = (seed: number) => { const s = new Sim(seed); s.state.x.rivals.crews.length = 0; for (const b of s.state.biz) if (b.faction > 0) { b.faction = -1; b.status = 'free'; } for (const v of s.state.influence) v.fill(0, 1); s.state.gangCash.fill(0); return s; };
/** A front well away from home, with a street running off every way. */
const start = (seed: number) => {
  const s = quiet(seed), home = s.city.corners[s.city.lots[s.city.home].corner], b = s.state.biz.find(q => { const c = s.city.corners[s.lot(q).corner]; return q.faction === -1 && q.owner >= 0 && s.kind(q) !== 'bank' && !isStraight(s, q) && s.control(c.id) < 0 && !crewAt(s, c.id) && c.adj.length >= 4 && Math.hypot(c.x - home.x, c.z - home.z) > 200 && c.adj.every(n => s.control(n) < 0 && !crewAt(s, n)); })!, p = s.state.people[b.owner]; p.rel = 40; p.favors = 1; s.state.dirty = 9000; expect(s.makeFront(b).ok).toBe(true); return { s, b, f: frontAt(s, b.lot)! };
};
const hold = (s: Sim, b: Biz) => { s.state.influence[s.lot(b).corner] = [60, 0, 0, 0, 0]; return b; };
const owner = (s: Sim, b: Biz) => s.state.people[b.owner];
const shop = (s: Sim, has: Quirk[], not: Quirk[] = []) => s.state.biz.find(b => b.faction === -1 && b.owner >= 0 && !isStraight(s, b) && s.kind(b) !== 'bank' && !crewAt(s, s.lot(b).corner) && !owner(s, b).met && has.every(q => is(owner(s, b), q)) && !not.some(q => is(owner(s, b), q)))!;

describe('fronts', () => {
  it('hold their own corner, and only the ones they grow into', () => {
    for (const seed of seeds) {
      const { s, b, f } = start(seed), own = s.lot(b).corner, { adj } = s.city.corners[own]; s.advance(24 * 4); expect(s.control(own)).toBe(0); for (const c of adj) expect(s.control(c), `${seed}`).not.toBe(0);
      const [c, d] = around(s, b.lot).filter(q => q.is === 'open').map(q => q.id); expect(grow(s, b.lot, c).ok).toBe(true); expect(grow(s, b.lot, d).ok).toBe(false);
      s.advance(FRONTS.grow[0] + 1); expect(f.grown).toEqual([c]); expect(s.control(c)).toBe(0); s.advance(24 * 3); expect(s.control(c)).toBe(0);
      pullBack(s, b.lot, c); s.advance(24 * 5); expect(s.control(c)).not.toBe(0);
    }
  });
  it('stop at corners a rival holds', () => {
    const { s, b } = start(11), c = around(s, b.lot).find(q => q.is === 'open')!.id; s.state.influence[c] = [0, 30, 0, 0, 0]; expect(grow(s, b.lot, c).ok).toBe(false);
    const d = around(s, b.lot).find(q => q.is === 'open')!.id; grow(s, b.lot, d); s.state.influence[d] = [0, 60, 0, 0, 0]; s.advance(2); expect(frontAt(s, b.lot)!.next).toBe(-1);
  });
  it('stay off corners with a crew on them, or that a deal rules out', () => {
    const { s, b } = start(11), [c, d] = around(s, b.lot).filter(q => q.is === 'open').map(q => q.id), r = s.state.x.rivals, crew = new Sim(11).state.x.rivals.crews[0]; r.crews.push({ ...crew, corner: c, state: 'here' }); expect(grow(s, b.lot, c).ok).toBe(false);
    r.outfits[0].treaties.push({ kind: 'turf', until: s.now() + 99, against: 0 }); s.state.biz.find(q => s.lot(q).corner === d && q.owner >= 0 || s.city.corners[d].adj.includes(s.lot(q).corner) && q.faction === -1)!.faction = 1; expect(grow(s, b.lot, d).ok).toBe(false);
  });
  it('pay for their corners, and close when nobody covers what they are short', () => {
    const { s, b, f } = start(42); f.grown = s.city.corners[s.lot(b).corner].adj.slice(0, 4); expect(dailyTake(s, b.lot)).toBeLessThan(0);
    s.advance(24 * 3); expect(tillOf(s, b.lot)).toBeLessThan(0); expect(f.red).toBeGreaterThan(1); expect(waiting(s)[0]).toBe(b.lot);
    const cash = s.state.dirty; expect(settle(s, b.lot).ok).toBe(true); expect(s.state.dirty).toBeLessThan(cash); expect(f.red).toBe(0);
    const rel = owner(s, b).rel; s.advance(24 * (FRONTS.patience + 1)); expect(b.status).toBe('free'); expect(tillOf(s, b.lot)).toBe(0); expect(owner(s, b).rel).toBeLessThan(rel);
  });
  it('can be handed back, with the envelopes', () => {
    const { s, b } = start(3); s.advance(24); const n = tillOf(s, b.lot), cash = s.state.dirty; expect(n).toBeGreaterThan(0); expect(closeFront(s, b.lot).ok).toBe(true); expect(s.state.dirty).toBe(cash + Math.round(n)); expect(b.faction).toBe(-1);
  });
  it('cost nothing but the favor from a shop that pays already, and reach one corner less', () => {
    const { s } = start(11), b = hold(s, shop(s, [], ['upright', 'timid'])), p = owner(s, b); p.rel = 40; p.favors = 1; b.protect = true; const cash = s.state.dirty;
    expect(s.makeFront(b).ok).toBe(true); expect(s.state.dirty).toBe(cash); expect(frontAt(s, b.lot)!.most).toBeLessThan(4); expect(b.protect).toBe(false);
  });
  it('are turned down by the upright, and by the nervous on turf that is already held', () => {
    const { s } = start(11), a = shop(s, ['upright']), n = shop(s, ['timid'], ['upright']); for (const b of [a, n]) { owner(s, b).rel = 25; owner(s, b).favors = 2; }
    expect(s.makeFront(a).ok).toBe(false); owner(s, a).rel = 40; expect(s.makeFront(a).ok).toBe(true);
    const inf = s.state.influence[s.lot(n).corner]; inf.fill(0); expect(s.frontCost(n)).toBe(Math.round((FRONT_COST + 150 * (s.owned().length - 1)) * FRONTS.nervous)); hold(s, n); expect(s.makeFront(n).ok).toBe(false); inf.fill(0); s.state.influence[s.lot(n).corner] = [0, 0, 0, 0, 0]; expect(s.makeFront(n).ok).toBe(true);
  });
  it('take their envelopes with them when a rival or a raid gets there', () => {
    const { s, b } = start(3); s.advance(24); expect(tillOf(s, b.lot)).toBeGreaterThan(0); b.closedUntil = s.now() + 48; s.advance(1); expect(tillOf(s, b.lot)).toBe(0); expect(frontAt(s, b.lot)).toBeDefined(); b.status = 'gang'; b.faction = 1; s.advance(1); expect(s.state.x.fronts.fronts[b.lot]).toBeUndefined();
  });
});

describe('protection', () => {
  it('goes into an envelope at the nearest place, less a cut', () => {
    const { s, b: front } = start(11), b = hold(s, shop(s, [], ['upright'])), p = owner(s, b); p.rel = 40; b.till = 900; expect(s.askProtection(b).ok).toBe(true); expect(p.rel).toBe(40);
    const lot = dropFor(s, b); expect(payersOf(s, lot)).toContain(b); const due = s.protection(b), before = tillOf(s, lot), cash = s.state.dirty; s.advance(24 - s.state.hour + 0.1);
    expect(tillOf(s, lot) - before - (lot === front.lot ? s.protection(front) : 0)).toBe(Math.round(due * (1 - FRONTS.cut))); expect(s.state.dirty).toBe(cash - GROW.light); // only the light over the plant at home
  });
  it('is thin when business is bad, and stops when the corner is lost', () => {
    const { s } = start(11), b = hold(s, shop(s, [], ['upright'])); owner(s, b).rel = 40; s.askProtection(b); b.till = 10; const lot = dropFor(s, b), had = tillOf(s, lot); s.advance(24 - s.state.hour + 0.1); expect(tillOf(s, lot) - had).toBeLessThan(50); expect(b.protect).toBe(true);
    s.state.influence[s.lot(b).corner] = [0, 0, 0, 0, 0]; s.advance(24); expect(b.protect).toBe(false);
  });
  it('can be forced: some give in at once, some need more days, and the upright close instead', () => {
    for (const seed of seeds) {
      const s = quiet(seed), all = s.state.biz.filter(b => b.faction === -1 && b.owner >= 0 && s.kind(b) !== 'bank' && !crewAt(s, s.lot(b).corner)), need = all.map(b => grit(owner(s, b))).filter(Number.isFinite);
      expect(Math.min(...need)).toBe(1); expect(Math.max(...need)).toBeGreaterThan(2);
      for (const b of all.slice(0, 25)) {
        const p = owner(s, b); p.rel = -20; b.till = 900; hold(s, b); expect(s.askProtection(b).ok).toBe(false); expect(refusalOf(s, b.lot)).toBeDefined(); let n = 0;
        while (canPush(s, b) && n < 9) { n++; const r = push(s, b); expect(canPush(s, b)).toBe(false); if (r.ok) break; s.state.day++; }
        if (is(p, 'upright')) { expect(b.status).toBe('shut'); expect(n).toBe(3); } else { expect(n).toBe(grit(p)); expect(b.protect).toBe(true); }
      }
    }
  });
  it('can be left to somebody from the crew', () => {
    const { s } = start(11), b = hold(s, shop(s, [], ['upright'])), p = s.state.people.find(q => q.job === 'street')!; p.crew = 'guard'; p.post = s.city.home; owner(s, b).rel = -20; s.askProtection(b);
    expect(sendCrew(s, p, b).ok).toBe(true); expect(sendCrew(s, p, b).ok).toBe(false); s.advance(FRONTS.errand + 1); expect(s.state.stats.smashed).toBe(1); expect(s.state.x.fronts.errands[p.id]).toBeUndefined();
  });
  it('is picked up by a runner posted at a front', () => {
    const { s, b } = start(3), p = s.state.people.find(q => q.job === 'street')!; p.crew = 'runner'; p.post = b.lot; s.state.x.fronts.tills[b.lot] = 100; const cash = s.state.dirty; s.advance(1); expect(tillOf(s, b.lot)).toBe(0); expect(s.state.dirty).toBe(cash + 100);
  });
});

it('keeps the turf of saves from before fronts had to grow', () => {
  const { s, b } = start(11), adj = s.city.corners[s.lot(b).corner].adj; for (const c of adj) s.state.influence[c] = [5, 0, 0, 0, 0];
  const old = JSON.parse(JSON.stringify(s.snapshot())) as State; delete (old.x as Partial<State['x']>).fronts; const t = new Sim(old); expect(frontAt(t, b.lot)!.grown).toEqual(adj.slice(0, FRONTS.most)); t.advance(48); for (const c of adj.slice(0, FRONTS.most)) expect(t.control(c)).toBe(0);
});
