import { describe, expect, it } from 'vitest';
import { pestWork, pests, pestsAt, pestsOf, sendPestControl, spray } from '../src/sim/pests';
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
  it('does not generate automatic daily calls and pays when clearing a pest ped job', () => {
    const s = new Sim(1);
    expect(pestsOf(s).calls.length).toBe(0);
    const b = s.state.biz.find(q => q.faction !== 0 && q.owner >= 0 && pestsAt(s, q.lot))!;
    s.state.jobs.push({ id: 99, giver: b.owner, kind: 'pest', target: b.lot, item: 'bugspray', n: 1, pay: 60, due: s.now() + 24, done: false });
    expect(spray(s, b.lot).ok).toBe(false);
    s.state.bag.bugspray = 1; const cash = s.state.dirty; expect(spray(s, b.lot).ok).toBe(true);
    expect([s.state.dirty - cash, s.state.bag.bugspray, pestsAt(s, b.lot)]).toEqual([60, 0, null]);
    expect(s.state.jobs.some(j => j.id === 99)).toBe(false);
    s.state.day += 30; expect(pestsAt(s, b.lot)).not.toBeNull();
  });
  it('can be left to the crew on accepted pest jobs, who buy their own cans', () => {
    const s = new Sim(1), p = crewed(s);
    const b = s.state.biz.find(q => q.faction !== 0 && q.owner >= 0 && pestsAt(s, q.lot))!;
    s.state.jobs.push({ id: 100, giver: b.owner, kind: 'pest', target: b.lot, item: 'bugspray', n: 1, pay: 65, due: s.now() + 24, done: false });
    s.state.dirty = 100;
    expect(pestWork(s)).toContain(b.lot);
    expect(sendPestControl(s, p, b.lot).ok).toBe(true); expect(s.state.dirty).toBe(82);
    expect(pests.shift(s, p)).toBe(true); expect(pests.shift(s, p)).toBe(true); expect(pests.shift(s, p)).toBe(false);
    expect(pestsAt(s, b.lot)).toBeNull(); expect(s.state.dirty).toBe(82 + 50);
  });
  it('survives a save, and old saves load', () => {
    const s = new Sim(1);
    const copy = () => JSON.parse(JSON.stringify(s.snapshot())) as State;
    expect(new Sim(copy()).state.x.pests).toEqual(s.state.x.pests);
    const old = copy(); delete (old.x as unknown as Record<string, unknown>).pests; delete (old.bag as unknown as Record<string, unknown>).bugspray;
    const back = new Sim(old); expect(back.state.bag.bugspray).toBe(0); expect(pestsOf(back).calls.length).toBe(0);
  });
  it('puts them on the floor in the tour check', () => {
    const go = CHECKS.find(c => c.id === 'pests')!.go!, g = street(0, tourSim(go)); setScene(g, go);
    for (let t = 0; t < 3; t += 1 / 30) g.update(1 / 30, { x: 0, z: 0, run: false, jump: false, brake: false, up: 0, crouch: false });
    expect(vermin(g).length).toBeGreaterThan(2);
  });
});
