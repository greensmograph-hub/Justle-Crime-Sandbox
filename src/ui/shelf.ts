import type { Game } from '../game/game';
import { stockOf, takeWare, type Shelf } from '../game/security';
import { wareName, whose, type Ware } from '../sim/burglary';
import { ITEMS, POCKET, type Item } from '../sim/data';
import type { Panel, Slot } from './panel';

/** A shop shelf or a rack of goods, laid out like a storage rack that only gives: each click slips one thing into the player's pockets. */
export function openShelf(g: Game, panel: Panel, shelf: Shelf) {
  panel.open(() => {
    const stock = stockOf(g, shelf), slots: Slot[] = [];
    for (const ware of new Set<Ware>(stock.map(u => u.ware))) {
      const all = stock.filter(u => u.ware === ware), illegal = ware in ITEMS && ITEMS[ware as Item].illegal;
      slots.push({ icon: ware, n: all.length, tone: 'bad', label: `${wareName(ware)}${illegal ? ' (contraband)' : ''}. Click to take one.`,
        run: () => { const r = takeWare(g, shelf, all[all.length - 1]); if (r.seen) panel.close(); return r; } });
    }
    return { title: shelf.rack ? 'Rack' : 'Shop shelf', sub: `Not yours: ${shelf.place >= 0 ? whose(g.sim, shelf.place) : "the building's"}`, tone: 'bad', rows: [{ h: 'Goods', n: `pockets ${g.sim.pocketUsed()} / ${POCKET}` }, { slots, room: 6 },
      { p: stock.length ? 'Anybody looking your way, and any camera, will see you take it.' : `You have cleared this ${shelf.rack ? 'rack' : 'shelf'}.` }] };
  });
}
