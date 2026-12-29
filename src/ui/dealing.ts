/** Running the player's own car lot, and selling cars: the rows for the lot, the staff, the phone and a car on the lot. */
import { money } from '../core/money';
import { drop, paperCar, putUpRide, sellRide, stolenOnLot, takeOutCar } from '../game/carlots';
import { SPECS } from '../game/carPhysics';
import type { Game } from '../game/game';
import { paid } from '../game/juice';
import { carName } from '../sim/carstore';
import { condition, jobsLeft } from '../sim/carworth';
import { DEAL, buyIn, costOf, dropOffs, fit, hire, holdBack, inLimit, level, lotName, nightOdds, noSale, noStep, offerFor, of, priced, putUp, sellCar, setPrice, step, wash, washRoom, type Buyer, type Gear, type Staff } from '../sim/dealing';
import { asking } from '../sim/carlots';
import { me } from '../sim/needs';
import type { Person, Result } from '../sim/sim';
import type { Screen } from './features';
import type { Row, View } from './panel';

const cap = (s: string) => s[0].toUpperCase() + s.slice(1);
const GEAR: Record<Gear, string> = { fence: 'A taller fence', dog: 'A second guard dog', lights: 'Floodlights', cameras: 'Cameras' };
const STAFF: Record<Staff, [string, string]> = { salesman: ['A salesman', 'Sells cars in opening hours. Paid in the morning for any day worked'], mechanic: ['A mechanic', 'Repairs cars every morning, more at a bigger lot. You pay for parts'], guard: ['A night guard', 'Few cars get touched with somebody watching'] };
/** Runs a sale and says it with the money. */
const money_ = (g: Game, run: () => Result) => () => { const was = g.sim.state.dirty + g.sim.state.bank, r = run(); if (r.ok) paid(g, g.sim.state.dirty + g.sim.state.bank - was); return r; };

/** Selling the car in hand, and those put away, to a lot or to a private buyer. */
export function sellRows(g: Game, to: Buyer, bank: boolean, onSold?: () => void): Row[] {
  const { sim } = g, ride = me(sim).ride, why = noSale(sim, to), rows: Row[] = [];
  const finish = (run: () => Result) => () => { const r = run(); if (r.ok) onSold?.(); return r; };
  const row = (c: { kind: string; damage: number; paid?: number; bad?: number }, label: string, run: () => Result) => {
    const full = offerFor(c, to), got = c.paid === undefined ? full : inLimit(sim, full, costOf(c)), gain = c.paid === undefined ? '' : got > c.paid ? `${money(got - c.paid)} more than you paid` : `${money(c.paid - got)} less than you paid`;
    rows.push({ label: `${label} \u00b7 ${money(got)}`, note: why || (got < full ? `Buyers are slow today. Tomorrow it fetches ${money(full)}` : gain) || (bank ? 'Into the bank' : 'Cash'), off: !!why, run: money_(g, finish(run)) });
  };
  if (ride) row(ride, `Sell your ${carName(ride)}`, () => sellRide(g, to, bank));
  for (const c of sim.state.x.carstore.cars) row(c, `Sell the ${carName(c)} at ${sim.lotName(c.place)}`, () => sellCar(sim, to, bank, c.id));
  return rows;
}
/** The next step up, with what stands in the way. */
export function stepRow(g: Game): Row[] {
  const { sim } = g, x = of(sim), next = DEAL.levels[x.level]; if (!next) return [];
  const why = noStep(sim);
  return [{ label: x.level ? `Build it up into a ${next.name.toLowerCase()} \u00b7 ${money(next.cost)}` : `Buy this lot \u00b7 ${money(next.cost)}`, note: why || `From the bank. ${next.room} cars, and ${money(next.wash)} washed a day`, off: !!why, run: money_(g, () => step(sim)) }];
}

export function runView(g: Game): View {
  const { sim } = g, x = of(sim); if (!x.level) return { title: 'Car lot', rows: stepRow(g) };
  const L = level(sim), rows: Row[] = [
    { chips: [{ text: L.name, tone: 'you' }, { text: `${x.cars.length} of ${L.room} bays` }, { text: `Name ${x.name}` }, { text: `${Math.round(nightOdds(sim) * 100)}% risk a night`, tone: nightOdds(sim) > 0.1 ? 'bad' : 'you' }] },
    ...(x.staff.salesman ? [] : [{ tip: 'Nothing sells off the lot until you hire a salesman.' } as Row]),
    { h: 'On the lot', tone: 'goal', n: x.cars.length || 'Empty' },
    ...x.cars.map(u => ({ label: `${cap(carName(u))} \u00b7 ${money(priced(sim, u))}`, note: `${condition(u.damage)}, ${DEAL.prices[u.price].name.toLowerCase()} price${u.hold ? ', held back until fixed' : ''}${u.hot ? ', false papers' : u.paid === undefined ? '' : `, paid ${money(u.paid)}`}`, run: () => { g.hooks.carlot(`own:${u.id}`); } }) as Row),
  ];
  const ride = me(sim).ride, full = x.cars.length >= L.room;
  if (ride) rows.push({ label: `Put your ${carName(ride)} up for sale`, note: full ? 'No bay left' : 'It stands on the lot with a price on it', off: full, run: () => putUpRide(g) });
  for (const c of sim.state.x.carstore.cars) rows.push({ label: `Put up the ${carName(c)} from ${sim.lotName(c.place)}`, off: full, run: () => putUp(sim, c.id) });
  const hot = stolenOnLot(g);
  if (hot) rows.push({ label: `False papers for the ${SPECS[hot.kind].name.toLowerCase()} \u00b7 ${money(DEAL.papers)}`, note: 'Goes on the lot. It sells for more than a chop shop pays, but the police may come for it', tone: 'bad', off: full, run: money_(g, () => paperCar(g)) });
  const offers = dropOffs(sim);
  rows.push({ h: 'Brought round to sell', tone: 'you', n: offers.length || 'Nobody' }, ...offers.map(o => ({ label: `Buy the ${SPECS[o.kind as keyof typeof SPECS].name.toLowerCase()} \u00b7 ${money(asking(sim, o))}`, note: full ? 'No bay left' : `${condition(o.damage)}. Cash`, off: full || sim.state.dirty < asking(sim, o), run: money_(g, () => buyIn(sim, o.key)) }) as Row));
  rows.push({ h: 'Staff', tone: 'you' }, ...(Object.keys(DEAL.wage) as Staff[]).map(who => ({ label: x.staff[who] ? `Let the ${who} go` : `Hire ${STAFF[who][0].toLowerCase()} \u00b7 ${money(DEAL.wage[who])} a day`, note: STAFF[who][1], run: () => hire(sim, who, !x.staff[who]) }) as Row));
  rows.push({ h: 'Protection', tone: 'bad' }, ...(Object.keys(DEAL.gear) as Gear[]).map(k => ({ label: x.gear[k] ? `${GEAR[k]}: in place` : `${GEAR[k]} \u00b7 ${money(DEAL.gear[k].cost)}`, off: x.gear[k] || sim.state.dirty < DEAL.gear[k].cost, run: money_(g, () => fit(sim, k)) }) as Row));
  const left = washRoom(sim), have = sim.state.dirty + (sim.state.hand?.item === 'cash' ? sim.state.hand.n : 0), n = Math.floor(Math.min(left, have));
  rows.push({ h: 'The books', tone: 'cash', n: `${money(left)} left today` }, { label: `Wash ${money(n)} as car sales`, note: n ? 'In the bank by morning, less the cut' : left ? 'You have no cash on you' : 'Full for today', off: n < 1, run: () => wash(sim, n) });
  rows.push(...stepRow(g));
  return { title: lotName(sim), sub: 'Your car lot', tone: 'goal', rows };
}

/** A car of the player's own standing on the lot. */
export function unitView(g: Game, id: number): View {
  const { sim } = g, u = of(sim).cars.find(q => q.id === id); if (!u) return { title: 'Sold', rows: [{ p: 'It is not on the lot any more.' }] };
  return { title: cap(carName(u)), sub: lotName(sim), tone: 'goal', rows: [
    { total: money(priced(sim, u)), tone: 'bank' },
    { chips: [{ text: condition(u.damage), tone: u.damage < 0.15 ? 'you' : 'bad' }, { text: u.hot ? 'False papers' : u.paid === undefined ? 'Cost you nothing' : `Cost ${money(u.paid)}`, tone: u.hot ? 'bad' : undefined }] },
    ...(u.hot ? [] : [{ h: 'Price', tone: 'you' } as Row, { row: DEAL.prices.map((p, i) => ({ label: p.name, off: u.price === i, run: () => setPrice(sim, id, i) })) } as Row, { tip: 'A cheap car goes quickly. A dear one waits for the right buyer. Without repairs no car sells for what was paid for it.' } as Row]),
    ...(!u.hot && u.rough?.todo !== undefined && jobsLeft(u).length ? [{ p: `Still to do: ${jobsLeft(u).join(', ')}.` } as Row] : []),
    ...(u.hot || (!u.hold && u.damage < 0.02) ? [] : [{ label: u.hold ? 'Sell it as it is' : 'Hold it back until it\u2019s fixed', note: u.hold ? `The salesman is leaving it alone${of(sim).staff.mechanic ? '' : '. Nobody here is fixing it'}` : 'The salesman leaves it alone until it is fixed', run: () => holdBack(sim, id, !u.hold) } as Row]),
    { label: 'Take it off the lot and drive it', note: u.hot ? 'Not with those papers' : me(sim).ride ? 'Your car takes its bay' : 'The keys are yours', off: !!u.hot || !!g.driving, run: () => takeOutCar(g, id) },
  ] };
}

function phone(g: Game): Row[] {
  const { sim } = g, x = of(sim), rows: Row[] = [];
  if (x.level) rows.push({ h: 'Your car lot', tone: 'goal', n: `${x.cars.length} of ${level(sim).room}` }, { label: lotName(sim), note: 'Marked on your map. Run it from the office there', run: () => drop(g) });
  return rows;
}

/** Private car sales live through the social web: body shop/garage mechanics (any neutral+ trust) and trusted street/shop contacts (12+ trust). */
function privateBuyerRows(g: Game, p: Person, garage: boolean): Row[] {
  const { sim } = g;
  if (p.crew || p.job === 'gang' || p.job === 'gone') return [];
  if (garage ? p.rel < 0 : p.rel < 12) return [];
  const sell = sellRows(g, 'private', false, () => sim.feel(p, 2, garage ? 'Moved a clean car through their buyer list' : 'Sold a car privately through them'));
  if (!sell.length) return [];
  return [
    { h: 'Private car buyer', tone: 'cash' },
    { p: garage ? `${p.first} keeps a list of local cash buyers looking for clean rides.` : `${p.first} knows folks around the neighborhood looking to buy a car cash.` },
    ...sell,
  ];
}

export const dealingScreen: Screen = {
  page: { Empire: phone },
  shop: (g, b, p) => {
    if (b.faction > 0 || b.status === 'shut') return [];
    const kind = g.sim.kind(b);
    return privateBuyerRows(g, p, kind === 'garage' || kind === 'chop');
  },
  talk: (g, p) => privateBuyerRows(g, p, false),
};
