import { clamp } from '../core/rng';
import { POLICING, policed } from '../world/precinct';
import { law } from './laws';
import { maskBonus } from './needs';
import { looksAway } from './precinct';
import type { Sim } from './sim';
import { skyName, weatherNow } from './weather';

export interface ResponseMod {
  label: string;
  /** true = slower police response (good for player), false = faster response (bad for player). */
  good: boolean;
}

export interface PoliceResponse {
  seconds: number;
  mult: number;
  mods: ResponseMod[];
}

/**
 * Unified police dispatch response timer calculation across street witness calls,
 * shop alarms, breaking/bust-ups, and heists.
 *
 * Debuffs (faster police):
 *  - Precinct district (-30%)
 *  - High district heat: 40+ (-12%), 70+ (-25%)
 *
 * Buffs (slower police / extra escape time):
 *  - Facemask worn (+20% to +40%)
 *  - Heavy weather: rain / storm / fog (+20%)
 *  - Bribed precinct sergeant (+40%)
 *  - Police Commission Seat law (+20%)
 *  - Police Radio / Scanner law (+15%)
 */
export function policeResponse(sim: Sim, district: number, baseSeconds: number): PoliceResponse {
  let mult = 1;
  const mods: ResponseMod[] = [];

  if (policed(sim.city, district)) {
    mult *= POLICING.response;
    mods.push({ label: 'Precinct district -30%', good: false });
  }

  const heat = sim.state.heat[district] ?? 0;
  if (heat >= 70) {
    mult *= 0.75;
    mods.push({ label: 'Lockdown heat -25%', good: false });
  } else if (heat >= 40) {
    mult *= 0.88;
    mods.push({ label: 'High heat -12%', good: false });
  }

  const mb = maskBonus(sim);
  if (mb.delay > 1.01) {
    mult *= mb.delay;
    mods.push({ label: `${mb.name || 'Mask'} +${Math.round((mb.delay - 1) * 100)}%`, good: true });
  }

  const w = weatherNow(sim);
  if (w.rain > 0.15 || w.fog > 0.25) {
    mult *= 1.2;
    mods.push({ label: `${skyName(w)} +20%`, good: true });
  }

  if (looksAway(sim, district) || (sim.state.bribedUntil[district] ?? 0) > sim.now()) {
    mult *= 1.4;
    mods.push({ label: 'Precinct paid off +40%', good: true });
  }

  const r = law(sim);
  if (r.commission) {
    mult *= 1.2;
    mods.push({ label: 'Police Commission +20%', good: true });
  }
  if (r.radio) {
    mult *= 1.15;
    mods.push({ label: 'Dispatch radio +15%', good: true });
  }

  const seconds = Math.round(clamp(baseSeconds * mult, 5, 90) * 10) / 10;
  return { seconds, mult, mods };
}
