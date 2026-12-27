import { describe, expect, it } from 'vitest';
import { hasWeapon } from '../src/sim/arms';
import { refuses } from '../src/sim/rough';
import { SCORES, answerCall, choices, crewsFor, knowsScore, payWatch, sendOn, takeScore, there, tip, scores, planSpoil, targetsFor, caller, handsFor, payTipster, ready, sendOwn, when, type Score } from '../src/sim/scores';
import { Sim, type State } from '../src/sim/sim';
import { seeCrew, seeGang } from '../src/sim/unlocks';
import { GOODS } from '../src/sim/corners';
import { SABOTAGE, isBad, lure, sabotage, testCorner, trustIn } from '../src/sim/sabotage';
import { hasBack } from '../src/sim/shipments';
import { scoreSpot } from '../src/game/scores';
import { CURB } from '../src/world/city';
import { put, street } from './street';

/** A game with a trusted friend who knows of something, and a crew the player knows. */
function setup(seed = 1) {
  const s = new Sim(seed); s.state.dirty = 2000; s.state.weapons = { bat: true, pistol: true, ammo: 30 };
  const c = s.state.x.rivals.crews.find(q => !q.hustle)!; seeCrew(s, c.corner);
  for (const p of s.state.people) if (p.job === 'owner' || p.job === 'street') { p.rel = 45; p.met = true; }
  const p = s.state.people.find(q => knowsScore(s, q))!; return { s, c, p };
}
/** The plainest sort of score: money in the back of a shop, to be had now. */
const inside = (s: Sim, q: Score) => { const b = s.state.biz.find(o => o.lot < 1000 && o.faction === -1 && o.status !== 'shut' && o.owner >= 0 && o.owner !== q.from && hasBack(s, o.lot) && !['bank', 'checks', 'home'].includes(s.kind(o)))!; b.till = 800; Object.assign(q, { kind: 'takings', lot: b.lot, gang: 0, said: 500, short: false, opens: undefined, x: undefined, z: undefined, item: undefined, players: undefined, until: s.now() + 72 }); return b; };
const later = (s: Sim, hours: number) => { for (let t = 0; t < hours; t += 0.5) s.advance(0.5); };
const copy = (s: Sim) => JSON.parse(JSON.stringify(s.snapshot())) as State;
/** Sends a crew and waits for the phone. */
function out(seed = 1) { const g = setup(seed); tip(g.s, g.p); const q = g.s.state.x.scores.list[0]; inside(g.s, q); expect(sendOn(g.s, g.c, q, ['gun']).ok).toBe(true); later(g.s, SCORES.travel + 0.5); return { ...g, q, r: g.s.state.x.scores.runs[0] }; }
/** Sets the dice for the end of a job. */
const dice = (s: Sim, good: boolean) => { s.rng.chance = () => good; };

describe('scores', () => {
  it('come from people who trust the player, about money that is really there', () => {
    for (const seed of [1, 23, 4]) {
      const { s, p } = setup(seed); p.rel = SCORES.trust - 1; expect(tip(s, p).ok).toBe(false); p.rel = 45; expect(tip(s, p).ok).toBe(true);
      const q = s.state.x.scores.list[0]; expect(there(s, q)).toBeGreaterThan(0); expect(there(s, q)).toBeLessThanOrEqual(q.said);
      expect(q.said).toBeLessThanOrEqual(SCORES.drop[1] + SCORES.game[1]); expect(tip(s, p).ok).toBe(false);
    }
  });
  it('can be watched for a fee, taken in person, and only once', () => {
    const { s, p } = setup(); tip(s, p); const q = s.state.x.scores.list[0]; inside(s, q);
    expect(payWatch(s, q).ok).toBe(true); later(s, SCORES.wait + 0.5); expect(q.watched).toBe(true);
    const n = there(s, q), before = s.state.dirty; expect(takeScore(s, q).ok).toBe(true);
    expect(s.state.dirty - before + (s.state.hand?.item === 'cash' ? s.state.hand.n : 0)).toBe(n); expect(s.state.x.scores.list).toHaveLength(0);
  });
  it('a crew rings from the spot and does what it is told', () => {
    for (const good of [true, false]) {
      const { s, c, r } = out(); expect(r.stage).toBe('call'); expect(hasWeapon(s, 'pistol')).toBe(false); expect(refuses(s, c, 'find')).toBeTruthy();
      const before = s.state.dirty; expect(answerCall(s, r, choices(r)[0].key).ok).toBe(true); dice(s, good); later(s, SCORES.work + SCORES.wait + 0.5);
      expect(s.state.x.scores.runs).toHaveLength(0); expect(hasWeapon(s, 'pistol')).toBe(good); expect(s.state.dirty > before).toBe(good);
    }
  });
  it('lets the player call it off, and gets on without an answer', () => {
    const a = out(); answerCall(a.s, a.r, 'walk'); expect(hasWeapon(a.s, 'pistol')).toBe(true); expect(a.s.state.x.scores.list).toHaveLength(1);
    const b = out(); later(b.s, SCORES.answer + SCORES.work + SCORES.wait + 1); expect(b.s.state.x.scores.runs).toHaveLength(0);
  });
  it('go stale, and survive a save', () => {
    const { s, p } = setup(); tip(s, p); inside(s, s.state.x.scores.list[0]); const back = new Sim(copy(s)); expect(back.state.x.scores.list).toHaveLength(1);
    const q = back.state.x.scores.list[0]; back.state.day += 4; scores.day!(back); expect(back.state.x.scores.list.find(o => o.id === q.id)).toBeUndefined();
    const old = copy(s); delete (old.x as unknown as Record<string, unknown>).scores; expect(new Sim(old).state.x.scores.list).toHaveLength(0);
  });
  it('leaves a crew list only of crews the player knows', () => { const { s } = setup(); expect(crewsFor(s)).toHaveLength(1); });
});

describe('taking it yourself', () => {
  it('is offered in the back room, and can be walked to', () => {
    for (const seed of [1, 23, 4]) {
      const { s, p } = setup(seed); tip(s, p); const q = s.state.x.scores.list[0]; inside(s, q); const g = street(0, s), at = scoreSpot(g, q);
      put(g, at.x, CURB, at.z); g.update(1 / 30, { x: 0, z: 0, run: false, jump: false, brake: false, up: 0, crouch: false });
      expect(g.roomAt(g.player.x, g.player.z, g.player.y)?.building).toBe(q.lot);
      expect(Math.hypot(g.player.x - at.x, g.player.z - at.z)).toBeLessThan(2);
      expect(g.targets().map(t => t.label)).toContain('Take the money');
    }
  });
});

describe('how it is done, and what follows', () => {
  const hire = (s: Sim) => { const two = s.state.people.filter(p => p.job === 'street' && p.lot >= 0).slice(-2); for (const p of two) { p.crew = 'runner'; p.post = s.city.home; } return two; };
  it('sends the player\'s own people, who are off their work until it is done', () => {
    for (const good of [true, false]) {
      const { s, p } = setup(); const [a, b] = hire(s); tip(s, p); const q = s.state.x.scores.list[0]; inside(s, q);
      expect(sendOwn(s, [a.id, b.id], q).ok).toBe(true); expect(handsFor(s).map(o => o.id)).not.toContain(a.id); later(s, SCORES.travel + 0.5);
      const r = s.state.x.scores.runs[0]; expect(caller(s, r)?.id).toBe(a.id); const before = s.state.dirty; answerCall(s, r, choices(r)[0].key); dice(s, good); later(s, SCORES.work + SCORES.wait + 0.5);
      expect(s.state.x.scores.runs).toHaveLength(0); if (good) { expect(s.state.dirty - before).toBeGreaterThanOrEqual(500); expect(s.state.x.scores.owed[p.id].n).toBe(50); }
      else expect(s.state.x.scores.owed[p.id]).toBeUndefined();
    }
  });
  it('waits for dark when asked to', () => {
    const { s, c, p } = setup(); s.state.hour = 10; tip(s, p); const q = s.state.x.scores.list[0]; inside(s, q); sendOn(s, c, q, [], { night: true });
    later(s, 5); expect(s.state.x.scores.runs[0].stage).toBe('out'); later(s, SCORES.night - 10 - 5 + SCORES.travel + 0.5); expect(s.state.x.scores.runs[0].stage).toBe('call');
  });
  it('owes the tipster, who stops talking if never paid', () => {
    for (const pay of [true, false]) {
      const { s, p } = setup(); tip(s, p); inside(s, s.state.x.scores.list[0]); takeScore(s, s.state.x.scores.list[0]); const rel = p.rel;
      if (pay) { expect(payTipster(s, p).ok).toBe(true); expect(p.rel).toBeGreaterThan(rel); }
      else { s.state.day += 4; scores.day!(s); expect(p.rel).toBeLessThan(rel); p.rel = 50; expect(knowsScore(s, p)).toBe(false); }
      expect(s.state.x.scores.owed[p.id]).toBeUndefined();
    }
  });
  it('can cost the player when the people robbed find out', () => {
    const { s, p } = setup(); tip(s, p); const b = inside(s, s.state.x.scores.list[0]); takeScore(s, s.state.x.scores.list[0]); const owner = s.state.people[b.owner], rel = owner.rel;
    s.state.x.scores.after[0].loud = true; let hit = false;
    for (let i = 0; i < 20 && !hit; i++) { const a = s.state.x.scores.after[0] ?? { day: 0, lot: b.lot, gang: 0, take: 500, loud: true, crew: false }; s.state.x.scores.after = [{ ...a, day: s.state.day }]; scores.day!(s); hit = owner.rel < rel; s.state.day++; }
    expect(hit).toBe(true);
  });
  it('turns up every sort of score in time, each with somewhere to go', () => {
    const seen = new Set<string>();
    for (let seed = 1; seed < 8 && seen.size < 5; seed++) {
      const { s } = setup(seed);
      for (let d = 0; d < 40; d++) {
        s.state.day++; s.state.x.scores.told = {}; const p = s.state.people.find(o => knowsScore(s, o)); if (!p) continue; tip(s, p); const q = s.state.x.scores.list.pop()!; seen.add(q.kind);
        expect(there(s, q)).toBeGreaterThan(0); if (q.opens !== undefined) { expect(ready(s, q)).toBe(s.now() >= q.opens); expect(when(s, q)).toBeTruthy(); }
        if (q.kind === 'drop' || q.kind === 'truck') expect(Number.isFinite(q.x! + q.z!)).toBe(true);
      }
    }
    expect([...seen].sort()).toEqual(['drop', 'game', 'stash', 'takings', 'truck']);
  });
});

describe('word from friends', () => {
  it('comes by itself from somebody close, within what trust can reach', () => {
    const { s } = setup(); let got = false;
    for (let d = 0; d < 40 && !got; d++) { s.state.day++; scores.day!(s); got = s.state.x.scores.list.length > 0; }
    expect(got).toBe(true); expect(SCORES.friend).toBeLessThanOrEqual(50);
  });
});

describe('sabotaging rival supply', () => {
  /** A player with a runner selling next to a gang that sells the same. */
  function selling() {
    for (let seed = 1; seed < 40; seed++) {
      const { s, c } = setup(seed); const p = s.state.people.find(o => o.job === 'street' && o.lot >= 0)!; p.crew = 'runner'; p.post = s.city.home;
      for (const o of s.state.x.rivals.crews) seeCrew(s, o.corner); for (const o of s.state.x.rivals.outfits) seeGang(s, o.gang, false);
      for (const q of s.city.corners.filter(o => o.adj.length)) for (const good of GOODS) {
        s.state.influence[q.id][0] = 9; if (s.control(q.id) !== 0) continue; s.state.x.corners.pitches = { [q.id]: { good, who: p.id, today: { n: 1, took: 0 }, last: { n: 1, took: 0 }, told: -1 } };
        if (targetsFor(s).length) return { s, c, corner: q.id, good, seller: p }; s.state.influence[q.id][0] = 0;
      }
    }
    throw new Error('no rival nearby in any city');
  }
  it('cuts a batch, which costs them their buyers, faster when the player charges more', () => {
    const trust = (ask: 'standard' | 'high') => {
      const { s, corner } = selling(), m = targetsFor(s)[0]; if (ask === 'high') s.state.x.corners.asks = { [corner]: 'high' };
      expect(planSpoil(s, m).ok).toBe(true); const q = s.state.x.scores.list[0]; expect(takeScore(s, q).ok).toBe(true); expect(isBad(s, m.key)).toBe(true);
      sabotage.day!(s); sabotage.day!(s); return { s, m, corner, n: trustIn(s, m.key) };
    };
    const plain = trust('standard'), dear = trust('high'); expect(plain.n).toBeLessThan(100); expect(dear.n).toBeLessThan(plain.n);
    expect(lure(plain.s, plain.corner, plain.m.good)).toBeGreaterThan(1);
    plain.s.state.day += SABOTAGE.bad + 1; const low = trustIn(plain.s, plain.m.key); sabotage.day!(plain.s); expect(trustIn(plain.s, plain.m.key)).toBe(low + SABOTAGE.mends);
  });
  it('is a job a crew can be sent on', () => {
    const { s, c } = selling(), m = targetsFor(s).find(o => o.rival.crew?.corner !== c.corner)!; planSpoil(s, m); const q = s.state.x.scores.list[0]; expect(sendOn(s, c, q).ok).toBe(true);
    later(s, SCORES.travel + 0.5); const r = s.state.x.scores.runs[0]; answerCall(s, r, choices(r)[0].key); dice(s, true); later(s, SCORES.work + SCORES.wait + 0.5); expect(isBad(s, m.key)).toBe(true);
  });
  it('can be done to the player, unless the product is tested', () => {
    for (const tested of [false, true]) {
      const { s, corner } = selling(), m = targetsFor(s)[0]; s.state.x.pricewar.sore[m.key] = { n: 9, step: 3 }; if (tested) expect(testCorner(s, corner).ok).toBe(true);
      for (let d = 0; d < 60 && s.state.x.sabotage.mine[corner] === undefined; d++) { s.state.day++; if (tested) s.state.x.sabotage.tested[corner] = s.now() + 24; sabotage.day!(s); }
      expect(s.state.x.sabotage.mine[corner] !== undefined).toBe(!tested);
    }
  });
});
