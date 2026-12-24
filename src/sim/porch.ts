import { dist2 } from '../core/rng';
import { lotOf, lotPoint } from '../world/city';
import { FURN } from './data';
import type { Feature } from './features';
import type { Crate, Sim } from './sim';

/**
 * Orders dropped outside the player's places. One left at the door for more than half a day may be taken. Nobody takes it
 * while the player is close by or a guard is posted at the place.
 */
export const PORCH = { safe: 12, odds: 0.08, /** How far it can be shifted and still be at the door. */ reach: 2.5, /** How close the player has to be to put a thief off. */ watch: 25 };

/** An ordered box lands outside a place. */
export function leave(sim: Sim, c: Crate, lot: number) { c.drop = { x: c.x, z: c.z }; c.porch = { lot, since: sim.now() }; }
const nearby = (sim: Sim, c: Crate) => { const p = sim.state.at; return !!p && dist2(p.x, p.z, c.x, c.z) < PORCH.watch ** 2; };
const guarded = (sim: Sim, lot: number) => sim.state.people.some(p => p.crew === 'guard' && p.post === lot);

export const porch = {
  fresh: (): Record<string, never> => ({}),
  hour: sim => {
    const s = sim.state, taken = new Set<Crate>();
    for (const c of s.crates) {
      const w = c.porch; if (!w) continue;
      const door = lotPoint(sim.city.lots[lotOf(w.lot)], -1.6);
      // Moved away from the door, so it is the player's to look after again.
      if (dist2(c.x, c.z, door.x, door.z) > PORCH.reach ** 2) { delete c.porch; continue; }
      const age = sim.now() - w.since, name = c.furn ? FURN[c.furn].name.toLowerCase() : 'box';
      if (age < PORCH.safe || nearby(sim, c) || guarded(sim, w.lot)) continue;
      if (!w.warned) { w.warned = true; sim.say(`Your ${name} is still sitting outside ${sim.lotName(w.lot)}. Carry it in before somebody takes it`, 'bad'); }
      else if (sim.rng.chance(PORCH.odds)) { taken.add(c); sim.say(`Somebody stole your ${name} from outside ${sim.lotName(w.lot)}`, 'bad'); }
    }
    if (taken.size) s.crates = s.crates.filter(c => !taken.has(c));
  },
} satisfies Feature<Record<string, never>>;
