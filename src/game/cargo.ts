/** What happens to the load in the trunk when the car takes a beating. */
import type { Game } from './game';
import type { Car } from './traffic';
import { SPECS } from './carPhysics';

/** Above this much damage a hard knock can throw a crate out. At 1 the car is done for, and so is what it carried. */
export const SPILL_AT = 0.55, SPILL_HIT = 5;
/** The whole load is gone, with the car. */
export function loseCargo(g: Game, c: Car, why: string) {
  const s = g.sim.state, n = s.trunk.length; if (c !== g.lastCar || !n) return; s.trunk = [];
  g.hooks.toast(`${why}. ${n === 1 ? 'The crate' : `All ${n} crates`} in the trunk ${n === 1 ? 'is' : 'are'} destroyed`, 'bad');
}
export function joltCargo(g: Game, c: Car, hit: number) {
  const s = g.sim.state; if (c !== g.lastCar || !s.trunk.length) return;
  if (c.damage >= 1) { loseCargo(g, c, 'The car is wrecked'); return; }
  if (c.damage < SPILL_AT || hit < SPILL_HIT) return;
  const held = s.trunk.pop()!, back = SPECS[c.kind].len / 2 + 0.9, x = c.x + Math.sin(c.yaw) * back, z = c.z + Math.cos(c.yaw) * back;
  s.crates.push({ id: s.nextId++, ...held, x, y: c.y + 1.1, z }); g.settle(x, z);
  g.hooks.toast(`A crate fell out of the trunk: ${g.sim.heldName(held).toLowerCase()}`, 'bad');
}
