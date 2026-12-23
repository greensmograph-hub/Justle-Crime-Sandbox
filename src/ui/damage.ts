import { money } from '../core/money';
import { CAR_DAMAGE_CUT, SEEN_CUT, type CarSale } from '../sim/data';
import { faults, type Harm } from '../sim/damage';
import type { Row } from './panel';

/** What can be seen to be wrong with a car, each fault with its share of the damage. */
export const harmRows = (damage: number, h?: Harm): Row[] => (damage > 0.05 ? faults(damage, h).map(f => ({ mem: [`-${Math.max(1, Math.round(f.share * 100))}%`, f.what] })) : []);
/** A garage looks over a car it might buy: its condition, and what each fault takes off. `worth` is the usual price for a sound one. */
export function checkOver(car: CarSale, worth: number): Row[] {
  const damage = car.damage ?? 0, rows: Row[] = [{ h: 'The car outside', tone: damage > 0.5 ? 'bad' : 'goal', n: `${Math.round((1 - damage) * 100)}% condition` }, { p: damage > 0.05 || car.seen ? `About ${money(Math.round(worth))} if it were clean. They take off:` : `Nothing wrong with it. About ${money(Math.round(worth))}.` }];
  if (damage > 0.05) for (const f of faults(damage, car.harm)) rows.push({ mem: [`-${money(Math.round(f.share * CAR_DAMAGE_CUT * worth))}`, f.what] });
  if (car.seen) rows.push({ mem: [`-${money(Math.round((1 - CAR_DAMAGE_CUT * Math.min(1, damage)) * (1 - SEEN_CUT) * worth))}`, 'People saw it being taken'] });
  return rows;
}
