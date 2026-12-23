import type { Screen } from './features';
import type { Row } from './panel';
import { LEASE, accounts, buyOut, buyOutPrice, dailyOf, giveUp, hoursLeft, isEmpty, payDebt, troubleOf } from '../sim/lease';

const money = (n: number) => `$${Math.round(n).toLocaleString('en-US')}`;
const cap = (t: string) => t[0].toUpperCase() + t.slice(1);

/** Rented places and unpaid bills on the phone's Empire page, and a warning on screen. */
export const leaseScreen: Screen = {
  page: {
    Empire: g => {
      const { sim } = g, list = accounts(sim); if (!list.length) return [];
      const rows: Row[] = [{ h: 'Rent and bills', tone: 'bank', n: `${money(list.reduce((n, q) => n + q.account.owed, 0))} owed` }];
      for (const { place, account: a } of list) {
        const title = cap(sim.lotName(place)), daily = dailyOf(sim, place), rented = a.rent !== undefined;
        if (a.out !== undefined) { rows.push({ p: `${title}: ${troubleOf(sim, place)!.toLowerCase()}. ${a.cut ? 'The chain is off.' : 'The doors are chained.'} Emptied in ${hoursLeft(sim, a)} hours.` }); continue; }
        rows.push({ p: `${title}: ${money(daily)} a day ${rented ? 'rent' : 'upkeep'}${a.owed ? `, ${money(a.owed)} owed` : ''}.${a.off ? ` Utilities cut off. Foreclosed if the debt passes ${money(daily * LEASE.foreclose)}.` : ''}` });
        if (a.owed) rows.push({ label: `Pay the ${money(a.owed)} owed`, note: title, off: sim.state.bank < a.owed, run: () => payDebt(sim, place) });
        if (rented) rows.push({ label: 'Buy it outright', note: `${money(buyOutPrice(sim, place))} in the bank. Your deposit counts`, off: sim.state.bank < buyOutPrice(sim, place), run: () => buyOut(sim, place) },
          { label: 'Give up the lease', note: isEmpty(sim, place) ? `${money(Math.max(0, a.deposit! - a.owed))} of the deposit comes back` : 'Empty the place first', off: !isEmpty(sim, place), run: () => giveUp(sim, place) });
      }
      return rows;
    },
  },
  hud: g => accounts(g.sim).flatMap(({ place, account: a }) => a.out !== undefined ? [{ text: `${troubleOf(g.sim, place)}: ${g.sim.lotName(place)} is emptied in ${hoursLeft(g.sim, a)}h`, tone: 'bad' as const }]
    : a.owed ? [{ text: `${a.off ? 'Power cut' : 'Owed'} at ${g.sim.lotName(place)}: ${money(a.owed)}`, tone: 'bad' as const }] : []),
};
