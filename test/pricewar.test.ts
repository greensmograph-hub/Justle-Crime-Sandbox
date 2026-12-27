import { describe, expect, it } from 'vitest';
import { openCorner, pitchAt, setAsk } from '../src/sim/corners';
import { GANGS } from '../src/sim/data';
import { opinion } from '../src/sim/bosses';
import { neighbors, priceMood, pricewar, rivalCrowd, soreOf } from '../src/sim/pricewar';
import { gangOn, theirCorners, wareOf } from '../src/sim/pressure';
import { Sim, type State } from '../src/sim/sim';
import { furnish, own, shop } from '../src/tour/stage';

/** A seller of the player's next to a gang that sells the same thing. */
function set() {
  const s = new Sim(4), gang = GANGS.find(g => theirCorners(s, g).length)!, good = wareOf(s, gang), theirs = theirCorners(s, gang)[0];
  const c = s.city.corners[theirs].adj.find(q => !gangOn(s, q))!, b = own(s, shop(s, 'corner', 'laundry', 'diner', 'video')), p = s.state.people.filter(q => q.job === 'street').slice(-1)[0];
  furnish(s, b.lot, 'shelf'); b.store[good] = 400; s.assign(p, 'runner', b.lot); s.state.influence[c] = s.state.influence[c].map((_, f) => (f === 0 ? 80 : 0)); s.state.day = 10;
  expect(openCorner(s, c, p, good).ok).toBe(true); pitchAt(s, c)!.last.n = 5; s.state.hostility[gang] = 20;
  return { s, c, gang };
}

describe('rivals and the price on a corner', () => {
  it('finds whoever sells the same thing close by', () => {
    const { s, c, gang } = set();
    expect(neighbors(s, c, wareOf(s, gang)).some(n => n.rival.gang === gang)).toBe(true);
  });
  it('leaves them be at the going rate', () => {
    const { s, gang } = set(); pricewar.day(s);
    expect(soreOf(s, { gang }).n).toBe(0); expect(s.state.hostility[gang]).toBe(20); expect(rivalCrowd(s, { gang })).toBe(1); expect(priceMood(s, gang)).toBe(1);
  });
  it('angers them a step at a time when undercut, and says why', () => {
    const { s, c, gang } = set(); setAsk(s, c, 'discount'); expect(rivalCrowd(s, { gang })).toBeLessThan(1);
    pricewar.day(s); expect(soreOf(s, { gang }).step).toBe(1); expect(s.state.hostility[gang]).toBeGreaterThan(20); expect(opinion(s, gang).reasons.some(r => /low price/.test(r.why))).toBe(true); expect(priceMood(s, gang)).toBeGreaterThan(1);
    for (let i = 0; i < 12; i++) pricewar.day(s);
    expect(soreOf(s, { gang }).step).toBe(3); expect(s.state.hostility[gang]).toBeGreaterThanOrEqual(70);
  });
  it('calms them with a high price, and forgets', () => {
    const { s, c, gang } = set(); setAsk(s, c, 'discount'); pricewar.day(s); const was = s.state.hostility[gang];
    setAsk(s, c, 'high'); pricewar.day(s); expect(s.state.hostility[gang]).toBeLessThan(was); expect(priceMood(s, gang)).toBeLessThan(1); expect(rivalCrowd(s, { gang })).toBeGreaterThan(1);
    for (let i = 0; i < 6; i++) pricewar.day(s); expect(soreOf(s, { gang }).n).toBe(0); expect(soreOf(s, { gang }).step).toBe(0);
  });
  it('is kept in a save', () => {
    const { s, c, gang } = set(); setAsk(s, c, 'discount'); pricewar.day(s);
    const back = new Sim(JSON.parse(JSON.stringify(s.snapshot())) as State);
    expect(soreOf(back, { gang })).toEqual(soreOf(s, { gang }));
  });
});
