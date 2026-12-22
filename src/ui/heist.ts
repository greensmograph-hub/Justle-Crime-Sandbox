import { rob } from '../game/heist';
import type { Game } from '../game/game';
import { BANK_HOURS, HEIST, ITEMS } from '../sim/data';
import { INTEL, askInsider, bankBiz, banksOf, barPrice, boxCount, buyDrill, buyJammer, countOut, fullAt, hire, inBox, isFull, isInsider, jobBank, learn, lootIn, sellBars, theBank, type Hand } from '../sim/heist';
import { money, type Person } from '../sim/sim';
import { lotPoint, type Lot, type Wealth } from '../world/city';
import type { Screen } from './features';
import type { Row } from './panel';

const KNOW = {
  rounds: ['The guards\' rounds', 'Unknown. Bank customers with $1,000 in their account can ask'], alarm: ['The alarm', 'Unknown. The cabinet is in the electrical room under the bank'], vault: ['The strongroom door', 'Unknown. Go down and take a good look at it'],
} as const, KNOWN = { rounds: 'You have longer before a dead line is noticed', alarm: 'The wires are easier to cut', vault: 'The lock and the boxes give sooner' };
const insider = (g: Game, p: Person): Row[] => (isInsider(g.sim, p) && g.sim.state.x.heist.cased.length < INTEL.length ? [{ label: 'Tell me about the bank', tone: 'bad', note: p.favors ? 'Uses a favor. They know the place inside out' : 'They know the place, but owe you no favor', off: p.favors < 1, run: () => askInsider(g.sim, p) }] : []);
const NEIGHBOURHOOD: Record<Wealth, string> = ['a poor neighbourhood', 'an ordinary neighbourhood', 'a rich neighbourhood'];
const at = (g: Game) => { const p = g.player; return { x: p.x - Math.sin(p.yaw) * 0.8, y: p.y + 1, z: p.z - Math.cos(p.yaw) * 0.8 }; };

/** Bank heists: planning on the phone, tools under the counter, and the clock while it runs. */
export const heistScreen: Screen = {
  tab: {
    name: 'Heist', tone: 'bad', show: g => !!theBank(g.city),
    rows(g) {
      const { sim } = g, s = sim.state, h = s.x.heist, now = sim.now(), held = s.hand?.item === 'loot' ? s.hand.n : 0, rows: Row[] = [];
      const crew = (who: Hand, label: string, note: string) => ({ label, on: h.hired.includes(who), note: `${note} · ${money(HEIST.hire[who])}`, off: h.hired.includes(who) || h.live, run: () => hire(sim, who) });
      const mark = (l: Lot) => () => { g.waypoint = { ...lotPoint(l, 0), label: l.name }; return 'Marked on your map.'; };
      for (const l of banksOf(g.city)) rows.push({ h: l.name, tone: 'bank' }, { p: `${l.branch ? 'A small branch' : 'The main bank'} in ${NEIGHBOURHOOD[l.wealth ?? 1]}. ${isFull(sim, l) ? `${boxCount(sim, l)} boxes in the strongroom, about ${money(inBox(sim, l) * ITEMS.loot.price)} in each.` : `The strongroom is empty. New money comes in about ${Math.ceil((fullAt(sim, l) - now) / 24)} days.`} Open ${BANK_HOURS[0]} AM to ${BANK_HOURS[1] - 12} PM.` }, { label: 'Mark it on the map', run: mark(l) });
      const cashers = g.city.lots.filter(l => l.biz === 'checks');
      if (cashers.length) rows.push({ h: 'Check cashers', tone: 'cash' }, { p: 'No strongroom. Cash in the drawers, and a small safe behind the counter: work the dial for a quiet way in, or drill it for a quick, loud one.' }, ...cashers.map(l => ({ label: l.name, note: `In ${NEIGHBOURHOOD[l.wealth ?? 1]} · mark it on the map`, run: mark(l) })));
      if (lootIn(sim)) rows.push({ h: 'Stolen money', tone: 'cash', n: money(lootIn(sim) * ITEMS.loot.price) }, { p: h.marked > now ? `The serial numbers are on a list for ${Math.ceil(h.marked - now)} more hours. Count it out now and federal agents will hear of it. Store it, or sell it to a gang at a discount.` : 'Nobody is looking for these numbers any more.' },
        { label: 'Count out the crate in your hands', note: !held ? 'Hold a crate of bundles' : g.sheltered() ? money(held * ITEMS.loot.price) : 'Do it inside a place you own', off: !held || !g.sheltered(), run: () => countOut(sim) });
      rows.push({ h: 'Two ways in', tone: 'goal' }, { p: 'Quiet: go in by the side door at night. Cut the alarm in the electrical room downstairs, pick the strongroom, drill the boxes and carry the money to your car before somebody checks the line.' }, { p: 'Loud: walk up to the counter by day with a weapon in your hand. The door opens at once, and so does the alarm.' },
        { h: 'What you know', tone: 'you', n: `${h.cased.length} / ${INTEL.length}` }, ...INTEL.map(k => ({ p: `${KNOW[k][0]}: ${h.cased.includes(k) ? KNOWN[k] : KNOW[k][1]}.` })), { p: 'The banker and the banker\'s friends know all of it, if one owes you a favor.' },
        { h: 'Tools', tone: 'goal' }, { p: `Core drill, ${money(ITEMS.drill.price)}: every box needs one. Pawn shops, garages and chop shops keep it under the counter for people they like. It is carried in both hands.` }, { p: `Signal jammer, ${money(ITEMS.jammer.price)}: holds the police back ${HEIST.jammer} seconds, once. Phone shops. You have ${s.bag.jammer}.` },
        { h: 'Crew for the next job', tone: 'you' }, { p: `Each one takes a crew member of yours (${sim.crew().length} on the payroll, ${money(sim.payroll())} a day).` }, crew('lookout', 'Lookout on the corner', `Police ${HEIST.lookout} seconds later`), crew('packer', 'Packer with bigger bags', `${Math.round((HEIST.packed - 1) * 100)}% more from each box`));
      return rows;
    },
  },
  talk: (g, p) => insider(g, p),
  shop(g, b, p) {
    const { sim } = g, k = sim.kind(b), mine = b.faction === 0, rows: Row[] = [...insider(g, p)];
    if (['pawn', 'garage', 'chop'].includes(k) && (p.rel >= 5 || mine)) rows.push({ icon: 'drill', label: `Core drill · ${money(ITEMS.drill.price)}`, note: 'Opens a bank\'s steel boxes', off: sim.state.dirty < ITEMS.drill.price, run: () => buyDrill(sim, at(g)) });
    if ((k === 'pawn' || k === 'jewelry') && sim.state.hand?.item === 'bars' && (p.rel >= (k === 'jewelry' ? 10 : 5) || mine)) rows.push({ icon: 'bars', label: `Sell the gold · ${money(sim.state.hand.n * barPrice(k))}`, note: k === 'jewelry' ? 'Full price for the bars in your hands' : 'A pawn shop pays less than a jeweler', run: () => sellBars(sim, k) });
    if (k === 'phones') rows.push({ icon: 'jammer', label: `Signal jammer · ${money(ITEMS.jammer.price)}`, note: 'Holds back one alarm call', off: sim.state.dirty < ITEMS.jammer.price, run: () => buyJammer(sim) });
    return rows.length ? [{ h: 'For a bank job', tone: 'bad' }, ...rows] : [];
  },
  bank(g, panel) {
    const { sim } = g, s = sim.state, h = s.x.heist, b = bankBiz(sim, banksOf(g.city).reduce((m, l) => { const d = (o: Lot) => { const q = lotPoint(o, 2); return (q.x - g.player.x) ** 2 + (q.z - g.player.z) ** 2; }; return d(l) < d(m) ? l : m; }, theBank(g.city)!)); if (!b) return [];
    return [{ h: 'Something else', tone: 'bad' }, ...(h.cased.includes('rounds') ? [] : [{ label: 'Ask how safe your money is', note: s.bank < 1000 ? 'They only tell customers with $1,000 in the bank' : 'Learn when the guards look in', off: s.bank < 1000, run: () => learn(sim, 'rounds') }]),
      ...insider(g, s.people[b.owner]), { label: 'This is a robbery', tone: 'bad', note: g.weapon ? 'Every officer in the city will hear about it' : 'Have a bat or a pistol in your hand', off: !g.weapon, run: () => { const r = rob(g); if (r.ok) { panel.close(); g.say(r); } return r; } }];
  },
  hud(g) {
    const h = g.sim.state.x.heist; if (!h.live) return [];
    return [...(h.police !== null ? [{ text: `Alarm ringing. Police in ${Math.ceil(h.police)}s`, tone: 'bad' as const }] : h.stormed ? [{ text: 'Get away from the bank', tone: 'bad' as const }] : h.line !== null ? [{ text: h.cased.includes('rounds') ? `Guards check the line in ${Math.ceil(h.line)}s` : 'The alarm line is dead', tone: 'goal' as const }] : []),
      ...(h.open && isFull(g.sim, jobBank(g.sim)) ? [{ text: `${h.drilled.length} of ${boxCount(g.sim)} boxes, ${money(h.haul * ITEMS.loot.price)}`, tone: 'cash' as const }] : [])];
  },
};
