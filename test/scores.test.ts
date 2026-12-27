import { describe, expect, it } from 'vitest';
import { hasWeapon } from '../src/sim/arms';
import { refuses } from '../src/sim/rough';
import { SCORES, answerCall, choices, crewsFor, knowsScore, payWatch, sendOn, takeScore, there, tip, scores } from '../src/sim/scores';
import { Sim, type State } from '../src/sim/sim';
import { seeCrew } from '../src/sim/unlocks';
import { scoreSpot } from '../src/game/scores';
import { CURB } from '../src/world/city';
import { put, street } from './street';

/** A game with a trusted friend who knows of something, and a crew the player knows. */
function setup(seed = 1) {
  const s = new Sim(seed); s.state.dirty = 2000; s.state.weapons = { bat: true, pistol: true, ammo: 30 };
  const c = s.state.x.rivals.crews.find(q => !q.hustle)!; seeCrew(s, c.corner);
  for (const p of s.state.people) if (p.job === 'owner' || p.job === 'street') { p.rel = 60; p.met = true; }
  const p = s.state.people.find(q => knowsScore(s, q))!; return { s, c, p };
}
const later = (s: Sim, hours: number) => { for (let t = 0; t < hours; t += 0.5) s.advance(0.5); };
const copy = (s: Sim) => JSON.parse(JSON.stringify(s.snapshot())) as State;
/** Sends a crew and waits for the phone. */
function out(seed = 1) { const g = setup(seed); tip(g.s, g.p); const q = g.s.state.x.scores.list[0]; expect(sendOn(g.s, g.c, q, ['gun']).ok).toBe(true); later(g.s, SCORES.travel + 0.5); return { ...g, q, r: g.s.state.x.scores.runs[0] }; }
/** Sets the dice for the end of a job. */
const dice = (s: Sim, good: boolean) => { s.rng.chance = () => good; };

describe('scores', () => {
  it('come from people who trust the player, about money that is really there', () => {
    for (const seed of [1, 23, 4]) {
      const { s, p } = setup(seed); p.rel = SCORES.trust - 1; expect(tip(s, p).ok).toBe(false); p.rel = 60; expect(tip(s, p).ok).toBe(true);
      const q = s.state.x.scores.list[0]; expect(there(s, q)).toBeGreaterThan(0); expect(there(s, q)).toBeLessThanOrEqual(q.said);
      expect(q.said).toBeLessThanOrEqual(SCORES.stash[1]); expect(tip(s, p).ok).toBe(false);
    }
  });
  it('can be watched for a fee, taken in person, and only once', () => {
    const { s, p } = setup(); tip(s, p); const q = s.state.x.scores.list[0];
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
    const { s, p } = setup(); tip(s, p); const back = new Sim(copy(s)); expect(back.state.x.scores.list).toHaveLength(1);
    const q = back.state.x.scores.list[0]; back.state.day += 4; scores.day!(back); expect(back.state.x.scores.list.find(o => o.id === q.id)).toBeUndefined();
    const old = copy(s); delete (old.x as unknown as Record<string, unknown>).scores; expect(new Sim(old).state.x.scores.list).toHaveLength(0);
  });
  it('leaves a crew list only of crews the player knows', () => { const { s } = setup(); expect(crewsFor(s)).toHaveLength(1); });
});

describe('taking it yourself', () => {
  it('is offered in the back room, and can be walked to', () => {
    for (const seed of [1, 23, 4]) {
      const { s, p } = setup(seed); tip(s, p); const q = s.state.x.scores.list[0], g = street(0, s), at = scoreSpot(g, q);
      put(g, at.x, CURB, at.z); g.update(1 / 30, { x: 0, z: 0, run: false, jump: false, brake: false, up: 0, crouch: false });
      expect(g.roomAt(g.player.x, g.player.z, g.player.y)?.building).toBe(q.lot);
      expect(Math.hypot(g.player.x - at.x, g.player.z - at.z)).toBeLessThan(2);
      expect(g.targets().map(t => t.label)).toContain('Take the money');
    }
  });
});
