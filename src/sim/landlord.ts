import { money } from '../core/money';
import { Rng, hashSeed } from '../core/rng';
import { addressOf } from '../world/address';
import { lotOf, lotPoint, vacant } from '../world/city';
import { planOf, unitOf } from '../world/interior';
import { rundown } from '../world/rundown';
import { tenantOf } from '../world/tenants';
import { officeAt } from './council';
import { memberOf } from './crew';
import type { Feature } from './features';
import { fieldOffice } from './feds';
import { roomAt } from './hall';
import { wholesaleAt } from './wholesale';
import { hangoutAt } from './hangouts';
import { DIRT, setDirt, sharedPlaces } from './dirt';
import { LEASE } from './lease';
import { pestsAt, sendPestControl } from './pests';
import { jobAt, planRepair } from './reno';
import { isHideout, lairAt } from './rivals';
import { onClock } from './schedule';
import { estimate, fresh, labor, rentShare, soak, unlettable, wear, type Fault, type Group } from './repairs';
import type { Person, Result, Sim } from './sim';

/**
 * Being the landlord: one run-down apartment building, bought empty with clean money. Each flat is patched up (a repair is a
 * renovation job, see reno.ts), let to somebody off the street and billed each morning. Tenants who fall behind get the same
 * grace and notice the player gets on a rented place. A crew member made superintendent does the repairs, sprays and
 * notices things.
 */
export const LAND = {
  /** Price of the building in good repair, for each flat in it. Its damage comes off this, down to this part of it. */ perFlat: 1100, floor: 0.6, flats: [3, 8], offers: 3,
  /** A day's rent is this plus `rich` times the district's wealth, plus a part more for a flat done up well. */ rent: 35, rich: 20, finish: 0.25,
  /** Taken out each morning for each flat. */ upkeep: 8, insurance: 2, /** What the insurer pays when something breaks. */ claim: 220,
  /** Odds each morning, for each flat: a pipe bursts, a wrecker breaks something, a late payer skips, a grow is found. */ burst: 0.012, wreck: 0.12, late: 0.35, bust: 0.08, /** What a bust costs, out of the bank. */ fine: 600,
  /** Looking into somebody, and days before a flat has new people asking. */ check: 40, askers: 3, fresh: 2,
  /** Somebody who knows and likes the player this much needs no looking into. So does anybody, to a superintendent this good. */ known: 10, keen: 2,
};
export type Kind = 'steady' | 'late' | 'wrecker' | 'grower';
export const KINDS: Record<Kind, { weight: number; extra: number; known: string; hints: string[] }> = {
  steady: { weight: 5, extra: 0, known: 'Pays on time and keeps to themselves', hints: ['Has references, and wants to know about the neighbors', 'Has worked the same job for years', 'Asks if the pipes are sound'] },
  late: { weight: 2.5, extra: 5, known: 'Good for it, but often late', hints: ['Asks if rent can wait till payday', 'Has moved twice this year', 'Has references, mostly'] },
  wrecker: { weight: 1.5, extra: 10, known: 'Breaks things and throws parties', hints: ['Says the last landlord was crazy', 'Offers a bit over, and wants in tonight', 'Has a lot of friends'] },
  grower: { weight: 1, extra: 20, known: 'Grows weed indoors, with the wiring you give them', hints: ['Offers well over, and asks about the wiring', 'Wants no visits without a day’s notice', 'Has references, and pays in small bills'] },
};
export interface Tenancy { who: number; kind: Kind; rent: number; owed: number; since: number; /** The player knows what they are like. */ known?: boolean; /** The hour they have to be out by. */ notice?: number }
export interface Asker { who: number; kind: Kind; rent: number; hint: number; checked?: boolean }
export interface Flat { /** Patched up and fit to live in. */ fixed: boolean; /** Something has broken since. */ damaged?: boolean; tenant?: Tenancy; askers?: { day: number; list: Asker[] } }
export interface Landlord {
  /** The lot of the building, or -1. */ building: number; flats: Record<number, Flat>; super: number; insured: boolean;
  /** What came broken with it. A building bought before there was damage has none, and gains none. */ faults?: Fault[]; wrecked?: boolean;
  /** What the workers do first, who is on what, who has a tool belt, whether they may buy materials, and whether labor is hired. */
  order?: Group[]; on?: Record<number, string>; tools?: number[]; buys?: boolean; hired?: boolean;
  /** A building the player has the keys to for a look round, until this hour. */ view?: { lot: number; until: number };
}

const ok = (text: string): Result => ({ ok: true, text }), no = (text: string): Result => ({ ok: false, text });
export const landOf = (sim: Sim): Landlord => sim.state.x.landlord;
export const flatAt = (sim: Sim, place: number): Flat | undefined => sim.state.x?.landlord?.flats[place];
export const flats = (sim: Sim) => Object.keys(landOf(sim).flats).map(Number).sort((a, b) => a - b);
export const flatName = (sim: Sim, place: number) => `Flat ${unitOf(sim.city, place)!.name}`;
/** The building by its address: the shop or store on the ground floor has a name of its own. */
export const buildingName = (sim: Sim, lot: number) => addressOf(sim.city, lot).text;
/** Fit to live in, so it is not shown as run down. */
export const tidy = (sim: Sim, place: number) => !!flatAt(sim, place)?.fixed;
/** The player's to walk into: nobody lives there. */
export const emptyFlat = (sim: Sim, place: number) => { const f = flatAt(sim, place); return !!f && !f.tenant; };
/** The home of somebody who rents from the player. */
export function rentalOf(sim: Sim, who: number): number | null {
  const all = sim.state.x?.landlord?.flats; if (all) for (const k in all) if (all[k].tenant?.who === who) return Number(k);
  return null;
}

// ---------- buying ----------
const HOMES = new Set(['flat', 'studio', 'loft']);
/** The flats of a building that can be had as one, or nothing if it is not that kind of building. */
export function flatsOf(sim: Sim, lot: number): number[] {
  const l = sim.city.lots[lot];
  if (!rundown(sim.city, l) || l.biz || l.former || l.slant || lot === sim.city.home) return [];
  // Stores on the ground floor stay as they were. Anything else in the building rules it out.
  const all = [...planOf(sim.city, lot).units.values()].filter(u => u.kind !== 'lockup' && u.kind !== 'warehouse');
  if (all.some(u => !HOMES.has(u.kind) || vacant(l, u.place) || tenantOf(sim.city, u.place) || sim.bizAt(u.place) || roomAt(sim, u.place) || wholesaleAt(sim, u.place) >= 0 || officeAt(sim, u.place) !== null || hangoutAt(sim, u.place) !== null || lairAt(sim, u.place) || u.place === fieldOffice(sim))) return [];
  return all.length >= LAND.flats[0] && all.length <= LAND.flats[1] ? all.map(u => u.place) : [];
}
export function priceOf(sim: Sim, lot: number) {
  const whole = flatsOf(sim, lot).length * LAND.perFlat;
  return Math.round((Math.max(whole * LAND.floor, whole - estimate(sim, lot)) * sim.bend('property', undefined, lot)) / 100) * 100;
}
/** Hours the keys to a building on sale are lent for. */
const VIEWING = 12;
export function viewBuilding(sim: Sim, lot: number): Result {
  if (!forSale(sim).includes(lot)) return no('That one is not for sale.');
  landOf(sim).view = { lot, until: sim.now() + VIEWING }; sim.bump('viewed');
  return ok(`The keys to ${buildingName(sim, lot)} are yours until ${VIEWING} hours from now. Look in every flat, the basement and the roof.`);
}
/** Whether the player has been lent the keys to this flat. */
export const onView = (sim: Sim, place: number) => { const v = sim.state.x?.landlord?.view; return !!v && v.lot === lotOf(place) && sim.now() < v.until && unitOf(sim.city, place)?.kind !== 'lockup'; };
/** The run-down buildings on offer, nearest home first. */
export function forSale(sim: Sim): number[] {
  if (landOf(sim).building >= 0) return [];
  const home = lotPoint(sim.city.lots[sim.city.home], 0), far = (id: number) => { const q = lotPoint(sim.city.lots[id], 0); return (q.x - home.x) ** 2 + (q.z - home.z) ** 2; };
  return sim.city.lots.map(l => l.id).filter(id => rundown(sim.city, sim.city.lots[id])).sort((a, b) => far(a) - far(b)).filter(id => flatsOf(sim, id).length).slice(0, LAND.offers);
}
export function buyBuilding(sim: Sim, lot: number): Result {
  const L = landOf(sim); if (L.building >= 0) return no('One building is enough to be going on with.');
  const units = flatsOf(sim, lot); if (!units.length) return no('That one is not for sale.');
  const cost = priceOf(sim, lot); if (sim.state.bank < cost) return no(`You need ${money(cost)} in the bank.`);
  sim.state.bank -= cost; L.building = lot; L.flats = Object.fromEntries(units.map(p => [p, { fixed: false }]));
  L.faults = fresh(sim, lot); L.wrecked = true; L.buys = true; delete L.view;
  // It comes filthy, and whatever likes that is there already.
  for (const q of sharedPlaces(sim)) setDirt(sim, q, DIRT.rundown[q]);
  sim.bump('buildings'); sim.bump('paidProperty', cost);
  claim(sim);
  return ok(`Yours: ${units.length} flats at ${buildingName(sim, lot)}, with ${L.faults.length} things broken. Open the building page to see them.`);
}
export function setInsured(sim: Sim, on: boolean): Result { landOf(sim).insured = on; return ok(on ? 'Insured.' : 'Insurance dropped.'); }

// ---------- the rest of the building ----------
/** Stores and workshop space in the player's building come with it: no rent, no price and no upkeep. */
const storesIn = (sim: Sim, lot: number) => [...planOf(sim.city, lot).units.values()].filter(u => (u.kind === 'lockup' || u.kind === 'warehouse') && !vacant(sim.city.lots[lot], u.place));
export const inBuilding = (sim: Sim, place: number) => { const L = sim.state.x?.landlord; return !!L && L.building >= 0 && lotOf(place) === L.building; };
export const included = (sim: Sim, place: number) => inBuilding(sim, place) && sim.bizAt(place)?.faction === 0 && storesIn(sim, lotOf(place)).some(u => u.place === place);
/**
 * Hands over every store that nobody else has, and ends what the player was paying for one before the building was theirs.
 * One a gang or somebody else holds follows when they are gone. Does nothing the second time.
 */
function claim(sim: Sim) {
  const L = landOf(sim); if (L.building < 0) return;
  let got = 0, back = 0;
  for (const { place } of storesIn(sim, L.building)) {
    if (!sim.bizAt(place)) { if (place !== fieldOffice(sim) && !isHideout(sim, place) && sim.buyFlat(place, true).ok) got++; continue; }
    const a = sim.state.x.lease.places[place]; if (!a || sim.bizAt(place)!.faction !== 0) continue;
    if (a.rent !== undefined) back += Math.max(0, a.deposit! - a.owed);
    delete sim.state.x.lease.places[place];
  }
  sim.state.bank += back;
  if (got || back) sim.say(`The stores at ${buildingName(sim, L.building)} come with the building${back ? `. ${money(back)} of deposit is back in your bank` : ''}`, 'good');
}

// ---------- repairs ----------
export const needsRepair = (sim: Sim, place: number) => { const f = flatAt(sim, place); return !!f && (!f.fixed || !!f.damaged); };
/** A repair job finished, see reno.ts. */
export function repaired(sim: Sim, place: number) {
  const f = flatAt(sim, place); if (!f) return;
  f.fixed = true; delete f.damaged; sim.bump('repaired'); sim.say(`${flatName(sim, place)} is fit to live in`, 'good');
}

// ---------- tenants ----------
export function rentFor(sim: Sim, place: number) {
  const wealth = sim.state.wealth[sim.district(lotOf(place))], finish = sim.state.x.reno.finish[place] ?? 0;
  return Math.round(((LAND.rent + LAND.rich * wealth) * (1 + LAND.finish * finish)) / 5) * 5;
}
export const superOf = (sim: Sim): Person | undefined => { const p = sim.state.people[landOf(sim).super]; return p?.crew ? p : undefined; };
const sharp = (sim: Sim) => { const p = superOf(sim); return !!p && memberOf(sim, p).level >= LAND.keen; };
/** Whether the player knows what somebody is like without paying to find out. */
export const vouched = (sim: Sim, who: number) => { const p = sim.state.people[who]; return (p.met && p.rel >= LAND.known) || sharp(sim); };
const takenBy = (sim: Sim) => new Set(Object.values(landOf(sim).flats).flatMap(f => (f.tenant ? [f.tenant.who] : [])));
/** Who is asking after an empty flat. New faces every couple of days, with luck of their own. */
export function askers(sim: Sim, place: number): Asker[] {
  const f = flatAt(sim, place); if (!f || !f.fixed || f.damaged || f.tenant || unlettable(sim, place)) return [];
  const day = sim.state.day, taken = takenBy(sim);
  if (!f.askers || day - f.askers.day >= LAND.fresh) {
    const r = new Rng(hashSeed(`${sim.city.seed}:flat:${place}:${day}`));
    const asking = new Set(Object.values(landOf(sim).flats).flatMap(q => (q !== f ? q.askers?.list.map(a => a.who) ?? [] : [])));
    const pool = r.shuffle(sim.state.people.filter(p => p.job === 'street' && !p.crew && p.lot < 1000 && !taken.has(p.id) && !asking.has(p.id)).map(p => p.id)).slice(0, LAND.askers);
    f.askers = { day, list: pool.map(who => { const kind = r.weighted((Object.keys(KINDS) as Kind[]).map(k => [k, KINDS[k].weight] as [Kind, number])); return { who, kind, rent: rentFor(sim, place) + KINDS[kind].extra, hint: r.int(0, KINDS[kind].hints.length - 1) }; }) };
  }
  return f.askers.list.filter(a => !taken.has(a.who) && !sim.state.people[a.who].crew);
}
export function check(sim: Sim, place: number, who: number): Result {
  const a = askers(sim, place).find(q => q.who === who); if (!a) return no('They went somewhere else.');
  if (sim.state.dirty < LAND.check) return no(`You need ${money(LAND.check)} in cash.`);
  sim.state.dirty -= LAND.check; a.checked = true; sim.bump('checked');
  return ok(`${sim.state.people[who].first}: ${KINDS[a.kind].known.toLowerCase()}.`);
}
export function letTo(sim: Sim, place: number, who: number): Result {
  const a = askers(sim, place).find(q => q.who === who); if (!a) return no('They went somewhere else.');
  const f = flatAt(sim, place)!, p = sim.state.people[who];
  f.tenant = { who, kind: a.kind, rent: a.rent, owed: 0, since: sim.state.day, known: a.checked || vouched(sim, who) };
  delete f.askers; p.met = true; sim.feel(p, 4, 'You gave them a home', false); sim.bump('lettings');
  return ok(`${p.first} takes the keys. ${money(a.rent)} a day, paid each morning.`);
}
/** Days of rent owed. */
export const behind = (t: Tenancy) => t.owed / t.rent;
/** Why the player can't tell somebody to leave, or null. */
export function cantEvict(sim: Sim, place: number): string | null {
  const t = flatAt(sim, place)?.tenant; if (!t) return 'Nobody lives there.'; if (t.notice !== undefined) return 'They have their notice.';
  return behind(t) >= LEASE.grace || (t.known && t.kind !== 'steady') ? null : `No cause. They have to owe ${LEASE.grace} days, or you have to know something.`;
}
export function giveNotice(sim: Sim, place: number): Result {
  const why = cantEvict(sim, place); if (why) return no(why);
  const t = flatAt(sim, place)!.tenant!, p = sim.state.people[t.who];
  t.notice = sim.now() + LEASE.clear; sim.feel(p, -10, 'You put them out');
  return ok(`${p.first} has ${LEASE.clear} hours to be out.`);
}
/** The tenant is gone, with whatever they owed. */
function leaves(sim: Sim, place: number) {
  const f = flatAt(sim, place)!, t = f.tenant!;
  if (t.kind === 'wrecker') f.damaged = true;
  delete f.tenant; delete f.askers;
}
/** Asking for what is owed, face to face. */
export function collect(sim: Sim, place: number): Result {
  const t = flatAt(sim, place)?.tenant; if (!t || t.owed < 1) return no('Nothing is owed.');
  const p = sim.state.people[t.who];
  // Somebody who is late by habit pays up when asked. The others pay if they like the player.
  if (t.kind !== 'late' && p.rel < 5) return no(`${p.first} says next week.`);
  const paid = t.owed; t.owed = 0; sim.state.dirty += paid; sim.bump('rentIn', paid);
  return ok(`${p.first} counts out ${money(paid)} in cash.`);
}
/** What a look round turns up. */
export function lookRound(sim: Sim, place: number): Result {
  const t = flatAt(sim, place)?.tenant; if (!t) return no('Nobody lives there.');
  t.known = true; return ok(t.kind === 'grower' ? 'Lamps, tubing and a smell you know. There is a grow in the back.' : t.kind === 'wrecker' ? 'Holes in the plaster and bottles everywhere.' : t.kind === 'late' ? 'Tidy enough. A stack of unopened bills.' : 'Clean and quiet.');
}

// ---------- the superintendent ----------
export function setSuper(sim: Sim, p: Person | null): Result {
  const L = landOf(sim); if (L.building < 0) return no('You have no building.');
  L.super = p?.id ?? -1; if (!p) return ok('Nobody is looking after the building now.');
  p.post = sim.city.home; return ok(`${p.first} looks after ${buildingName(sim, L.building)}: repairs once the materials are there, pests, and an ear to the walls.`);
}

// ---------- each morning ----------
function morning(sim: Sim) {
  const L = landOf(sim), s = sim.state; if (L.building < 0) return;
  const all = flats(sim), costs = all.length * (LAND.upkeep + (L.insured ? LAND.insurance : 0));
  let income = 0; const owing: string[] = [];
  for (const place of all) {
    const f = L.flats[place], t = f.tenant, r = new Rng(hashSeed(`${sim.city.seed}:rent:${place}:${s.day}`)), name = flatName(sim, place);
    if (f.fixed && !f.damaged && (r.chance(LAND.burst) || (t?.kind === 'wrecker' && r.chance(LAND.wreck)))) {
      const pipe = !t || t.kind !== 'wrecker'; f.damaged = true; sim.bump('breakages');
      if (pipe && L.insured) s.bank += LAND.claim;
      sim.say(`${pipe ? `A pipe burst in ${name}${L.insured ? `. The insurer pays ${money(LAND.claim)}` : ''}` : `${name} has been smashed up`}. ${t ? 'Half rent until it is repaired' : 'It needs repairs'}`, 'bad');
    }
    if (!t) continue;
    const p = s.people[t.who];
    if (t.kind === 'grower' && s.day - t.since >= 4) {
      if (r.chance(LAND.bust)) { const fine = Math.min(s.bank, LAND.fine); s.bank -= fine; sim.bump('paidFines', fine); sim.crime(sim.district(L.building), 20); delete f.tenant; f.damaged = true; f.fixed = false; sim.bump('growBusts'); sim.say(`Police took a grow out of ${name}. The flat is wrecked, and the city fines you ${money(fine)}`, 'bad'); continue; }
      if (!t.known && superOf(sim) && r.chance(sharp(sim) ? 0.4 : 0.2)) { t.known = true; sim.say(`${superOf(sim)!.first} smells a grow in ${name}`, 'bad'); }
    }
    // A broken flat or a crawling one is not paid for in full.
    const due = Math.round(t.rent * (f.damaged ? 0.5 : pestsAt(sim, place) ? 0.6 : 1) * rentShare(sim, place));
    if (t.notice === undefined && !(t.kind === 'late' && r.chance(LAND.late)) && !(t.kind === 'wrecker' && r.chance(0.2))) {
      // Paying today's, and now and then catching up.
      const back = t.owed && r.chance(0.4) ? t.owed : 0; t.owed -= back; income += due + back;
    } else {
      t.owed += due; owing.push(`${p.first} (${money(t.owed)})`);
    }
  }
  wear(sim);
  s.bank += income; const paid = Math.min(s.bank, costs); s.bank -= paid; sim.bump('rentIn', income); sim.bump('paidUpkeep', paid);
  if (income) sim.say(`Rent: ${money(income)} in, ${money(paid)} upkeep${L.insured ? ' and insurance' : ''}`, 'good');
  if (owing.length) sim.say(`Behind on rent: ${owing.join(', ')}`, 'bad');
}

export const landlord = {
  fresh: (): Landlord => ({ building: -1, flats: {}, super: -1, insured: false, faults: [], buys: true }),
  ready: claim,
  flow: labor,
  day: morning,
  hour(sim) {
    const L = landOf(sim); if (L.building < 0) return;
    claim(sim); soak(sim);
    for (const place of flats(sim)) {
      const t = L.flats[place].tenant; if (!t) continue;
      const p = sim.state.people[t.who];
      if (p.crew || p.job === 'gone') leaves(sim, place);
      else if (t.notice !== undefined && sim.now() >= t.notice) { leaves(sim, place); sim.say(`${p.first} has moved out of ${flatName(sim, place)}`); }
    }
  },
  shift(sim, p) {
    const L = landOf(sim); if (L.super !== p.id || L.building < 0 || !p.crew) return false;
    if (!onClock(sim, p)) return true;
    for (const place of flats(sim)) {
      if (needsRepair(sim, place) && !jobAt(sim, place)) planRepair(sim, place);
      if (pestsAt(sim, place) && (L.flats[place].fixed)) sendPestControl(sim, p, place);
    }
    return true;
  },
} satisfies Feature<Landlord>;
