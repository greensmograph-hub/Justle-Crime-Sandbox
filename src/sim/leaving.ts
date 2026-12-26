import { money } from '../core/money';
import type { Rng } from '../core/rng';
import { addWay, endRun, endingsOpen, openEndings, recordRun } from './endings';
import type { Feature } from './features';
import { handlerPaid } from './airport';
import { cousin } from './story';
import type { Result, Sim } from './sim';
import type { WayChoice } from './war';

/**
 * Leaving the country. Pick a way out, pay whoever takes you, get papers made, choose who comes and how much cash, then
 * set out. The last stretch is on foot past the people watching (`Walk`), and getting through it ends the game.
 */
export type Route = 'ticket' | 'jet' | 'ship';
export interface RouteSpec { name: string; who: string; where: string; price: number; papers: number; seats: number; carry: number; note: string; gone: string }
export const ROUTES: Record<Route, RouteSpec> = {
  ticket: { name: 'A commuter flight', who: 'the ticket clerk', where: 'the county airfield', price: 900, papers: 1500, seats: 1, carry: 5000, note: '1 more seat, little cash', gone: 'The commuter flight lifted off at dusk with you in seat 9C, holding a stranger\'s passport.' },
  jet: { name: 'A private jet', who: 'the pilot', where: 'the private hangar', price: 7000, papers: 1500, seats: 2, carry: 50000, note: '2 seats, asks least', gone: 'The jet was wheels up before anyone thought to ask the tower who was on it.' },
  ship: { name: 'A berth on a freighter', who: 'the ship\'s captain', where: 'the end of the pier', price: 3000, papers: 1000, seats: 4, carry: 200000, note: '4 seats, most cash', gone: 'The freighter cleared the breakwater at midnight, and the city sank behind the rail one light at a time.' },
};
export const LEAVE = {
  /** Papers for each person who comes. */ mate: 800, /** Hours to make papers. */ papers: 10, /** Hours the way stays open once you have set out. */ road: 12,
  /** The last stretch: seconds of walking to get there. */ walk: 9,
};
export interface LeaveState {
  route: Route | null; /** Passage is paid. */ paid: boolean; /** The hour the papers are ready. 0 until they are ordered. */ papers: number;
  /** Who is coming, by id. */ party: number[]; /** The share of the cash in hand that goes, as far as the route allows. */ share: number;
  /** On the way there now. */ out: boolean; /** The street has been told of it, see game/leaving.ts. */ told: boolean;
}
const ok = (text: string): Result => ({ ok: true, text }), no = (text: string): Result => ({ ok: false, text });
const of = (sim: Sim): LeaveState => sim.state.x.leaving;
const fresh = (): LeaveState => ({ route: null, paid: false, papers: 0, party: [], share: 1, out: false, told: false });

export const routesOpen = (sim: Sim): Route[] => (sim.city.country?.airport ? ['ticket', 'jet', 'ship'] : ['ship']);
/** The plan, while there is one that can still be carried out. */
export const planOf = (sim: Sim) => (of(sim).route && endingsOpen(sim) ? of(sim) : null);
/** Who is coming and still on the payroll. */
export const party = (sim: Sim) => of(sim).party.filter(id => sim.state.people[id]?.crew);
export const carried = (sim: Sim) => { const x = of(sim); return x.route ? Math.min(ROUTES[x.route].carry, Math.floor(sim.state.dirty * x.share)) : 0; };
export const papersReady = (sim: Sim) => !!of(sim).papers && sim.now() >= of(sim).papers;
export function pick(sim: Sim, route: Route): Result {
  const x = of(sim); if (x.paid || x.papers) return no('Money has already changed hands.'); if (!routesOpen(sim).includes(route)) return no('There is no airfield near this city.');
  x.route = route; x.party = []; return ok(`${ROUTES[route].name}, from ${ROUTES[route].where}. Pay for it, and get papers made.`);
}
function pay(sim: Sim, n: number): boolean { if (sim.state.dirty < n) return false; sim.state.dirty -= n; return true; }
export function payPassage(sim: Sim): Result {
  const x = of(sim); if (!x.route || x.paid) return no('Nothing to pay.'); const r = ROUTES[x.route];
  if (!pay(sim, r.price)) return no(`You need ${money(r.price)} in cash.`); x.paid = true; return ok(`Word goes to ${r.who}. They will wait, but not for long.`);
}
export const papersPrice = (sim: Sim) => { const x = of(sim); return x.route ? ROUTES[x.route].papers + party(sim).length * LEAVE.mate : 0; };
export function orderPapers(sim: Sim): Result {
  const x = of(sim); if (!x.route || x.papers) return no('They are being made already.'); const n = papersPrice(sim);
  if (!pay(sim, n)) return no(`You need ${money(n)} in cash.`); x.papers = sim.now() + LEAVE.papers; return ok(`A forger takes ${money(n)} and your photograph. ${LEAVE.papers} hours.`);
}
/** Takes somebody along, or leaves them. Once papers are ordered a late name costs its own, and nothing comes back. */
export function invite(sim: Sim, id: number): Result {
  const x = of(sim), p = sim.state.people[id]; if (!x.route || !p?.crew) return no('They are not yours to take.');
  if (x.party.includes(id)) { x.party = x.party.filter(q => q !== id); return ok(`${p.first} stays.`); }
  if (party(sim).length >= ROUTES[x.route].seats) return no('There is no seat left.');
  if (x.papers && !pay(sim, LEAVE.mate)) return no(`Papers for ${p.first} are ${money(LEAVE.mate)}.`);
  x.party = [...party(sim), id]; return ok(`"You don't have to ask twice." ${p.first} is coming.`);
}
export function nextShare(sim: Sim): Result { const x = of(sim); x.share = x.share === 1 ? 0.5 : x.share === 0.5 ? 0.25 : 1; return ok(`${money(carried(sim))} goes in the bag.`); }
export const notReady = (sim: Sim) => { const x = of(sim); return !x.paid ? 'Pay for the passage first' : !x.papers ? 'Order papers first' : !papersReady(sim) ? `Papers in ${Math.ceil(x.papers - sim.now())}h` : null; };
export function setOut(sim: Sim): Result {
  const x = of(sim); if (!x.route || notReady(sim)) return no(`${notReady(sim) ?? 'Pick a way out first'}.`);
  x.out = true; x.told = false; sim.bump('leaveSetOut'); openEndings(sim, 'You are on your way out', LEAVE.road); return ok(`Get to ${ROUTES[x.route].where}. Somebody will be watching.`);
}
/** Stopped at the last moment. The passage is lost and the papers are still good. */
export function caught(sim: Sim) { const x = of(sim); x.out = false; x.paid = false; sim.bump('leaveCaught'); }
export function callOff(sim: Sim): Result { Object.assign(of(sim), fresh()); return ok('You stay, for now. What you paid is gone.'); }

/** Aboard and away. The game is over. */
export function depart(sim: Sim): Result {
  const x = of(sim), route = x.route; if (!route || !x.out) return no('You have not set out.');
  const r = ROUTES[route], took = party(sim), cash = carried(sim), kin = cousin(sim);
  const rec = recordRun(sim, { way: 'abroad', title: 'You got out', text: r.gone, took });
  rec.money.carried = cash; rec.money.stranded = Math.round(sim.state.dirty - cash + sim.state.bank);
  if (kin && !took.includes(kin.id)) rec.behind.push(`${sim.name(kin)}, your cousin`);
  rec.behind.push(...rec.raised.filter(c => c.standing === 'with').map(c => c.name));
  x.out = false; endRun(sim, rec); return ok(r.gone);
}

/** The plan as a list of steps, for under "Leave the country" on the phone. */
function steps(sim: Sim): WayChoice[] {
  const x = of(sim);
  const act = (label: string, note: string, take: (s: Sim) => Result, off = false): WayChoice => ({ label, note, off, take });
  if (!x.route) return routesOpen(sim).map(k => { const r = ROUTES[k]; return act(r.name, `${money(r.price)} and ${money(r.papers)} papers · ${r.note}`, s => pick(s, k)); });
  const r = ROUTES[x.route];
  if (x.out) return [act(`Get to ${r.where}`, 'It is marked on your map. Lose any police before you board', () => ok(`${r.who[0].toUpperCase()}${r.who.slice(1)} is waiting.`)), act('Call it off', 'What you paid is gone', callOff)];
  const why = notReady(sim), n = party(sim).length;
  return [
    act(x.paid ? `${r.name}: paid` : `Pay ${r.who} ${money(r.price)}`, `From ${r.where}`, payPassage, x.paid || sim.state.dirty < r.price),
    act(x.papers ? (papersReady(sim) ? 'Papers: in your pocket' : 'Papers: being made') : `Order papers, ${money(papersPrice(sim))}`, x.papers ? (why ?? 'Ready') : `Yours and ${n} more · ${LEAVE.papers} hours`, orderPapers, !!x.papers || sim.state.dirty < papersPrice(sim)),
    ...sim.crew().map(p => { const on = x.party.includes(p.id); return act(on ? `✓ ${sim.name(p)} is coming` : `Bring ${sim.name(p)}`, on ? 'Choose again to leave them behind' : x.papers ? `${money(LEAVE.mate)} for late papers` : `${n} of ${r.seats} seats taken`, s => invite(s, p.id), !on && n >= r.seats); }),
    act(`Cash in the bag: ${money(carried(sim))}`, `Up to ${money(r.carry)} this way. The bank and everything else stays. Choose to change`, nextShare),
    act('Set out', why ?? 'No coming back once you board', setOut, !!why),
    ...(x.paid || x.papers ? [act('Call it off', 'What you paid is gone', callOff)] : [act('Another way', 'Nothing paid yet', s => { of(s).route = null; return ok('Choose again.'); })]),
  ];
}

/**
 * The last stretch: walk while they look away and stand like anybody else while they look. Plain numbers, so it can be
 * tested. `hard` is 1 for a quiet night.
 */
export class Walk {
  /** How far along, and how sure they are of you, each from 0 to 1. */ at = 0; seen = 0;
  look: 'away' | 'turning' | 'watching' = 'away'; private left = 1.6; private idle = 0;
  constructor(private rng: Rng, readonly hard: number) {}
  step(dt: number, walking: boolean): 'won' | 'lost' | null {
    if ((this.left -= dt) <= 0) {
      this.look = this.look === 'away' ? 'turning' : this.look === 'turning' ? 'watching' : 'away';
      this.left = this.look === 'turning' ? 0.55 / Math.sqrt(this.hard) : this.look === 'watching' ? this.rng.range(0.8, 1.6) * this.hard : this.rng.range(1.3, 2.8) / this.hard;
    }
    this.idle = walking ? 0 : this.idle + dt;
    if (walking) this.at += dt / LEAVE.walk;
    if (this.look === 'watching' && walking) this.seen += dt * 1.5 * this.hard;
    // Hanging about too long draws the eye too.
    else if (this.idle > 3.5) this.seen += dt * 0.12;
    else this.seen = Math.max(0, this.seen - dt * 0.04);
    return this.seen >= 1 ? 'lost' : this.at >= 1 ? 'won' : null;
  }
}
/** A heavier federal file and more company make it harder, and a paid baggage handler makes the airfield easier. */
export const hardness = (sim: Sim) => 1 + (Math.min(100, sim.state.x.feds.file) / 100) * 0.3 + party(sim).length * 0.07 - (of(sim).route !== 'ship' && handlerPaid(sim) ? 0.25 : 0);

export const leaving = {
  fresh,
  ready() { addWay({ label: 'Leave the country', note: 'Get out for good, before they can stop you. It ends the game', take: () => no('Choose a way out below.'), choices: steps }); },
  hour(sim) { const x = of(sim); if (x.out && !endingsOpen(sim)) { x.out = false; x.paid = false; sim.say('You were too slow. Your way out has gone without you', 'bad'); } },
} satisfies Feature<LeaveState>;
