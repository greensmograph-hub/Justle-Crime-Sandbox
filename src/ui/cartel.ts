import type { Game } from '../game/game';
import { CARTEL_GIFT, CARTEL_INTEL_TRUST, CARTELS, accept, accountOf, cartelChat, cartelGift, cartelIntel, favorText, inLine, limitOf, meetLot, order, payDebt, priceOf, refuse, shut, whereIs, type CartelId } from '../sim/cartel';
import { meet } from '../sim/needs';
import { hideText, takeShipment } from '../sim/shipments';
import { money } from '../sim/sim';
import { memoryText } from '../sim/trust';
import { lotOf, lotPoint } from '../world/city';
import type { Screen } from './features';
import { conciergeByPerson } from '../sim/concierge';
import { conciergeRows } from './concierge';
import { favorRows, jobRows } from './missions';
import { financeReferralRows } from './finance';
import { legalReferralRows } from './legal';
import { ownerReferralRows } from './owners';
import type { Panel, Row } from './panel';

const IDS = Object.keys(CARTELS) as CartelId[];
const HEADS: Record<CartelId, { h: string; tone: 'you' | 'bad'; contact: string }> = { sparkle: { h: 'Sparkle', tone: 'you', contact: 'Your salt contact' }, brick: { h: 'Brick', tone: 'bad', contact: 'Your Brick supplier' } };
const mark = (g: Game, lot: number) => { g.waypoint = { ...lotPoint(g.city.lots[lotOf(lot)], 0), label: g.sim.lotName(lot) }; return 'Marked on your map.'; };
const signed = (n: number) => (n > 0 ? '+' : '') + n;

/** What can be done about an offer of a favor, or a debt. */
function business(g: Game, id: CartelId): Row[] {
  const { sim } = g, c = CARTELS[id], x = accountOf(sim, id), f = x.favor, rows: Row[] = [];
  if (x.debt) rows.push({ h: 'You owe', tone: 'bad', n: money(x.debt.amount) }, { p: `Due in ${Math.max(1, Math.ceil(x.debt.by - sim.now()))} hours. Pay your contact ${whereIs(sim, id)}.` });
  if (f && !f.taken) rows.push({ h: 'A favor', tone: 'goal' }, { p: `${favorText(f, sim)}. Answer within ${Math.max(1, Math.ceil(f.until - sim.now()))} hours.` }, { label: 'Do it', run: () => accept(sim, id) }, { label: 'Say no', tone: 'bad', note: `${c.goods} will cost ${money(c.sour)} more each, and they sell fewer`, run: () => refuse(sim, id) });
  return rows;
}

/** Talking to the contact: supply orders + full social trust, intel, jobs, favors, and memory. */
function counter(g: Game, panel: Panel | undefined, id: CartelId): Row[] {
  const { sim } = g, x = accountOf(sim, id), c = CARTELS[id], p = sim.state.people[x.who], lot = meetLot(sim, id), d = sim.district(lot);
  const why = shut(sim, id), each = priceOf(sim, id), most = limitOf(sim, id), rows: Row[] = business(g, id);
  if (x.debt) rows.push({ label: `Pay ${money(x.debt.amount)}`, say: 'Here’s what I owe you.', main: true, off: sim.state.dirty < x.debt.amount, run: () => { const r = payDebt(sim, id); if (r.ok) g.sfx('cash'); return r; } });
  rows.push({ h: c.goods, tone: 'goal', n: `${money(each)} each` });
  if (why) rows.push({ p: why });
  else {
    for (let n = c.min; n <= most; n += c.min) rows.push({ row: [
      { label: `${n} · ${money(n * each)}`, say: `${n}. Cash now.`, off: sim.state.dirty < n * each, run: () => { const r = order(sim, id, n, false); if (r.ok) g.sfx('cash'); return r; } },
      { label: `${n} on credit`, say: `${n}, on credit.`, note: `due in ${c.credit / 24} days`, run: () => order(sim, id, n, true) }] });
    rows.push({ p: `One order every ${c.every / 24} days. Paid orders and high trust (15+ discount, 25+ bigger loads) improve your terms.` });
  }
  rows.push(
    { h: 'Talk & trust', tone: 'you' },
    { label: 'Catch up', note: 'Trust +2', off: Math.abs(p.chatDay) === sim.state.day, run: () => cartelChat(sim, id) },
    { label: `Show respect · ${money(CARTEL_GIFT)}`, note: x.sour > 0 || x.short > 0 ? 'Trust +6 · eases bad blood' : 'Trust +6', off: x.giftDay === sim.state.day || sim.state.dirty < CARTEL_GIFT, run: () => { const r = cartelGift(sim, id); if (r.ok) g.sfx('cash'); return r; } },
    { label: 'Ask for word on the street', note: p.rel < CARTEL_INTEL_TRUST ? `Needs ${CARTEL_INTEL_TRUST} trust` : id === 'sparkle' ? 'Market demand, wealth & Sparkle prices' : 'Precinct heat & Brick chip prices', off: p.rel < CARTEL_INTEL_TRUST || x.intelDay === sim.state.day, run: () => cartelIntel(sim, id) },
    ...(panel ? jobRows(g, panel, p, lot) : []),
    ...(panel ? favorRows(g, panel, p, d) : []),
    ...ownerReferralRows(g, p),
    ...financeReferralRows(g, p),
    ...legalReferralRows(g, p),
  );
  if (p.memory.length) rows.push({ h: 'What they remember', tone: 'you' }, ...p.memory.slice(0, 4).map(m => ({ mem: [signed(m.delta), memoryText(sim, p, m)] as [string, string] })));
  return rows;
}

export const cartelScreen: Screen = {
  meet(g, a, panel) {
    const { sim } = g;
    if (!a.person || a.role !== 'contact') return null;
    const desk = accountOf(sim, 'sparkle').desk;
    if (desk?.who === a.person.id) {
      const bags = (accountOf(sim, 'sparkle').ship ?? []).filter(q => q.how === 'concierge' && q.n > 0);
      const entry = conciergeByPerson(sim, a.person.id);
      const extra = entry ? conciergeRows(g, entry) : [];
      return { title: sim.name(a.person), sub: `Concierge · ${sim.trustWord(a.person.rel)} (${a.person.rel})`, tone: 'goal', rows: [
        ...(bags.length
          ? [{ p: `${bags.reduce((n, q) => n + q.n, 0)} glint salts waiting for you.` }, { label: 'Take a duffel bag', main: true, run: () => { const r = takeShipment(sim, bags[0]); if (r.ok) g.sfx('latch'); return r; } }]
          : [{ p: 'Nothing has been left for you at the desk.' }]),
        ...extra,
      ] };
    }
    const id = IDS.find(k => accountOf(sim, k).who === a.person!.id); if (!id) return null;
    meet(sim, a.person);
    return { title: sim.name(a.person), sub: `Sells ${id === 'brick' ? 'Brick' : 'glint salts'} · ${sim.trustWord(a.person.rel)} (${signed(a.person.rel)}) · You have ${money(sim.state.dirty)} cash`, tone: 'goal', rows: counter(g, panel, id) };
  },
  page: {
    Empire(g) {
      const { sim } = g;
      return IDS.flatMap((id): Row[] => {
        if (!accountOf(sim, id).met && !inLine(sim, id)) return [];
        const head = HEADS[id], lot = meetLot(sim, id);
        const waiting = (accountOf(sim, id).ship ?? []).filter(q => q.n > 0).map((q): Row => ({ label: `Pick up ${q.n} ${head.h === 'Brick' ? 'Brick' : 'salts'}`, note: `In ${hideText(sim, q)}`, run: () => { g.waypoint = { x: q.spot.x, z: q.spot.z, label: 'Pickup' }; return 'Marked on your map.'; } }));
        return [{ h: head.h, tone: head.tone }, { label: head.contact, note: `${whereIs(sim, id)[0].toUpperCase()}${whereIs(sim, id).slice(1)} · ${shut(sim, id) || 'ready to take an order'}`, run: () => mark(g, lot) }, ...waiting, ...business(g, id)];
      });
    },
  },
};
