import { money } from '../core/money';
import { bringOut, sendAway } from '../game/carstore';
import type { Game } from '../game/game';
import { paid } from '../game/juice';
import { carName, driveFee, driverNote, garages, sellStored, withRoom, type Room } from '../sim/carstore';
import { me } from '../sim/needs';
import { resale } from '../sim/racing';
import { lotOf, lotPoint } from '../world/city';
import type { Screen } from './features';
import type { Row } from './panel';

/** The player's cars that are put away, on the Empire page of the phone, and the rows for sending a car there. */
const cap = (s: string) => s[0].toUpperCase() + s.slice(1);
/** The places with floor to spare, nearest first. */
export const nearest = (g: Game): Room[] => {
  const far = (q: Room) => { const p = lotPoint(g.city.lots[lotOf(q.place)], 0); return Math.hypot(p.x - g.player.x, p.z - g.player.z); };
  return withRoom(g.sim).sort((a, b) => far(a) - far(b)).slice(0, 3);
};
export const placeNote = (g: Game, q: Room) => `${driverNote(g.sim)}. Room for ${q.free} there`;
/** The one the player has pressed Sell on once. */
const selling = new WeakMap<Game, number>();
function phone(g: Game): Row[] {
  const { sim } = g, cars = sim.state.x.carstore.cars, ride = me(sim).ride, places = garages(sim);
  if (!cars.length && !(ride && places.length)) return [];
  const rows: Row[] = [{ h: 'Your cars', tone: 'goal', n: cars.length ? `${cars.length} put away` : undefined }], short = sim.state.dirty < driveFee(sim), out = ride ? carName(ride) : '';
  for (const c of cars) {
    const name = carName(c), at = sim.lotName(c.place), price = money(resale(c)), sure = selling.get(g) === c.id;
    rows.push({ p: `${cap(name)} at ${at}${c.damage > 0.05 ? `, ${Math.round(c.damage * 100)}% damaged` : ''}.` },
      { label: `Bring the ${name} round`, off: short, note: `${driverNote(sim)}${out ? `, and takes your ${out} back` : ''}`, run: () => bringOut(g, c.id) },
      { label: sure ? `Yes, sell the ${name} for ${price}` : `Sell the ${name}`, tone: 'bad', note: sure ? 'It is gone for good' : price, run: () => { if (!sure) { selling.set(g, c.id); return; } selling.delete(g); const was = sim.state.dirty, r = sellStored(sim, c.id); if (r.ok) paid(g, sim.state.dirty - was); return r; } });
  }
  if (ride) {
    const to = nearest(g);
    for (const q of to) rows.push({ label: `Put your ${out} away at ${q.name}`, off: short, note: placeNote(g, q), run: () => sendAway(g, q.place) });
    if (!to.length && places.length) rows.push({ p: 'There is no floor left for another car in your places.' });
  }
  if (!cars.length) rows.push({ tip: 'Warehouses, garages and chop shops of your own hold cars. A car put away can be brought round from here.' });
  return rows;
}
export const carstoreScreen: Screen = { page: { Empire: phone } };
