import type { Screen } from './features';
import type { Row } from './panel';
import { buyOut, buyOutPrice, giveUp, hoursLeft, isEmpty, leases, payRent } from '../sim/lease';

const money = (n: number) => `$${Math.round(n).toLocaleString('en-US')}`;

/** Rented places on the phone's Empire page, and a warning on screen when one is in trouble. */
export const leaseScreen: Screen = {
  page: {
    Empire: g => {
      const { sim } = g, list = leases(sim); if (!list.length) return [];
      const rows: Row[] = [{ h: 'Rented', tone: 'bank', n: `${money(list.reduce((n, q) => n + (q.lease.out === undefined ? q.lease.rent : 0), 0))} a day` }];
      for (const { place, lease: l } of list) {
        const name = sim.lotName(place), title = name[0].toUpperCase() + name.slice(1);
        if (l.out !== undefined) { rows.push({ p: `${title}: evicted. ${l.cut ? 'The chain is off.' : 'The doors are chained.'} Emptied in ${hoursLeft(sim, l)} hours.` }); continue; }
        rows.push({ p: `${title}: ${money(l.rent)} a day${l.behind ? `, ${money(l.behind * l.rent)} owed` : ''}.` });
        if (l.behind) rows.push({ label: `Pay the ${money(l.behind * l.rent)} owed`, off: sim.state.bank < l.behind * l.rent, run: () => payRent(sim, place) });
        rows.push({ label: 'Buy it outright', note: `${money(buyOutPrice(sim, place))} in the bank. Your deposit counts`, off: sim.state.bank < buyOutPrice(sim, place), run: () => buyOut(sim, place) },
          { label: 'Give up the lease', note: isEmpty(sim, place) ? `${money(Math.max(0, l.deposit - l.behind * l.rent))} of the deposit comes back` : 'Empty the place first', off: !isEmpty(sim, place), run: () => giveUp(sim, place) });
      }
      return rows;
    },
  },
  hud: g => leases(g.sim).flatMap(({ place, lease: l }) => l.out !== undefined ? [{ text: `Evicted: ${g.sim.lotName(place)} is emptied in ${hoursLeft(g.sim, l)}h`, tone: 'bad' as const }]
    : l.behind ? [{ text: `Rent owed on ${g.sim.lotName(place)}: ${money(l.behind * l.rent)}`, tone: 'bad' as const }] : []),
};
