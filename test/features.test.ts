import { expect, it } from 'vitest';
import { ITEM_KEYS, PRODUCTS } from '../src/sim/data';
import { FEATURES } from '../src/sim/features';
import { Sim, type State } from '../src/sim/sim';

it('loads a save from before any of the features and goods that came later', () => {
  const old = JSON.parse(JSON.stringify(new Sim(77).snapshot())) as Omit<State, 'x'> & { x?: unknown };
  delete old.x; for (const bag of [old.bag, ...old.biz.map(b => b.store)]) delete (bag as Partial<typeof bag>).chains; for (const m of old.market) delete m.chains;
  const sim = new Sim(old as State); expect(Object.keys(sim.state.x).sort()).toEqual(Object.keys(FEATURES).sort());
  for (const bag of [sim.state.bag, ...sim.state.biz.map(b => b.store)]) for (const k of ITEM_KEYS) expect(bag[k]).toBeGreaterThanOrEqual(0);
  for (const m of sim.state.market) for (const k of PRODUCTS) expect(m[k]).toBeGreaterThan(0);
  sim.advance(50); expect(Number.isFinite(sim.state.dirty + sim.state.bank)).toBe(true); sim.busted(); sim.downed();
  const again = new Sim(JSON.parse(JSON.stringify(sim.snapshot()))); expect(JSON.stringify(again.snapshot())).toBe(JSON.stringify(sim.snapshot()));
});
