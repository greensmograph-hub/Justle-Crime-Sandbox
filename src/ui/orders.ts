import type { Game } from '../game/game';
import { money } from '../core/money';
import { dish } from '../sim/needs';
import { DISH_FOR, ORDERS, SECTIONS, SECTION_KEYS, covered, ordersOf, setOrder, setOwn, type Order, type Section } from '../sim/orders';
import { WELLBEING } from '../sim/wellbeing';
import type { Panel, Row, View } from './panel';

/** The line under Crew on the Empire page. Offered once there are enough people for it to matter. */
export function ordersRows(g: Game, panel: Panel, back: () => void): Row[] {
  const { sim } = g, crew = sim.crew(), n = crew.filter(p => covered(sim, p)).length, O = ordersOf(sim);
  if (!sim.state.x.unlocks.all && crew.length < ORDERS.from && !n) return [];
  return [{ label: 'Standing orders', note: n ? `Looking after ${n} of ${crew.length} · ${money(O.spent)} spent today` : 'Have meals, time off and pay requests seen to for you', run: () => { const now = { section: null as Section | null }; panel.open(() => ordersView(g, now, back)); } }];
}

function ordersView(g: Game, now: { section: Section | null }, back: () => void): View {
  const { sim } = g, O = ordersOf(sim), crew = sim.crew(), there = SECTION_KEYS.filter(k => O.own[k] || crew.some(p => p.crew === k));
  const s = now.section, follows = !!s && !O.own[s], order: Order = (s && O.own[s]) || O.all;
  /** A row of choices for one part of the order. */
  const pick = <K extends keyof Order>(key: K, choices: [Order[K], string][]): Row => ({ seg: choices.map(([v, label]) => ({ label, on: order[key] === v, run: () => { setOrder(sim, s, { [key]: v } as Partial<Order>); return 'Changed.'; } })) });
  const count = (k: Section) => crew.filter(p => p.crew === k).length;
  const rows: Row[] = [
    { h: 'Who it is for', tone: 'you' },
    { seg: [{ label: 'Everybody', on: !s, run: () => { now.section = null; } }, ...there.map(k => ({ label: `${SECTIONS[k]} (${count(k)})${O.own[k] ? ' *' : ''}`, on: s === k, run: () => { now.section = k; } }))] },
    s ? { label: `Own orders for ${SECTIONS[s].toLowerCase()}`, note: follows ? 'They follow the orders for everybody' : 'These replace the orders for everybody', on: !follows, run: () => { setOwn(sim, s, follows); } }
      : { p: there.some(k => O.own[k]) ? 'For everybody without orders of their own, marked *.' : 'For all your crew. Pick a line of work to give it different orders.' },
  ];
  if (!follows) rows.push(
    { h: 'Food and drink', tone: 'cash' }, pick('food', [['none', 'Nothing'], ['coffee', 'Coffee'], ['meals', 'Meals']]),
    { p: order.food === 'none' ? 'You bring it yourself.' : order.food === 'coffee' ? `A coffee when energy is ${ORDERS.hungry} or less, up to ${ORDERS.cups} between sleeps.` : s ? `${dish(DISH_FOR[s]).name} when energy is ${ORDERS.hungry} or less, for ${dish(DISH_FOR[s]).boost.toLowerCase()}.` : `A meal that suits the job when energy is ${ORDERS.hungry} or less.` },
    { h: 'Night off', tone: 'goal' }, pick('rest', [[0, 'Never'], [35, 'When tired'], [25, 'When nearly spent']]),
    { p: order.rest ? `Sent home at ${order.rest} energy. One at a time for each job in a place, so the work goes on.` : 'Only when you say.' },
    { h: 'Wants a word', tone: 'bad' }, pick('pay', [['ask', 'Ask me'], ['pay', 'Pay more'], ['off', 'Night off'], ['no', 'Say no']]),
    { p: order.pay === 'ask' ? 'You answer them yourself.' : order.pay === 'pay' ? `They get ${Math.round(WELLBEING.raise * 100)}% more pay while they work around the clock.` : order.pay === 'off' ? 'They are sent home to sleep.' : 'They are refused, and will think less of you.' },
    { h: 'Looks', tone: 'plain' }, pick('looks', [[false, 'Leave it'], [true, 'Keep them sharp']]),
    { p: order.looks ? 'A wash and a haircut when their clothes get dirty.' : 'You send them yourself.' },
  );
  if (!s) rows.push({ h: 'Most to spend in a day', tone: 'bank', n: `${money(O.spent)} today` },
    { seg: ORDERS.limits.map(v => ({ label: v ? money(v) : 'No limit', on: O.limit === v, run: () => { O.limit = v; O.told = false; return 'Changed.'; } })) },
    { p: 'For food and washing, out of your cash. Extra pay goes out with wages.' });
  return { title: 'Standing orders', sub: 'Carried out by the hour, wherever you are', tone: 'you', single: true, leave: { label: 'Back to the phone', run: back }, rows };
}
