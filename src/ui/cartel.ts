import type { Game } from '../game/game';
import { CARTELS, accept, accountOf, favorText, inLine, limitOf, meetLot, order, payDebt, priceOf, refuse, shut, type CartelId } from '../sim/cartel';
import { money } from '../sim/sim';
import { lotOf, lotPoint } from '../world/city';
import type { Screen } from './features';
import type { Row } from './panel';

const IDS = Object.keys(CARTELS) as CartelId[];
const HEADS: Record<CartelId, { h: string; tone: 'you' | 'bad'; contact: string }> = { sparkle: { h: 'Sparkle', tone: 'you', contact: 'Your salt contact' }, brick: { h: 'Brick', tone: 'bad', contact: 'Your Brick supplier' } };
const mark = (g: Game, lot: number) => { g.waypoint = { ...lotPoint(g.city.lots[lotOf(lot)], 0), label: g.sim.lotName(lot) }; return 'Marked on your map.'; };

/** What can be done about an offer of a favor, or a debt. */
function business(g: Game, id: CartelId): Row[] {
  const { sim } = g, c = CARTELS[id], x = accountOf(sim, id), f = x.favor, rows: Row[] = [];
  if (x.debt) rows.push({ h: 'You owe', tone: 'bad', n: money(x.debt.amount) }, { p: `Due in ${Math.max(1, Math.ceil(x.debt.by - sim.now()))} hours. Pay your contact at ${sim.lotName(meetLot(sim, id))}.` });
  if (f && !f.taken) rows.push({ h: 'A favor', tone: 'goal' }, { p: `${favorText(f, sim)}. Answer within ${Math.max(1, Math.ceil(f.until - sim.now()))} hours.` }, { label: 'Do it', run: () => accept(sim, id) }, { label: 'Say no', tone: 'bad', note: `${c.goods} will cost ${money(c.sour)} more each, and they sell fewer`, run: () => refuse(sim, id) });
  return rows;
}

/** Talking to the contact. */
function counter(g: Game, id: CartelId): Row[] {
  const { sim } = g, x = accountOf(sim, id), c = CARTELS[id], why = shut(sim, id), each = priceOf(sim, id), most = limitOf(sim, id), rows: Row[] = business(g, id);
  if (x.debt) rows.push({ label: `Pay ${money(x.debt.amount)}`, main: true, off: sim.state.dirty < x.debt.amount, run: () => { const r = payDebt(sim, id); if (r.ok) g.sfx('cash'); return r; } });
  rows.push({ h: c.goods, tone: 'goal', n: `${money(each)} each` });
  if (why) return [...rows, { p: why }];
  for (let n = c.min; n <= most; n += c.min) rows.push({ row: [
    { label: `${n} · ${money(n * each)}`, off: sim.state.dirty < n * each, run: () => { const r = order(sim, id, n, false); if (r.ok) g.sfx('cash'); return r; } },
    { label: `${n} on credit`, note: `due in ${c.credit / 24} days`, run: () => order(sim, id, n, true) }] });
  return [...rows, { p: `One order every ${c.every / 24} days. Paying for more of them gets a better price and bigger loads.` }];
}

export const cartelScreen: Screen = {
  meet(g, a) {
    const { sim } = g;
    if (!a.person || a.role !== 'contact') return null;
    const id = IDS.find(k => accountOf(sim, k).who === a.person!.id); if (!id) return null;
    return { title: sim.name(a.person), sub: `Sells ${id === 'brick' ? 'Brick' : 'glint salts'} · You have ${money(sim.state.dirty)} cash`, tone: 'goal', rows: counter(g, id) };
  },
  page: {
    Empire(g) {
      const { sim } = g;
      return IDS.flatMap((id): Row[] => {
        if (!accountOf(sim, id).met && !inLine(sim, id)) return [];
        const head = HEADS[id], lot = meetLot(sim, id);
        return [{ h: head.h, tone: head.tone }, { label: head.contact, note: `At ${sim.lotName(lot)} · ${shut(sim, id) || 'ready to take an order'}`, run: () => mark(g, lot) }, ...business(g, id)];
      });
    },
  },
};
