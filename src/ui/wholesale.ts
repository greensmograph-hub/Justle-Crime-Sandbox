import type { Side } from './features';
import type { Game } from '../game/game';
import { money } from '../core/money';
import { BIZ, ITEMS } from '../sim/data';
import { HINTS, HOUSES, WHOLESALE, armed, askWord, buyCrate, canAsk, comeClean, cratesLeft, holdUp, keeperOf, shutTo, stanceOf, supplierOut, voucherOf, wholesalePrice } from '../sim/wholesale';
import { webOf, wholesaleChat, wholesaleGift, wholesaleIntel } from '../sim/socialweb';
import { lotOf, lotPoint } from '../world/city';
import type { Screen } from './features';
import { bulkReferralRows } from './bulkbuyers';
import type { Row } from './panel';

export const wholesaleScreen: Screen = {
  meet(g, a) {
    const { sim } = g, i = a.person ? sim.state.x.wholesale.who.indexOf(a.person.id) : -1; if (i < 0 || a.place !== sim.state.x.wholesale.rooms[i]) return null;
    const p = keeperOf(sim, i), why = shutTo(sim);
    const take = (run: (at: { x: number; y: number; z: number }) => { ok: boolean; text: string }) => () => { const at = g.ahead(0.7), r = run(at); if (r.ok) { g.settle(at.x, at.z); g.sfx('cash'); } return r; };
    const rows: Row[] = why ? [{ p: why }] : [{ h: 'Crates', tone: 'goal' }, ...HOUSES[i].goods.map((k): Row => {
      const n = ITEMS[k].crate, cost = n * wholesalePrice(sim, i, k), out = supplierOut(sim, k), left = cratesLeft(sim, k);
      return { icon: k, label: `Crate of ${n} ${ITEMS[k].name.toLowerCase()} · ${money(cost)}`, note: out ? 'Cleaned out until the next lorry' : left < 1 ? 'That is your lot for today' : `${money(wholesalePrice(sim, i, k))} each · ${left} more today`, off: out || left < 1 || sim.state.dirty < cost, run: take(at => buyCrate(sim, i, k, at)) };
    })];
    if (!why) {
      const W = webOf(sim), key = `wholesale:${i}`;
      rows.push(
        { h: 'Talk & trust', tone: 'you' },
        { label: 'Catch up', note: `Trust +2 (14+ grants -8% crate discount · currently ${p.rel})`, off: W.chatDay[key] === sim.state.day, run: () => wholesaleChat(sim, i) },
        { label: 'Tip the loading dock · $100', note: 'Trust +6', off: W.giftDay[key] === sim.state.day || sim.state.dirty < 100, run: () => { const r = wholesaleGift(sim, i); if (r.ok) g.sfx('cash'); return r; } },
        ...(p.rel >= 8 ? [{ label: 'Ask who’s short on stock', note: W.intelDay[key] === sim.state.day ? 'Asked today' : 'Marks a shop burning through supplies', off: W.intelDay[key] === sim.state.day, run: () => { const r = wholesaleIntel(sim, i); if (r.ok && r.markLot !== undefined) g.waypoint = { ...lotPoint(g.city.lots[lotOf(r.markLot)], 0), label: r.markLabel ?? sim.lotName(r.markLot) }; return r; } }] : []),
        ...bulkReferralRows(g, i === 0 ? ['rag'] : ['wire'], { needTrust: 12, trust: p.rel, source: `${sim.name(p)} (${HOUSES[i].name})`, heading: 'Bulk buyer contacts' }),
      );
    }
    if (armed(sim) && sim.state.day >= sim.state.x.wholesale.out[i]) rows.push({ h: 'Or', tone: 'bad' }, { label: 'Hold them up', note: `Three crates, free. Their shops run short for ${WHOLESALE.out} days, and they won't serve you for ${WHOLESALE.barred}`, tone: 'bad', run: take(at => holdUp(sim, i, at)) });
    return { title: sim.name(p), sub: HOUSES[i].name, tone: 'cash', rows };
  },
  shop(g, b, p) {
    const { sim } = g;
    if (canAsk(sim, p, b)) return [{ h: 'Their supplier', tone: 'goal' }, { label: 'Ask for a word with the wholesalers', note: `${HINTS[stanceOf(p)]} They would expect you not to cut them out`, run: () => askWord(sim, p, b) }];
    if (voucherOf(sim) !== p || sim.state.x.wholesale.deal !== 'none') return [];
    return [{ h: 'Their supplier', tone: 'goal' }, { label: 'Say you might sell supplies round their wholesaler', note: HINTS[stanceOf(p)], run: () => comeClean(sim) }];
  },
};

/** Where the wholesalers are, for the map's side column. Nothing until there is a way in, or a shopkeeper who might give one. */
export function wholesaleSide(g: Game): Side | null {
  const { sim } = g, x = sim.state.x.wholesale, why = shutTo(sim), v = voucherOf(sim);
  if (why && !sim.state.biz.some(b => canAsk(sim, sim.state.people[b.owner], b))) return null;
  return { head: 'Wholesalers',
    notes: [...(why ? [why] : [`They sell to you at ${Math.round(WHOLESALE.cut * 100)}% of the list price.`]), ...(v ? [`${sim.name(v)} (${BIZ[sim.kind(sim.bizAt(v.lot)!)].label.toLowerCase()}) put in the word.`] : [])],
    acts: x.rooms.flatMap((place, i) => (place < 0 ? [] : [{ label: `📍 ${HOUSES[i].name}`, note: sim.directions(place), run: () => { g.waypoint = { ...lotPoint(g.city.lots[lotOf(place)], 0), label: sim.directions(place) }; return 'Marked on your map.'; } }])) };
}
