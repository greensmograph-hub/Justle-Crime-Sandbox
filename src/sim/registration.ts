/**
 * Registration, the police pound and new papers for stolen cars. A car with no registration left on the street is towed
 * in the end (game/registration.ts). City Hall registers any car but a stolen one. A few body shop and chop shop owners
 * can give a stolen one new papers, for people they trust. Every number is in REG.
 */
import { money } from '../core/money';
import { lotOf } from '../world/city';
import { hashSeed } from '../core/rng';
import { SPECS, type CarKind } from '../game/carPhysics';
import { driveFee, putAway, withRoom, carName } from './carstore';
import { CLEAN, cleanValue, valueOf } from './carworth';
import type { Feature } from './features';
import type { HotCar } from './hotcar';
import { contraband } from './laws';
import { me, type Ride } from './needs';
import type { Biz, Held, Person, Result, Sim } from './sim';

const ok = (text: string): Result => ({ ok: true, text }), no = (text: string): Result => ({ ok: false, text });
const ten = (n: number) => Math.round(n / 10) * 10;

export const REG = {
  /** City Hall's fee. */ car: 100, bike: 60,
  /** Game hours an unregistered car can stand in the street, the hour of the warning, and the odds of a tow each hour after. */ safe: 6, warn: 3, tow: 0.1,
  /** What the pound asks on top of registering, and days it holds a car. */ release: 150, days: 3,
  /** New papers: share of the car's value, the least, hours in the shop, and the trust wanted. */ share: 0.3, least: 300, hours: 24, trust: 20,
  /** Of the body and chop shop owners, the share who can do any car, and the share who can do ordinary ones. */ expert: 0.15, able: 0.35,
  /** A car worth this much in good order needs an expert. */ fine: 3400,
  /** Odds a weaker job is spotted, rolled once in each game hour an officer has a clear look, and the trust it costs. */ spot: 0.04, sore: 6,
  /** The most a car on new papers sells for above what the papers cost: under what fixing up a beater makes. */ margin: 250,
};

/** What the law knows about a car. A car with none of this is registered. */
export interface Reg {
  /** It has no registration. */ none?: boolean;
  /** It is on new papers, done by this person. `weak` ones can be spotted, once in an hour: the hour last rolled. */ fake?: { by: number; weak?: boolean; rolled?: number };
  /** Where it was left in the street, since which hour, and whether the warning has been given. */ left?: { t: number; x: number; z: number; told?: boolean };
}
/** What goes with a car when it is put away, sold on or taken out again: not where it was left. */
export const papersOf = (r?: Reg): Reg | undefined => (r?.none || r?.fake ? { ...(r.none && { none: true }), ...(r.fake && { fake: { ...r.fake } }) } : undefined);

type Kept = Omit<Ride, 'x' | 'y' | 'z' | 'yaw'>;
export interface Pounded { id: number; car: Kept; trunk: Held[]; until: number }
export interface Papers { lot: number; by: number; weak: boolean; ready: number; fee: number; car: Kept }
export interface Registration { pound: Pounded[]; jobs: Papers[]; /** People the player knows can do papers. */ known: number[]; /** By shop. */ skills?: Record<number, 1 | 2>; next: number }
export const of = (sim: Sim): Registration => sim.state.x.registration;

export const feeFor = (kind: string) => (SPECS[kind as CarKind].bike ? REG.bike : REG.car);

/** Every car of the player's that could be registered: the one they drive, those put away, and those on their lot. */
export function unregistered(sim: Sim): { key: string; kind: string; reg: Reg; car: { reg?: Reg } }[] {
  const ride = me(sim).ride;
  const all = [...(ride ? [{ key: 'ride', car: ride }] : []), ...sim.state.x.carstore.cars.map(c => ({ key: `s${c.id}`, car: c })), ...sim.state.x.dealing.cars.filter(u => !u.hot).map(c => ({ key: `u${c.id}`, car: c }))];
  return all.filter(q => q.car.reg?.none).map(q => ({ key: q.key, kind: q.car.kind, reg: q.car.reg!, car: q.car }));
}
export function register(sim: Sim, key: string): Result {
  const q = unregistered(sim).find(c => c.key === key); if (!q) return no('There is nothing to register.');
  const fee = feeFor(q.kind); if (sim.state.dirty < fee) return no(`Registering it is ${money(fee)}, in cash.`);
  sim.state.dirty -= fee; delete q.car.reg; sim.bump('registered');
  return ok(`The ${carName(q)} is registered. ${money(fee)} paid.`);
}
/** City Hall's answer about a car with a theft behind it. */
export const STOLEN = 'The clerk runs the number and shakes their head. A stolen car is never registered here.';

// ---------- the pound ----------
/** Police take the car away. Anything against the law in its trunk is gone; the rest waits with it. */
export function impoundRide(sim: Sim, trunk: Held[]): Pounded {
  const f = me(sim), { x: _x, y: _y, z: _z, yaw: _yaw, ...car } = f.ride!, x = of(sim);
  delete car.reg?.left; const q: Pounded = { id: x.next++, car, trunk: trunk.filter(h => !(h.item && contraband(sim, h.item))), until: sim.now() + REG.days * 24 };
  x.pound.push(q); f.ride = null; return q;
}
export const releaseCost = (q: Pounded) => REG.release + feeFor(q.car.kind);
/** Why the car the player has can't make way for another, or an empty string. */
const noKeys = (sim: Sim) => (me(sim).ride && !withRoom(sim).length ? 'You have nowhere to keep the car you have now.' : '');
/** The pound's days stand still while the player could not take the car away, so it is never sold out from under them. */
export const onHold = (sim: Sim) => !!noKeys(sim);
/** The car the player had goes back to a place of theirs, and this one is theirs to drive. */
function hand(sim: Sim, car: Kept, at: { x: number; z: number; yaw: number }): Result {
  const f = me(sim);
  if (f.ride) { const r = putAway(sim, withRoom(sim)[0].place, f.ride); if (!r.ok) return r; }
  f.ride = { ...car, x: at.x, z: at.z, yaw: at.yaw }; return ok('');
}
export function noRelease(sim: Sim, q: Pounded): string {
  if (!of(sim).pound.includes(q)) return 'They have sent it to the crusher.';
  // Somebody has to drive the old car away, and is paid first.
  const driver = me(sim).ride ? driveFee(sim) : 0;
  return noKeys(sim) || (sim.state.dirty < releaseCost(q) + driver ? `Getting it back is ${money(releaseCost(q))}${driver ? `, and ${money(driver)} to have your other car driven home` : ''}, in cash.` : '');
}
/** Pays the pound and the registration. `at` is where it is brought out to. */
export function release(sim: Sim, id: number, at: { x: number; z: number; yaw: number }): Result {
  const x = of(sim), q = x.pound.find(c => c.id === id); if (!q) return no('They have sent it to the crusher.');
  const why = noRelease(sim, q); if (why) return no(why);
  const cost = releaseCost(q), car = { ...q.car, reg: papersOf({ fake: q.car.reg?.fake }) };
  const r = hand(sim, car, at); if (!r.ok) return r;
  sim.state.dirty -= cost; x.pound = x.pound.filter(c => c !== q); sim.state.trunk.push(...q.trunk);
  return ok(`${money(cost)} paid. Your ${carName(car)} is registered and outside.`);
}

// ---------- new papers ----------
/**
 * How good each body and chop shop is at papers: 2 does anything, 1 ordinary cars, 0 none. Dealt out once, among the
 * shops that are somebody else's, so there is always an expert to be found.
 */
function ready(sim: Sim) {
  const x = of(sim); if (x.skills) return;
  // Those in town come first, so the expert is not a drive out to the county.
  const rank = (lot: number) => hashSeed(`${sim.state.seed}/papers/${lot}`) + (sim.city.corners[sim.city.lots[lotOf(lot)].corner].roads ? 2 ** 32 : 0), shops = sim.state.biz.filter(b => b.faction === -1 && ['garage', 'chop'].includes(sim.kind(b))).map(b => b.lot).sort((a, b) => rank(a) - rank(b));
  const experts = Math.max(1, Math.round(shops.length * REG.expert)), able = Math.max(1, Math.round(shops.length * REG.able));
  x.skills = Object.fromEntries(shops.slice(0, experts + able).map((lot, i) => [lot, i < experts ? 2 : 1]));
}
export function skillOf(sim: Sim, p: Person): number { return sim.bizAt(p.lot)?.owner === p.id ? of(sim).skills?.[p.lot] ?? 0 : 0; }
/** A body shop or chop shop that is somebody else's, with its owner behind the counter. */
export const contactAt = (sim: Sim, b: Biz): Person | undefined => (b.faction === -1 && b.status !== 'shut' && ['garage', 'chop'].includes(sim.kind(b)) ? sim.state.people[b.owner] : undefined);
export const knows = (sim: Sim, p: Person) => of(sim).known.includes(p.id) && skillOf(sim, p) > 0;
const learn = (sim: Sim, p: Person) => { const k = of(sim).known; if (!k.includes(p.id)) k.push(p.id); };
/** Asking round. Somebody who can says so; somebody who can't, and likes the player, names one who can. */
export function ask(sim: Sim, b: Biz): Result {
  const p = contactAt(sim, b); if (!p) return no('Nobody here to ask.');
  const skill = skillOf(sim, p);
  if (skill) { learn(sim, p); return ok(`"Papers? ${skill === 2 ? 'I can make anything look born legal.' : 'Plain cars, yes. Nothing fancy.'} For people I trust."`); }
  if (p.rel < 0) return no('"I fix cars. Ask somebody who likes you."');
  const other = sim.state.biz.map(q => ({ q, who: contactAt(sim, q) })).filter(c => c.who && skillOf(sim, c.who) && !of(sim).known.includes(c.who.id)).sort((a, c) => skillOf(sim, c.who!) - skillOf(sim, a.who!) || a.q.lot - c.q.lot)[0];
  if (!other) return no('"Not my line, and I have nobody new to send you to."');
  learn(sim, other.who!); return ok(`"Not me. ${other.who!.first} at ${sim.lotName(other.q.lot)} does that sort of thing, so I hear."`);
}
export const papersFee = (kind: string, damage: number) => Math.max(REG.least, ten(valueOf(kind, damage) * REG.share));
export const jobAt = (sim: Sim, lot: number) => of(sim).jobs.find(j => j.lot === lot);
type Stolen = { kind: string; color: number; damage: number; harm?: Ride['harm']; hot?: HotCar; mark?: { gang?: unknown; tracker?: string } };
/** Why they won't do this car, in their own words, or an empty string. */
export function noPapers(sim: Sim, b: Biz, car: Stolen): string {
  const p = contactAt(sim, b); if (!p || !knows(sim, p)) return 'Nobody here does that.';
  if (p.rel < REG.trust) return `"I don't know you well enough to put my name near a car like that. Come back when I do."`;
  if (!(car.kind in CLEAN)) return '"There is no paper on earth that makes that one yours."';
  if (car.mark?.gang) return '"I know whose that is. So does everybody. No."';
  if (car.mark?.tracker === 'live') return '"Something in that is still calling home. Get it out first."';
  if (cleanValue(car.kind) >= REG.fine && skillOf(sim, p) < 2) return '"That is too fine a car for my paper. It takes a real artist."';
  if (jobAt(sim, b.lot)) return '"One at a time. I have yours in the back."';
  const fee = papersFee(car.kind, car.damage); return sim.state.dirty < fee ? `"${money(fee)}, cash, up front."` : '';
}
/** Takes the car in. The caller takes it off the street. */
export function startPapers(sim: Sim, b: Biz, car: Stolen): Result {
  const why = noPapers(sim, b, car); if (why) return no(why);
  const p = contactAt(sim, b)!, fee = papersFee(car.kind, car.damage); sim.state.dirty -= fee;
  of(sim).jobs.push({ lot: b.lot, by: p.id, weak: skillOf(sim, p) < 2, ready: sim.now() + REG.hours, fee, car: { kind: car.kind, color: car.color, damage: car.damage, harm: car.harm && structuredClone(car.harm) } });
  return ok('"Leave it with me. Come back this time tomorrow."');
}
export function noCollect(sim: Sim, lot: number): string {
  const j = jobAt(sim, lot); if (!j) return 'There is nothing of yours here.';
  return j.ready > sim.now() ? 'It is not ready yet.' : noKeys(sim);
}
export function collectPapers(sim: Sim, lot: number, at: { x: number; z: number; yaw: number }): Result {
  const why = noCollect(sim, lot); if (why) return no(why);
  const x = of(sim), j = jobAt(sim, lot)!;
  // Held to the fee plus a little by what was "paid" for it, so stealing for resale never beats fixing up beaters.
  const r = hand(sim, { ...j.car, paid: j.fee, bad: j.car.damage, reg: { fake: { by: j.by, ...(j.weak && { weak: true }) } } }, at); if (!r.ok) return r;
  x.jobs = x.jobs.filter(q => q !== j); sim.bump('repapered');
  return ok(`New plates, new papers. The ${carName(j.car)} is yours, as far as anybody can tell.`);
}

/** The pound does not wait for ever. */
function hour(sim: Sim) {
  const x = of(sim);
  if (onHold(sim)) for (const q of x.pound) q.until++;
  for (const q of x.pound.filter(c => c.until <= sim.now())) sim.say(`The police have sold off your ${carName(q.car)}`, 'bad');
  x.pound = x.pound.filter(c => c.until > sim.now());
}
export const registration = { fresh: (): Registration => ({ pound: [], jobs: [], known: [], next: 1 }), ready, hour } satisfies Feature<Registration>;
