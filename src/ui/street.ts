import type { Game } from '../game/game';
import { FINDS, FIND_KEYS, LOOT_ROOM, consume, handBack, owedTo, pawn, pawnQuote, sellJewelry } from '../sim/street';
import { ITEMS, JEWELRY } from '../sim/data';
import { jewelryPrice } from '../sim/needs';
import { lotOf, lotPoint } from '../world/city';
import type { Screen } from './features';
import { secondHandRows } from './storage';
import type { Row, Slot } from './panel';

/** Pickpocketing and mugging: selling the finds, handing them back, and the squares on the Bag page. */
export const streetScreen: Screen = {
  talk(g, p) {
    const l = owedTo(g.sim, p)[0]; if (!l) return [];
    return [{ icon: l.kind, label: `"You dropped this"`, note: `Hand back their ${FINDS[l.kind].name.toLowerCase()} · trust +5`, run: () => handBack(g.sim, p) }];
  },
  shop(g, b) {
    const q = pawnQuote(g.sim, b), { sim } = g;
    const jewels: Row[] = JEWELRY.filter(k => sim.state.bag[k] > 0 && jewelryPrice(sim, b, k)).map(k => ({ icon: k, label: `Sell a ${ITEMS[k].name.toLowerCase()}`, note: `$${jewelryPrice(sim, b, k)} · you have ${sim.state.bag[k]}`, run: () => { const r = sellJewelry(sim, b, k); if (r.ok) g.sfx('cash'); return r; } }));
    const head: Row[] = [...(jewels.length ? [{ h: 'Jewelry in your pockets', tone: 'cash' } as Row, ...jewels] : []), ...(q.takes ? secondHandRows(g) : [])];
    if (!q.takes || !sim.state.x.street.loot.length) return head;
    return [...head, { h: 'Sell what you found', tone: 'cash' }, { label: q.n ? `Sell ${q.n} small ${q.n === 1 ? 'thing' : 'things'}` : 'Nothing here they want', note: q.n ? `$${q.pay} for the lot` : 'Try a pawn shop', off: !q.n, run: () => { const r = pawn(g.sim, b); if (r.ok) g.sfx('cash'); return r; } }];
  },
};

/** Stolen bits and pieces, for the Bag page. Keys are shown one by one, because each opens a different home. */
export function lootRows(g: Game): Row[] {
  const { sim } = g, { loot } = sim.state.x.street, slots: Slot[] = []; if (!loot.length) return [];
  for (const k of FIND_KEYS) {
    const all = loot.filter(l => l.kind === k), spec = FINDS[k]; if (!all.length) continue;
    if (k === 'keys') for (const l of all) slots.push({ icon: k, tone: 'goal', label: l.place === undefined ? spec.name : `Keys to ${sim.lotName(l.place)}. Click to mark it on the map.`, run: () => { if (l.place === undefined) return; g.waypoint = { ...lotPoint(g.city.lots[lotOf(l.place)], 0), label: sim.lotName(l.place) }; return 'Marked on your map.'; } });
    else slots.push({ icon: k, n: all.length, tone: spec.heal ? 'cash' : 'bad', label: spec.heal ? `${spec.name}, ${all.length}. Click to have one.` : `${spec.name}, ${all.length}. About $${spec.value} each at a pawn shop.`, run: spec.heal ? () => consume(sim, k) : undefined });
  }
  return [{ h: 'Found on people', tone: 'bad', n: `${loot.length} / ${LOOT_ROOM}` }, { slots }];
}
