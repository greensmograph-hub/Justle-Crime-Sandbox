import { atHand } from '../game/smuggling';
import type { Game } from '../game/game';
import type { BizKind } from '../world/city';
import { BIZ, RARE, SMUGGLING, ITEMS, type Item } from '../sim/data';
import { HALL, ROOMS, barrel, bringIn, buyMarble, buyer, marblePrice, canVouch, hallPrice, hallShut, introducers, roomFor, sellBarrels } from '../sim/hall';
import { hallChat, hallGift, hallIntel, webOf } from '../sim/socialweb';
import { RARE_TRADE, buyRare, daysLeft, rareBuyers, rareCost, rareLeft, rareOn, rareRoom, rareShut, rareWanted, sellRare } from '../sim/rare';
import { depots, have, workplace, type Source } from '../sim/smuggling';
import { money, type Biz, type Person } from '../sim/sim';
import { lotOf, lotPoint } from '../world/city';
import type { Screen } from './features';
import type { Row } from './panel';

const lower = (k: Item) => ITEMS[k].name.toLowerCase(), barrels = (n: number) => `${n} ${n === 1 ? 'barrel' : 'barrels'}`;
const intro = (g: Game): Row => ({ p: `They deal with nobody they haven't been introduced to. ${introducers(g.sim).slice(0, 4).map(p => `${g.sim.name(p)} (${workplace(g.sim, p)})`).join(', ')} could do it for a favor.` });

/** The hall on the phone, under the station and the docks. */
export function hallRows(g: Game): Row[] {
  const { sim } = g, x = sim.state.x.hall, p = buyer(sim), mine = sim.control(sim.city.lots[lotOf(roomFor(sim, 'sea'))].corner) === 0;
  return [{ h: ROOMS.sea, tone: x.vouched ? 'cash' : 'plain', n: x.vouched ? `room for ${barrels(x.room)}` : 'closed to you' }, { chips: [{ text: `Hall steward: ${sim.name(p)}` }, ...(mine ? [{ text: 'Your turf', tone: 'cash' as const }] : [])] },
    ...(x.vouched ? [{ p: `${HALL.takes.map(k => `${ITEMS[k].name} ${money(hallPrice(sim, k))}`).join(' · ')}` }] : [intro(g), { p: 'Or get into business with the dockmaster, who will bring you in for nothing.' }]),
    { tip: `The dock union buys only the best, by the barrel, for ${Math.round((HALL.pays - 1) * 100)}% over street price. They finish a barrel a day. The one thing they sell is what comes off a rare ship.` },
    ...(x.vouched ? offPhone(g) : [])];
}
/** What the ship brought, and where it can be sold. */
function offPhone(g: Game): Row[] {
  const { sim } = g, day = sim.state.day, left = rareShut(sim) ? [] : rareLeft(sim), want = RARE.filter(q => left.includes(q) || sim.carrying(q));
  return [{ h: 'Rare imports', tone: 'goal', n: `next ship in ${daysLeft(day)} ${daysLeft(day) === 1 ? 'day' : 'days'}` },
    { p: left.length ? `The steward has a crate each of ${left.map(k => `${lower(k)} (${ITEMS[k].crate} for ${money(rareCost(sim, k))})`).join(', ')}.` : `There is nothing for you left off this ship. It brought ${rareOn(day).map(lower).join(', ')}.` },
    ...want.flatMap(q => rareBuyers(sim, q, g.player).map((b): Row => ({ icon: q, label: `Mark ${sim.lotName(b.lot)}`, note: `${ITEMS[q].name} · ${money(sim.price(b, q))} each · takes ${rareRoom(sim, b, q)}${sim.canDeal(b) ? '' : ' · does not trust you yet'}`, run: () => { g.waypoint = { ...lotPoint(g.city.lots[lotOf(b.lot)], 0), label: sim.directions(b.lot) }; return 'Marked on your map.'; } }))),
    { tip: `Nobody in the city can make these, and ${RARE_TRADE.kinds} kinds come in on each ship. ${want.map(q => `${ITEMS[q].name}: ${RARE_TRADE.buyers[q]!.map(s => BIZ[s as BizKind].label.toLowerCase()).join(' or ')}`).join('. ')}${want.length ? '.' : ''}` }];
}
/** A crate of each kind the steward still has. */
function buyRows(g: Game): Row[] {
  const { sim } = g, why = rareShut(sim);
  if (!sim.state.x.hall.vouched) return [];
  const stone: Row = { icon: 'marble', label: `Crate of ${ITEMS.marble.crate} marble slabs · ${money(marblePrice(sim))}`, note: 'For doing a place up', off: sim.state.dirty < marblePrice(sim), run: () => { const at = g.ahead(0.7), r = buyMarble(sim, at); if (r.ok) { g.settle(at.x, at.z); g.sfx('cash'); } return r; } };
  return [{ h: 'Stone', tone: 'plain' }, stone, { h: 'Off the ship', tone: 'goal' }, ...(why ? [{ p: why }] : rareLeft(sim).map((k): Row => { const cost = rareCost(sim, k); return { icon: k, label: `Crate of ${ITEMS[k].crate} ${lower(k)} · ${money(cost)}`, note: `Usually ${money(ITEMS[k].price)} each, and only from here`, off: sim.state.dirty < cost, run: () => { const at = g.ahead(0.7), r = buyRare(sim, k, at); if (r.ok) { g.settle(at.x, at.z); g.sfx('cash'); } return r; } }; }))];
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
  shop(g, b: Biz) {
    const { sim } = g, list = rareWanted(sim, b).filter(k => sim.carrying(k)); if (!list.length) return [];
    return [{ h: 'Rare imports', tone: 'cash' }, ...list.map((k): Row => { const n = Math.min(sim.carrying(k), rareRoom(sim, b, k)); return { icon: k, label: n ? `Sell ${n} ${lower(k)} · ${money(n * sim.price(b, k))}` : ITEMS[k].name, note: sim.canDeal(b) ? n ? `${money(sim.price(b, k))} each` : 'They have all they can use until the next ship' : 'They will not touch it until they trust you', off: !n || !sim.canDeal(b), run: () => { const r = sellRare(sim, b, k); if (r.ok) g.sfx('cash'); return r; } }; })];
  },
  talk(g, p: Person) {
    const { sim } = g;
    if (p === buyer(sim)) {
      const W = webOf(sim);
      const social: Row[] = sim.state.x.hall.vouched ? [
        { h: 'Union standing', tone: 'you' },
        { label: 'Catch up', note: `Trust +2 (16+ grants +6% barrel pay & -10% rare crates · currently ${p.rel})`, off: W.chatDay.hall === sim.state.day, run: () => hallChat(sim) },
        { label: 'Buy a round for the hall · $120', note: 'Trust +6', off: W.giftDay.hall === sim.state.day || sim.state.dirty < 120, run: () => { const r = hallGift(sim); if (r.ok) g.sfx('cash'); return r; } },
        ...(p.rel >= 10 ? [{ label: 'Ask about the next rare ship', note: W.intelDay.hall === sim.state.day ? 'Asked today' : 'Previews next 3 rare imports & dock patrol risk', off: W.intelDay.hall === sim.state.day, run: () => hallIntel(sim) }] : []),
      ] : [];
      return [...sellRows(g), ...buyRows(g), ...social];
    }
    return canVouch(sim, p) ? [{ h: ROOMS.sea, tone: 'goal' }, { label: `Introduce me to ${sim.name(buyer(sim))}`, note: 'The steward buys the good stuff by the barrel', main: true, run: () => bringIn(sim, p) }] : [];
  },
};
