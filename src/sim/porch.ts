import { dist2 } from '../core/rng';
import { lotOf, lotPoint } from '../world/city';
import { FURN, ITEMS } from './data';
import type { Feature } from './features';
import type { Crate, Sim } from './sim';

/**
 * Orders dropped outside the player's places, and loose crates left unattended in the street.
 * Orders left at a door for more than half a day may be taken; loose street crates tempt passers-by
 * within a couple of hours and are cleared overnight at dawn.
 */
export const PORCH = { safe: 12, odds: 0.08, /** How far it can be shifted and still be at the door. */ reach: 2.5, /** How close the player has to be to put a thief off. */ watch: 25 };
export const STREET_CRATE = { safe: 2, odds: 0.22, sweepHour: 6, sweepAge: 4 };

/** An ordered box lands outside a place. */
export function leave(sim: Sim, c: Crate, lot: number) { c.drop = { x: c.x, z: c.z }; c.porch = { lot, since: sim.now() }; }
const nearby = (sim: Sim, c: { x: number; z: number }) => { const p = sim.state.at; return !!p && dist2(p.x, p.z, c.x, c.z) < PORCH.watch ** 2; };
const guarded = (sim: Sim, lot: number) => sim.state.people.some(p => p.crew === 'guard' && p.post === lot);
const indoors = (sim: Sim, c: Crate) => c.y > 2 || sim.city.lots.some(l => c.x >= l.x0 && c.x <= l.x1 && c.z >= l.z0 && c.z <= l.z1);

/**
 * Whether goods left outside at a place tempt anybody this hour: a warning first, once they have stood there long enough,
 * and then a chance each hour that they are taken.
 */
export function tempt(sim: Sim, w: { since: number; warned?: boolean }, at: { x: number; z: number }, lot: number): 'warn' | 'take' | null {
  if (sim.now() - w.since < PORCH.safe || nearby(sim, at) || guarded(sim, lot)) return null;
  if (!w.warned) { w.warned = true; return 'warn'; }
  return sim.rng.chance(PORCH.odds) ? 'take' : null;
}

export const porch = {
  fresh: (): Record<string, never> => ({}),
  hour: sim => {
    const s = sim.state, now = sim.now(), taken = new Set<Crate>();
    for (const c of s.crates) {
      const w = c.porch;
      if (w) {
        const door = lotPoint(sim.city.lots[lotOf(w.lot)], -1.6);
        // Moved away from the door, so it is the player's to look after again.
        if (dist2(c.x, c.z, door.x, door.z) > PORCH.reach ** 2) { delete c.porch; continue; }
        const name = c.furn ? FURN[c.furn].name.toLowerCase() : 'box';
        const what = tempt(sim, w, c, w.lot);
        if (what === 'warn') sim.say(`Your ${name} is still sitting outside ${sim.lotName(w.lot)}. Carry it in before somebody takes it`, 'bad');
        else if (what === 'take') { taken.add(c); sim.say(`Somebody stole your ${name} from outside ${sim.lotName(w.lot)}`, 'bad'); }
        continue;
      }
      // Loose crates left outdoors on public pavement (not on a hand truck, not cash).
      if (c.on !== undefined || c.item === 'cash') continue;
      if (indoors(sim, c)) { delete c.outSince; continue; }
      c.outSince ??= now;
      const age = now - c.outSince;
      if (nearby(sim, c)) continue;
      const label = c.furn ? FURN[c.furn].name.toLowerCase() : c.item ? ITEMS[c.item].name.toLowerCase() : 'box';
      if (s.hour === STREET_CRATE.sweepHour && age >= STREET_CRATE.sweepAge) {
        taken.add(c);
        sim.say(`An unattended ${label} crate left in the street was cleared overnight`, 'bad');
      } else if (age >= STREET_CRATE.safe && sim.rng.chance(STREET_CRATE.odds)) {
        taken.add(c);
        sim.say(`Somebody walked off with your unattended ${label} crate in the street`, 'bad');
      }
    }
    if (taken.size) s.crates = s.crates.filter(c => !taken.has(c));
  },
} satisfies Feature<Record<string, never>>;
