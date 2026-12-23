import { atHand } from '../game/smuggling';
import type { Game } from '../game/game';
import { SMUGGLING, ITEMS, type Item } from '../sim/data';
import { HALL, ROOMS, barrel, bringIn, buyer, canVouch, hallPrice, hallShut, introducers, roomFor, sellBarrels } from '../sim/hall';
import { depots, have, workplace, type Source } from '../sim/smuggling';
import { money, type Person } from '../sim/sim';
import { lotOf } from '../world/city';
import type { Screen } from './features';
import type { Row } from './panel';

const lower = (k: Item) => ITEMS[k].name.toLowerCase(), barrels = (n: number) => `${n} ${n === 1 ? 'barrel' : 'barrels'}`;
const intro = (g: Game): Row => ({ p: `They deal with nobody they haven't been introduced to. ${introducers(g.sim).slice(0, 4).map(p => `${g.sim.name(p)} (${workplace(g.sim, p)})`).join(', ')} could do it for a favor.` });

/** The hall on the phone, under the station and the docks. */
export function hallRows(g: Game): Row[] {
  const { sim } = g, x = sim.state.x.hall, p = buyer(sim), mine = sim.control(sim.city.lots[lotOf(roomFor(sim, 'sea'))].corner) === 0;
  return [{ h: ROOMS.sea, tone: x.vouched ? 'cash' : 'plain', n: x.vouched ? `room for ${barrels(x.room)}` : 'closed to you' }, { chips: [{ text: `Hall steward: ${sim.name(p)}` }, ...(mine ? [{ text: 'Your turf', tone: 'cash' as const }] : [])] },
    ...(x.vouched ? [{ p: `${HALL.takes.map(k => `${ITEMS[k].name} ${money(hallPrice(sim, k))}`).join(' · ')}` }] : [intro(g), { p: 'Or get into business with the dockmaster, who will bring you in for nothing.' }]),
    { tip: `The dock union sells nothing and buys only the best, by the barrel, for ${Math.round((HALL.pays - 1) * 100)}% over street price. They finish a barrel a day.` }];
}
/** Selling to the steward, from hands, pockets and the car, or from a rack by driver. */
function sellRows(g: Game): Row[] {
  const { sim } = g, x = sim.state.x.hall, here = atHand(g), why = hallShut(sim), cash = (k: Item, n: number, src: Source) => () => { const r = sellBarrels(sim, k, n, src); if (r.ok) g.sfx('cash'); return r; };
  const full = (k: Item, src: Source) => Math.min(x.room, Math.floor(have(sim, k, src) / barrel(k)));
  return [{ h: ROOMS.sea, tone: 'cash', n: x.vouched ? `room for ${barrels(x.room)}` : undefined }, ...(!x.vouched ? [intro(g)] : why ? [{ p: why }] : [...HALL.takes.flatMap((k): Row[] => {
    const n = full(k, here), each = hallPrice(sim, k);
    return [{ icon: k, label: n ? `${barrels(n)} of ${lower(k)} · ${money(n * barrel(k) * each)}` : ITEMS[k].name, note: `${money(each)} each · a barrel is ${barrel(k)} · you have ${have(sim, k, here)}`, off: !n, run: cash(k, n, here) },
      ...depots(sim).flatMap(b => { const m = full(k, { from: b }); return m ? [{ icon: k, label: `Send ${barrels(m)} from ${sim.lotName(b.lot)} · ${money(m * barrel(k) * each - SMUGGLING.driver)}`, note: `After ${money(SMUGGLING.driver)} for the driver`, run: cash(k, m, { from: b }) }] : []; })];
  }), { p: 'What you carry counts, and so does your car if it is parked close by.' }])];
}
export const hallScreen: Screen = {
  talk(g, p: Person) {
    const { sim } = g; if (p === buyer(sim)) return sellRows(g);
    return canVouch(sim, p) ? [{ h: ROOMS.sea, tone: 'goal' }, { label: `Introduce me to ${sim.name(buyer(sim))}`, note: 'The steward buys the good stuff by the barrel', main: true, run: () => bringIn(sim, p) }] : [];
  },
};
