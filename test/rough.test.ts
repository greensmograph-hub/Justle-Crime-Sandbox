import { describe, expect, it } from 'vitest';
import { hasWeapon } from '../src/sim/arms';
import { outfitOf, type CornerCrew } from '../src/sim/rivals';
import { haul } from '../src/sim/routes';
import { ROUGH, WORK, askCrew, corners, jobOf, knowsOf, laidUp, odds, refuses, rough, send, skill, type Gear, type Work } from '../src/sim/rough';
import { Sim, type State } from '../src/sim/sim';
import { knownCrew, seeGang } from '../src/sim/unlocks';

const WORKS = Object.keys(WORK) as Work[];
function hire(taste: 'fists' | 'money' = 'fists', seed = 1) { const s = new Sim(seed), c = s.state.x.rivals.crews.find(q => q.taste === taste)!; s.state.dirty = 9000; s.state.weapons = { bat: true, pistol: true, ammo: 30 }; s.state.bag.burners = 6; seeGang(s, 1, false); return { s, c }; }
/** Runs one morning's jobs, with the dice set. */
const morning = (s: Sim, roll: number, next = roll) => { const { rng } = s, chance = rng.chance.bind(rng), was = rng.next.bind(rng); let n = 0; rng.chance = p => (n++ ? false : roll < p); rng.next = () => next; const range = rng.range.bind(rng); rng.range = (a, b) => (a + b) / 2; rough.day(s); rng.chance = chance; rng.next = was; rng.range = range; };
const copy = (s: Sim) => JSON.parse(JSON.stringify(s.snapshot())) as State;

describe('jobs for corner crews', () => {
  it('are a gamble to start with, differ between crews, and get better with gear, practice and trust', () => {
    const bare: number[] = [];
    for (const seed of [1, 23, 7920, 4]) { const s = new Sim(seed); for (const c of s.state.x.rivals.crews) for (const w of WORKS) {
      const n = odds(s, c, w), all = odds(s, c, w, Object.keys(WORK[w].gear) as Gear[]); bare.push(n); expect(n).toBeGreaterThan(0.1); expect(n).toBeLessThan(0.68); expect(all).toBeGreaterThan(n + 0.2); expect(all).toBeLessThanOrEqual(ROUGH.most);
      const was = skill(s, c, w); s.state.x.rough.done[c.corner] = 3; s.state.people[c.boss].rel += 40; expect(skill(s, c, w)).toBeGreaterThan(was); s.state.x.rough.done = {}; s.state.people[c.boss].rel -= 40;
    } }
    expect(bare.reduce((a, b) => a + b) / bare.length).toBeLessThan(0.45); expect(new Set(bare.map(n => n.toFixed(2))).size).toBeGreaterThan(8);
  });
  it('give back what was lent when they work, and lose it when they do not', () => {
    for (const good of [true, false]) {
      const { s, c } = hire(); haul(s).vans.push({ id: 900, kind: 'hatch', color: 1, wear: 0, driver: -1, x: 0, z: 0, yaw: 0, stolen: false, hot: false, cargo: {}, cash: 0, run: null });
      expect(send(s, c, 'hit', 1, ['gun', 'car', 'phones']).ok).toBe(true); expect(hasWeapon(s, 'pistol')).toBe(false); expect(haul(s).vans).toHaveLength(0); expect(s.carrying('burners')).toBe(4); expect(s.state.dirty).toBe(9000 - WORK.hit.cost); expect(send(s, c, 'find', 0).ok).toBe(false);
      const n = outfitOf(s, 1).members.length; morning(s, good ? 0 : 0.999, 0.1); expect(jobOf(s, c)).toBeUndefined(); expect(hasWeapon(s, 'pistol')).toBe(good); expect(haul(s).vans).toHaveLength(good ? 1 : 0); expect(outfitOf(s, 1).members.length).toBe(good ? n - 1 : n); expect(laidUp(s, c)).toBe(!good);
    }
  });
  it('pay out: a robbery, a crate and a corner', () => {
    const { s, c } = hire('money'); s.state.gangCash[1] = 3000; expect(send(s, c, 'hit', 1).ok).toBe(false); send(s, c, 'rob', 1); const cash = s.state.dirty; morning(s, 0); expect(s.state.dirty).toBeGreaterThan(cash); expect(s.state.gangCash[1]).toBeLessThan(3000);
    send(s, c, 'find', 0); morning(s, 0); expect(s.state.x.rivals.drops).toHaveLength(1); expect(refuses(s, c, 'find')).toBeTruthy();
    const q = corners(s, c)[0], had = s.corners(0); expect(send(s, c, 'hold', 0, [], q).ok).toBe(true); morning(s, 0); expect(s.control(q)).toBe(0); expect(s.corners(0)).toBe(had + 1); s.advance(24 * 3); expect(s.control(q)).toBe(0); s.advance(24 * 9); expect(s.control(q)).not.toBe(0); expect(s.state.x.rough.holds).toHaveLength(0);
  });
  it('only lend what the player has', () => { const { s, c } = hire(); s.state.weapons = { bat: false, pistol: true, ammo: 2 }; s.state.bag.burners = 0; const cash = s.state.dirty; for (const k of ['gun', 'swing', 'car', 'phones'] as Gear[]) expect(send(s, c, 'hit', 1, [k]).ok).toBe(false); expect(s.state.dirty).toBe(cash); });
  it('hands things back if the crew is gone, and takes over a hit from an old save', () => {
    const { s, c } = hire(); send(s, c, 'hold', 0, ['swing']); c.state = 'gone'; morning(s, 0.999); expect(hasWeapon(s, 'bat')).toBe(true);
    const old = copy(hire().s); (old.x.rivals.crews as CornerCrew[])[0].hit = 1; delete (old.x as unknown as Record<string, unknown>).rough; const back = new Sim(old); expect(back.state.x.rough.jobs).toHaveLength(1); expect(new Sim(copy(back)).state.x.rough.jobs).toHaveLength(1);
  });
});
describe('finding a crew', () => {
  it('takes somebody who trusts the player and lives near one', () => {
    const s = new Sim(1), p = s.state.people.find(q => q.job === 'owner' && knowsOf(s, q))!, c = knowsOf(s, p)!; expect(askCrew(s, p).ok).toBe(false); expect(knownCrew(s, c.corner)).toBe(false); p.rel = ROUGH.talk; const r = askCrew(s, p); expect(r.ok).toBe(true); expect(r.text).toContain(s.name(s.state.people[c.boss])); expect(knownCrew(s, c.corner)).toBe(true);
  });
  it('happens by itself among friends, but not all at once', () => {
    const s = new Sim(1); const near = s.state.people.filter(q => q.job === 'owner' && knowsOf(s, q)); for (const p of near) { p.met = true; p.rel = 60; } for (let d = 0; d < 30; d++) { s.state.day++; rough.day(s); } const n = s.state.x.unlocks.crews.length; expect(n).toBeGreaterThan(0);
  });
});
