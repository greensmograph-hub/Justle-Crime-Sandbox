/** The computer every game starts with at home, which is where things are ordered from. */
import type { Sim } from './sim';

/** Puts one in for a game that has no computer at all: a new one, a save from before this, or one that lost its last. */
export function giveHomePc(sim: Sim) {
  const s = sim.state, home = sim.home().lot;
  if (s.furn.some(f => f.kind === 'computer') || [...s.crates, ...s.trunk, ...s.orders.map(o => ({ furn: o.furn })), ...(s.hand ? [s.hand] : [])].some(c => c.furn === 'computer')) return;
  const tier = s.x.scenario?.homeUnit !== undefined ? 1 as const : undefined;
  const add = (u: number, v: number) => { s.furn.push({ id: s.nextId++, kind: 'computer', lot: home, u, v, rot: 0, load: {}, left: 0, done: 0, ...(tier ? { tier } : {}) }); };
  // Against the back wall first, then anywhere it will stand.
  for (let v = 20; v > 0.4; v -= 0.25) for (let u = 0.6; u < 20; u += 0.25) if (sim.fits(home, 'computer', u, v, 0)) return add(u, v);
  // A home with no floor left still gets one, by the door.
  add(1, 1);
}
