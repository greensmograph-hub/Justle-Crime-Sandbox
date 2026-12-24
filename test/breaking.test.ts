import { describe, expect, it } from 'vitest';
import { buildLevel } from '../src/interiors/build';
import { BREAKING, brokenAt, damage, damageOf, stageOf } from '../src/sim/breaking';
import { BUST, bustFrom, claimBust, noteCollection, offerBust, takeBust } from '../src/sim/bust';
import { errands, rough, send } from '../src/sim/rough';
import { SHOPFIT, equipmentOf, hasEquipment, smashable, tradeLeft } from '../src/sim/shopfit';
import { Sim, type Person, type Biz } from '../src/sim/sim';
import { generateCity, type BizKind } from '../src/world/city';
import { planOf } from '../src/world/interior';

const sim = () => new Sim(23);
const shop = (s: Sim) => s.state.biz.find(b => b.faction === -1 && b.status === 'free' && smashable(s, b.lot))!;
const wreck = (s: Sim, b: Biz, by: 'player' | 'crew' = 'player') => { for (let i = 0; i < 2; i++) damage(s, 'shop', b.lot, i, BREAKING.tough, by); };
/** Somebody with a job to give, trusted enough. */
function giver(s: Sim): Person {
  const p = s.state.people.find(q => { q.rel = BUST.trust + 4; for (let i = 0; i < BUST.collections; i++) noteCollection(s, q); const ok = typeof offerBust(s, q) !== 'string'; if (!ok) q.rel = 0; return ok; })!;
  expect(p).toBeDefined(); return p;
}
const morning = (s: Sim) => { const day = s.state.day; while (s.state.day === day) s.advance(1); };

describe('shop equipment', () => {
  it('has two pieces standing in every shop, and none in the player\'s own', () => {
    const bad: string[] = [];
    for (let n = 0; n < 4; n++) {
      const c = generateCity(n * 7919 + 1);
      for (const l of c.lots) {
        if (!hasEquipment(l.biz)) continue; const plan = planOf(c, l.id);
        for (const v of plan.levels) {
          if (!v.rooms.some(r => r.kind === 'shop' && r.place === l.id)) continue;
          const got = buildLevel(c, plan, v, () => false).breakables; if (got.length && got.length !== 2) bad.push(`${l.biz} ${got.length}`);
          expect(buildLevel(c, plan, v, () => true).breakables).toEqual([]);
        }
      }
    }
    expect(bad).toEqual([]);
  });
  it('costs the player the owner\'s trust, and the shop its custom', () => {
    const s = sim(), b = shop(s), owner = s.state.people[b.owner], was = owner.rel;
    damage(s, 'shop', b.lot, 0, 30, 'player');
    expect(stageOf(s, 'shop', b.lot, 0)).toBe(1); expect(owner.rel).toBeLessThanOrEqual(was - 15); expect(tradeLeft(s, b.lot)).toBe(1);
    const then = owner.rel, foot = s.footfall(b);
    damage(s, 'shop', b.lot, 0, 30, 'player'); expect(owner.rel).toBe(then);
    wreck(s, b);
    expect(brokenAt(s, 'shop', b.lot)).toBe(2); expect(owner.rel).toBeLessThan(then);
    expect(s.footfall(b)).toBeCloseTo(foot * (1 - 2 * SHOPFIT.lost)); expect(b.closedUntil).toBeGreaterThan(s.now());
    expect(damage(s, 'shop', b.lot, 0, 30, 'player')).toBeNull();
  });
  it('is replaced out of the till, one piece a morning, and stays broken in a poor shop', () => {
    const s = sim(), b = shop(s), kit = equipmentOf(s.kind(b) as BizKind);
    wreck(s, b, 'crew'); b.till = 0; morning(s);
    expect(brokenAt(s, 'shop', b.lot)).toBe(2);
    b.till = 3000; morning(s);
    expect(brokenAt(s, 'shop', b.lot)).toBe(1); expect(b.till).toBeLessThan(3000 - kit[0].cost + 600);
    b.till = 3000; morning(s);
    expect(damageOf(s, 'shop', b.lot, 1)).toBe(0); expect(s.state.x.breaking.sites).toEqual({});
  });
});

describe('bust up jobs', () => {
  it('pays once everything is smashed, and half if somebody got hurt', () => {
    const s = sim(), p = giver(s); expect(takeBust(s, p).ok).toBe(true);
    const j = bustFrom(s, p)!; expect(claimBust(s, j).ok).toBe(false);
    wreck(s, s.bizAt(j.lot)!); s.advance(1); expect(j.done).toBe(true);
    j.hurt = true; const cash = s.state.dirty; expect(claimBust(s, j).ok).toBe(true);
    expect(s.state.dirty - cash).toBe(Math.round(j.pay * BUST.hurt)); expect(offerBust(s, p)).toMatch(/Ask again/);
  });
  it('lapses when left undone', () => {
    const s = sim(), p = giver(s); takeBust(s, p); const rel = p.rel;
    for (let i = 0; i <= BUST.hours; i++) s.advance(1);
    expect(bustFrom(s, p)).toBeUndefined(); expect(p.rel).toBeLessThan(rel);
  });
  it('can be handed to a corner crew, who break the place and keep a cut', () => {
    let done = 0;
    for (let seed = 1; seed < 40 && !done; seed++) {
      const s = new Sim(seed), p = giver(s); takeBust(s, p); const j = bustFrom(s, p)!, c = s.state.x.rivals.crews.find(q => !q.hustle && q.state === 'here'); if (!c) continue;
      s.state.dirty = 1000; const [e] = errands(s, 'bust'); expect(send(s, c, 'bust', 0, [], -1, e.key).ok).toBe(true); expect(errands(s, 'bust')).toEqual([]);
      const cash = s.state.dirty; rough.day(s);
      if (bustFrom(s, p)) continue;
      done++; expect(brokenAt(s, 'shop', j.lot)).toBe(2); expect(s.state.dirty - cash).toBeGreaterThan(0); expect(s.state.dirty - cash).toBeLessThan(j.pay);
    }
    expect(done).toBe(1);
  });
  it('sends a crew after a debt owed for a job', () => {
    let done = 0;
    for (let seed = 1; seed < 40 && !done; seed++) {
      const s = new Sim(seed), c = s.state.x.rivals.crews.find(q => !q.hustle && q.state === 'here'); if (!c) continue;
      const b = shop(s), owner = s.state.people.find(q => q.job === 'owner' && q.id !== b.owner)!;
      s.state.jobs.push({ id: 900, giver: owner.id, kind: 'collect', target: b.lot, item: 'soil', n: 0, pay: 100, due: s.now() + 40, done: false });
      s.state.dirty = 100; expect(send(s, c, 'collect', 0, [], -1, 'job:900').ok).toBe(true); const cash = s.state.dirty; rough.day(s);
      if (s.state.jobs.length) continue;
      done++; expect(s.state.dirty - cash).toBe(70);
    }
    expect(done).toBe(1);
  });
});
