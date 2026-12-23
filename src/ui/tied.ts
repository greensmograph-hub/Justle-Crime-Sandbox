import type { Game } from '../game/game';
import { TIED, askTied, canRenew, chance, couldTie, daysLeft, goBetween, isTied, tiedBlock, tiedCost, tiedLots } from '../sim/tied';
import { deskOf } from '../sim/hotels';
import { money, type Person } from '../sim/sim';
import { lotPoint } from '../world/city';
import type { Screen } from './features';
import type { Row } from './panel';

const days = (n: number) => `${n} ${n === 1 ? 'day' : 'days'}`, up = (t: string) => t[0].toUpperCase() + t.slice(1);
function rows(g: Game, lot: number, p: Person): Row[] {
  const { sim } = g, on = isTied(sim, lot), shop = !!sim.bizAt(lot), out: Row[] = [{ h: 'Exclusive deal', tone: 'goal', n: on ? `${days(daysLeft(sim, lot))} left` : undefined }], wants = Math.round(((shop ? TIED.wants : TIED.hotel.wants) - 1) * 100), extra = Math.round((TIED.pays - 1) * 100);
  if (on) out.push({ p: `${p.first} buys only from you: ${wants}% more, at ${extra}% better prices. No gang sells here.` }); if (on && !canRenew(sim, lot)) return out;
  const why = tiedBlock(sim, lot, p), cost = tiedCost(sim, lot, p), pal = goBetween(sim, p), n = Math.round((chance(sim, lot, p) * 100) / 5) * 5;
  out.push({ label: on ? 'Renew the deal' : 'Buy only from me', main: true, note: why || `${money(cost)} up front if they agree · ${days(TIED.days)}`, off: !!why || sim.state.dirty < cost, run: () => { const r = askTied(sim, lot, p); if (r.ok) g.sfx('cash'); return r; } });
  if (!why) out.push({ meters: [{ label: 'Chance of a yes', n, of: 100, value: `about ${n}%`, tone: n < 50 ? 'bad' : n < 75 ? 'goal' : 'cash' }] }, ...(pal ? [{ p: `${pal.first} is close to ${p.first}, so it costs you less.` }] : []));
  if (!on) out.push({ tip: `While it lasts they want ${wants}% more, pay ${extra}% over their usual price, and no gang can sell here${shop ? ' or move in' : ''}. More trust means a better chance. It is cheaper when somebody on your crew is family or a friend of theirs. A gang that holds the corner won't like it.` });
  return out;
}
export const tiedScreen: Screen = {
  shop: (g, b, p) => (couldTie(g.sim, b) ? rows(g, b.lot, p) : []),
  talk(g, p) { const h = deskOf(g.sim, p); return h?.deal ? rows(g, h.lot, p) : []; },
  page: {
    Empire(g) {
      const { sim } = g, all = tiedLots(sim); if (!all.length) return [];
      return [{ h: 'Shops that buy only from you', tone: 'goal', n: all.length }, ...all.map(lot => ({ label: up(sim.lotName(lot)), note: `${days(daysLeft(sim, lot))} left${canRenew(sim, lot) ? ' · can be renewed' : ''}`, run: () => { const q = g.city.lots[lot]; g.waypoint = { ...lotPoint(q, 0), label: sim.directions(lot) }; return 'Marked on your map.'; } }))];
    },
  },
};
