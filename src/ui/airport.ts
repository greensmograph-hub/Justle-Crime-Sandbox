import { money } from '../core/money';
import { SPECS } from '../game/carPhysics';
import { hotStage } from '../sim/hotcar';
import { staffOf, type Staff } from '../game/airport';
import { gone } from '../game/exporter';
import type { Game } from '../game/game';
import { AIRPORT, abroadPay, airPrice, handlerPaid, payHandler, sendByAir, sendRoom, sendable, shipCar, shipRefusal } from '../sim/airport';
import { handlerChat, handlerFee, handlerGift, handlerIntel, handlerTrustOf, webOf } from '../sim/socialweb';
import { ITEMS } from '../sim/data';
import { inStrip } from '../world/airport';
import { board } from '../game/leaving';
import { planOf } from '../sim/leaving';
import type { Screen } from './features';
import type { Panel, Row, View } from './panel';

function freight(g: Game): Row[] {
  const { sim } = g, a = g.city.country!.airport!, c = g.lastCar, here = !!c && !c.bought && !g.driving && inStrip(a.freight, c.x, c.z);
  if (!here) return [{ p: 'Leave a car inside the yellow lines and come and see me.' }];
  const car = { damage: c.damage, harm: c.harm, seen: !!c.seen, wanted: g.wanted, heat: c.hot ? hotStage(sim, c.hot, !!c.seen) : 0, tracker: c.mark?.tracker, bike: SPECS[c.kind].bike }, why = shipRefusal(sim, car), [lo, hi] = abroadPay(car);
  return [{ label: 'Send this car abroad', main: !why, off: !!why, note: why ?? `${money(lo)} to ${money(hi)} · papers ${money(AIRPORT.papers)}`, run: () => { const r = shipCar(sim, car); if (r.ok) gone(g, c); return r; } }];
}
function handler(g: Game): Row[] {
  const { sim } = g, paid = handlerPaid(sim), goods = sendable(sim), fee = handlerFee(sim), trust = handlerTrustOf(sim), W = webOf(sim);
  return [{ label: fee === 0 ? 'Clear today’s ramp (free)' : 'Pay for today', note: paid ? 'Paid. Security will not look in your bag' : `${fee === 0 ? 'Free at 25+ trust' : money(fee)} · your bag goes through unsearched, and he sends goods out`, off: paid || sim.state.dirty < fee, main: !paid, run: () => payHandler(sim) },
    { h: 'Send by air', tone: 'cash', n: `${sendRoom(sim)} more today` }, ...(goods.length ? goods.map((k): Row => { const n = Math.min(sim.carrying(k), sendRoom(sim)); return { label: `${ITEMS[k].name} × ${n}`, note: money(airPrice(k, n, sim)), icon: k, off: !paid || !n, run: () => sendByAir(sim, k) }; }) : [{ p: 'Bring something that would not get past customs.' }]),
    { h: 'Talk & trust', tone: 'you', n: `${trust}` },
    { label: 'Catch up', note: 'Trust +3 (15+ cuts daily fee in half; 25+ waives it)', off: W.chatDay.handler === sim.state.day, run: () => handlerChat(sim) },
    { label: 'Slip a tip · $100', note: 'Trust +7', off: W.giftDay.handler === sim.state.day || sim.state.dirty < 100, run: () => { const r = handlerGift(sim); if (r.ok) g.sfx('cash'); return r; } },
    ...(trust >= 10 ? [{ label: 'Ask about federal & customs chatter', note: W.intelDay.handler === sim.state.day ? 'Asked today' : 'Checks Federal posture & watched lots', off: W.intelDay.handler === sim.state.day, run: () => handlerIntel(sim) }] : []),
  ];
}
const ROWS: Record<Staff, { title: string; say: string; rows?: (g: Game) => Row[] }> = {
  security: { title: 'Airport security', say: 'No guns past this gate, and bags get searched. The fence has cameras, and the people behind them are federal.' },
  clerk: { title: 'Ticket counter', say: 'Commuter flights, and a connection to anywhere for whoever has a passport in a good enough name. Come back when you have to.' },
  pilot: { title: 'Private hangar', say: 'I fly people who would rather not queue. It costs more than a ticket and I ask less. Come back when you need to be gone.' },
  ground: { title: 'Ramp chief', say: 'Jets, fuel and bags all go through me. Keep off the runway and we will get on fine.' },
  handler: { title: 'Baggage handler', say: 'Everything goes through my hands before it goes anywhere.', rows: handler },
  freight: { title: 'Air freight', say: 'Cars go out crated, one a day. Clean papers, no questions abroad.', rows: freight },
};
/** The one who is taking the player out of the country, once they have set out. */
function boarding(g: Game, who: Staff): Row[] | null {
  const x = planOf(g.sim); if (!x?.out || who !== (x.route === 'ticket' ? 'clerk' : x.route === 'jet' ? 'pilot' : null)) return null;
  return [{ p: who === 'clerk' ? '"Name on the ticket, and no looking back. Gate is past security."' : '"Engines are warm. Walk to the steps like you own them."' }, { label: 'Board', main: true, off: !!g.wanted, note: g.wanted ? 'Not with police after you' : 'Past the people watching. There is no coming back', run: () => board(g) }];
}
const meet = (g: Game, who: Staff, panel?: Panel): View => { const q = ROWS[who], out = boarding(g, who); if (out) out.forEach(r => { if ('run' in r) { const run = r.run; r.run = () => { panel?.close(); run(); }; } }); return { title: q.title, tone: 'goal', rows: out ?? [{ p: q.say }, ...(q.rows?.(g) ?? [])] }; };

export const airportScreen: Screen = { meet: (g, a, panel) => { const who = staffOf(a); return who ? meet(g, who, panel) : null; } };
