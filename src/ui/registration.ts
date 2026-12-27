/** The rows for registering at City Hall, asking about new papers at a body or chop shop, and what is waiting at the pound. */
import { money } from '../core/money';
import { hasStolen, leaveForPapers, parkedFor, pickUp, station, stolenAt, offStreet } from '../game/registration';
import type { Game } from '../game/game';
import { carName } from '../sim/carstore';
import { me } from '../sim/needs';
import { cityHall } from '../sim/politics';
import { lotOf, lotPoint } from '../world/city';
import { REG, STOLEN, ask, contactAt, feeFor, jobAt, knows, noPapers, of, onHold, papersFee, register, releaseCost, unregistered } from '../sim/registration';
import type { Screen } from './features';
import type { Row } from './panel';

function mark(g: Game, lot: number | undefined, label: string) {
  if (lot === undefined) return { ok: false, text: 'There is no saying where that is.' };
  const q = lotPoint(g.city.lots[lotOf(lot)], 0); g.waypoint = { x: q.x, z: q.z, label }; return { ok: true, text: `${label} is marked on your map.` };
}
/** City Hall's counter. Nothing shows until the player has a car with no registration. */
export function regRows(g: Game): Row[] {
  const { sim } = g, cars = unregistered(sim); if (!cars.length) return [];
  return [{ h: 'Registration', tone: 'cash' },
    ...cars.map(c => ({ label: `Register the ${carName(c)} · ${money(feeFor(c.kind))}`, note: 'Cash', off: sim.state.dirty < feeFor(c.kind), run: () => register(sim, c.key) }) as Row),
    ...(hasStolen(g) ? [{ label: 'Register the stolen one', note: STOLEN, off: true, run: () => ({ ok: false, text: STOLEN }) } as Row] : [])];
}

export const registrationScreen: Screen = {
  shop(g, b) {
    const { sim } = g, rows: Row[] = [], p = contactAt(sim, b), j = jobAt(sim, b.lot);
    if (j) rows.push({ label: `Collect your ${carName(j.car)}`, note: j.ready > sim.now() ? `Ready in ${Math.ceil(j.ready - sim.now())} hours` : 'It is ready', off: j.ready > sim.now(), run: () => pickUp(g, b.lot) });
    if (p && hasStolen(g) && !j) {
      const car = stolenAt(g, b);
      if (knows(sim, p)) {
        const why = car ? noPapers(sim, b, car) : '';
        rows.push({ label: car ? `New papers for it · ${money(papersFee(car.kind, car.damage))}` : 'New papers for a stolen car', note: car ? why || `It stays here for a day` : 'Bring the car to the door', off: !car, run: () => leaveForPapers(g, b) });
      } else rows.push({ label: 'Ask about papers for a car', run: () => ask(sim, b) });
    }
    return rows.length ? [{ h: 'Papers', tone: 'bad' }, ...rows] : [];
  },
  page: {
    Empire(g) {
      const { sim } = g, x = of(sim), rows: Row[] = [], l = station(sim);
      for (const q of x.pound) rows.push({ label: `Your ${carName(q.car)} is in the police pound`, note: `${money(releaseCost(q))} at the station, ${onHold(sim) ? 'held for you while you have nowhere to keep your other car' : `within ${Math.ceil((q.until - sim.now()) / 24)} days`}. Press to mark it`, run: () => mark(g, l?.id, 'Police station') });
      for (const j of x.jobs) rows.push({ label: `Your ${carName(j.car)} is at ${sim.lotName(j.lot)}`, note: j.ready > sim.now() ? `New papers in ${Math.ceil(j.ready - sim.now())} hours` : 'The new papers are ready', run: () => mark(g, j.lot, 'Your car') });
      if (unregistered(sim).length) rows.push({ tip: `No registration: ${REG.safe} hours in the street, then the police may tow it. City Hall registers it${cityHall(sim) ? '' : ' at its desk'}.` });
      return rows.length ? [{ h: 'Registration', tone: 'cash' }, ...rows] : [];
    },
  },
  hud(g) {
    const ride = me(g.sim).ride, c = g.traffic.bought(); if (!ride?.reg?.none || !c || c === g.driving) return [];
    const age = parkedFor(g); if (age === null || offStreet(g, c)) return [];
    const left = Math.ceil(REG.safe - age);
    return [{ text: left > 0 ? `Unregistered ${carName(ride)}: ${left} h before it can be towed` : `Unregistered ${carName(ride)}: may be towed`, tone: age >= REG.warn ? 'bad' : 'goal' }];
  },
};
