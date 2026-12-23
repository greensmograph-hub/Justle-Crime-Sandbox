import { describe, expect, it } from 'vitest';
import { PESTS, callAt, pestWork, pests, pestsAt, pestsOf, sendPestControl, setPestDuty, spray, takeCall } from '../src/sim/pests';
import { Sim, type State } from '../src/sim/sim';
import { CHECKS } from '../src/tour/checks';
import { setScene, tourSim } from '../src/tour/run';
import { vermin } from '../src/game/pests';
import { street } from './street';

const dirty = (s: Sim) => s.city.lots.map(l => l.id).filter(id => pestsAt(s, id));
function crewed(s: Sim) { const p = s.state.people.find(q => q.job === 'street' && !q.crew)!; p.crew = 'guard'; p.post = s.city.home; return p; }

describe('indoor pests', () => {
  it('turns up far more in poor districts than in rich ones', () => {
    const s = new Sim(1), share = (w: number) => { s.state.wealth = s.state.wealth.map(() => w); return dirty(s).length / s.city.lots.length; };
    expect(share(0.8)).toBeGreaterThan(share(1.25) * 4);
  });
  it('is cleared by a can, for a while, and pays for a call', () => {
    const s = new Sim(1), c = pestsOf(s).calls[0];
    expect(pestsOf(s).calls.length).toBe(PESTS.calls); expect(spray(s, c.place).ok).toBe(false);
    s.state.bag.bugspray = 1; const cash = s.state.dirty; expect(spray(s, c.place).ok).toBe(true);
    expect([s.state.dirty - cash, s.state.bag.bugspray, pestsAt(s, c.place), callAt(s, c.place)]).toEqual([c.pay, 0, null, undefined]);
    s.state.day += 30; expect(pestsAt(s, c.place)).not.toBeNull();
  });
  it('can be left to the crew, who buy their own cans', () => {
    const s = new Sim(1), p = crewed(s), c = pestsOf(s).calls[0]; s.state.dirty = 100; expect(takeCall(s, c.place).ok).toBe(true);
    expect(sendPestControl(s, p, c.place).ok).toBe(true); expect(s.state.dirty).toBe(82);
    expect(pests.shift(s, p)).toBe(true); expect(pests.shift(s, p)).toBe(true); expect(pests.shift(s, p)).toBe(false);
    expect(pestsAt(s, c.place)).toBeNull(); expect(s.state.dirty).toBe(82 + c.pay);
    s.state.hour = 12; setPestDuty(s, p, true); const next = pestWork(s)[0]; pests.hour(s); expect(pestsOf(s).errands[p.id]?.place).toBe(next);
  });
  it('survives a save, and old saves load', () => {
    const s = new Sim(1); takeCall(s, pestsOf(s).calls[0].place);
    const copy = () => JSON.parse(JSON.stringify(s.snapshot())) as State;
    expect(new Sim(copy()).state.x.pests).toEqual(s.state.x.pests);
    const old = copy(); delete (old.x as unknown as Record<string, unknown>).pests; delete (old.bag as unknown as Record<string, unknown>).bugspray;
    const back = new Sim(old); expect(back.state.bag.bugspray).toBe(0); expect(pestsOf(back).calls.length).toBe(PESTS.calls);
  });
  it('puts them on the floor in the tour check', () => {
    const go = CHECKS.find(c => c.id === 'pests')!.go!, g = street(0, tourSim(go)); setScene(g, go);
    for (let t = 0; t < 3; t += 1 / 30) g.update(1 / 30, { x: 0, z: 0, run: false, jump: false, brake: false, up: 0, crouch: false });
    expect(vermin(g).length).toBeGreaterThan(2);
  });
});
