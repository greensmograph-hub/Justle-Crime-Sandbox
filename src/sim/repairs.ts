import { money } from '../core/money';
import { Rng, hashSeed } from '../core/rng';
import { apartments, damageOf, type Area, type FaultKind, type Wrong } from '../world/damage';
import { lotOf, onLot } from '../world/city';
import { levelAt, unitOf } from '../world/interior';
import { ITEMS, ITEM_KEYS, type Item } from './data';
import { DIRT, cleanFloor, cleanRate, dirtAt, setDirt, sharedPlaces } from './dirt';
import { pestsAt, sendPestControl } from './pests';
import { memberOf } from './crew';
import { flatName, flats, landOf, needsRepair, superOf } from './landlord';
import { REPAIR, advance, jobAt, needsFor, planRepair, stepHours, supply } from './reno';
import { working } from './schedule';
import type { Person, Result, Sim } from './sim';

/**
 * Damage in the player's apartment building, and the people who put it right. A fault is fixed by the player in a mini-game
 * (src/ui/handy.ts), by the player's operators and superintendent one job at a time, or by hired labor for a fee. A good
 * repair lasts. The walls and floor of a run-down flat are still a renovation job (reno.ts), and take their turn in the
 * same queue.
 */
export interface Fault extends Wrong {
  /** How far a worker has got, 0 to 1. */ done: number; /** Materials are in. */ paid?: boolean;
  /** Put right on this day, and how well, 0 to 1. */ fixed?: { day: number; quality: number };
}
export type Group = 'water' | 'power' | 'doors' | 'windows' | 'walls';
export const GROUPS: Record<Group, string> = { water: 'Water', power: 'Power and heat', doors: 'Doors', windows: 'Windows', walls: 'Walls and the rest' };
export const ORDER: Group[] = ['water', 'power', 'doors', 'windows', 'walls'];
export interface Spec { name: string; group: Group; needs: Partial<Record<Item, number>>; /** Hours of one ordinary worker. */ hours: number; /** What hired labor asks. */ fee: number }
export const FAULTS: Record<FaultKind, Spec> = {
  flood: { name: 'Flooded basement', group: 'water', needs: { pipes: 2 }, hours: 7, fee: 150 },
  leak: { name: 'Leaking roof', group: 'water', needs: { sheet: 2 }, hours: 6, fee: 140 },
  fuses: { name: 'Blown fuse box', group: 'power', needs: { pipes: 1 }, hours: 5, fee: 130 },
  boiler: { name: 'Dead boiler', group: 'power', needs: { pipes: 3 }, hours: 8, fee: 180 },
  door: { name: 'Broken door', group: 'doors', needs: { lumber: 2 }, hours: 4, fee: 60 },
  windows: { name: 'Boarded windows', group: 'windows', needs: { lumber: 1 }, hours: 3, fee: 50 },
  holes: { name: 'Holes in the walls', group: 'walls', needs: { bricks: 2 }, hours: 4, fee: 55 },
  stairs: { name: 'Broken stair treads', group: 'walls', needs: { lumber: 2 }, hours: 5, fee: 70 },
  vent: { name: 'Toppled roof vent', group: 'walls', needs: { sheet: 1 }, hours: 3, fee: 60 },
  storage: { name: 'Smashed storage cages', group: 'walls', needs: { lumber: 1, sheet: 1 }, hours: 4, fee: 60 },
};
export const FIX = {
  /** Part of what a day's rent is still paid while this is broken: a whole building, one flat, the top floor. */
  rent: { boiler: 0.75, fuses: 0.7, common: 0.95, flat: 0.85, leak: 0.75 },
  /** Days a repair holds for sure, and what a perfect one adds. After that it may give out again, at these odds each morning. */ holds: 12, lasts: 75, again: 0.05,
  /** How well hired labor works. */ hired: 0.65, /** What materials cost when there are none on the racks, against their list price. */ markup: 1.5,
  /** A tool belt, and what it adds to a worker's speed and care. */ tools: 150, quick: 0.3, care: 0.15,
  /** A leak that reaches a top floor flat, each morning. */ drip: 0.04,
  /** Part of the rent still paid with the halls or basement filthy, and with rats or roaches in them. */ filthy: 0.9, crawling: 0.9,
};

const ok = (text: string): Result => ({ ok: true, text }), no = (text: string): Result => ({ ok: false, text });
export const idOf = (w: Wrong) => `${w.area}:${w.kind}`;
/** Everything wrong that has not been put right. */
export const broken = (sim: Sim): Fault[] => (landOf(sim)?.faults ?? []).filter(f => !f.fixed);
export const faultBy = (sim: Sim, id: string) => (landOf(sim)?.faults ?? []).find(f => idOf(f) === id);
export const faultsIn = (sim: Sim, area: Area) => broken(sim).filter(f => f.area === area);
const down = (sim: Sim, kind: FaultKind, area?: Area) => broken(sim).some(f => f.kind === kind && (area === undefined || f.area === area));
/** How a finished repair looks. By hand, three or more slips make a bad one. Hired labor does a fair job. */
export type Grade = 'clean' | 'fair' | 'bad';
export const gradeOf = (quality: number): Grade => (quality >= 0.85 ? 'clean' : quality >= FIX.hired - 1e-9 ? 'fair' : 'bad');
/**
 * What is broken or has been put right in a building, for drawing and hearing it: the player's own as it stands, any
 * other apartment house as it was left. Null for other buildings, and for one bought before there was damage, which looks
 * as it always did.
 */
export function hurtIn(sim: Sim, lot: number): (Wrong & { done: number; quality?: number })[] | null {
  const L = landOf(sim);
  if (L?.building === lot) return L.wrecked ? (L.faults ?? []).map(f => (f.fixed ? { area: f.area, kind: f.kind, done: 1, quality: f.fixed.quality } : f)) : null;
  return apartments(sim.city, lot).length ? damageOf(sim.city, lot).map(w => ({ ...w, done: 0 })) : null;
}
/** Changes with anything that is drawn: what is broken, and the flood going down in steps. */
export const hurtKey = (sim: Sim, lot: number) => (landOf(sim)?.building === lot ? (landOf(sim).faults ?? []).map(f => (f.fixed ? `${idOf(f)}=${gradeOf(f.fixed.quality)}` : f.kind === 'flood' ? `${idOf(f)}${Math.floor(f.done * 4)}` : idOf(f))).join() : '');
export const faultName = (w: Wrong) => (w.kind === 'door' ? (w.area === 'common' ? 'Broken front door' : w.area === 'roof' ? 'Broken roof door' : 'Broken flat door') : FAULTS[w.kind].name);
export const areaName = (sim: Sim, area: Area) => (typeof area === 'number' ? flatName(sim, area) : area === 'common' ? 'Halls and front door' : area === 'basement' ? 'Basement' : 'Roof');
const topFloor = (sim: Sim, place: number) => unitOf(sim.city, place)?.level === sim.city.lots[lotOf(place)].floors - 1;

/** The damage a building comes with. */
export const fresh = (sim: Sim, lot: number): Fault[] => damageOf(sim.city, lot).map(w => ({ ...w, done: 0 }));
/** What it would cost to put a building right, in materials and a little labor. The price comes down by this much. */
export function estimate(sim: Sim, lot: number): number {
  return damageOf(sim.city, lot).reduce((n, w) => n + listPrice(FAULTS[w.kind].needs) * FIX.markup + FAULTS[w.kind].fee * 1.2, 0);
}
const listPrice = (g: Partial<Record<Item, number>>) => ITEM_KEYS.reduce((n, k) => n + (g[k] ?? 0) * ITEMS[k].price, 0);

// ---------- what it does ----------
/** Part of a day's rent that a flat still pays, with everything that is wrong around it. */
export function rentShare(sim: Sim, place: number): number {
  let n = 1;
  if (down(sim, 'boiler')) n *= FIX.rent.boiler;
  if (down(sim, 'fuses')) n *= FIX.rent.fuses;
  if (down(sim, 'leak') && topFloor(sim, place)) n *= FIX.rent.leak;
  const shared = sharedPlaces(sim);
  if (shared.some(p => dirtAt(sim, p) >= DIRT.filthy)) n *= FIX.filthy;
  if (shared.some(p => pestsAt(sim, p))) n *= FIX.crawling;
  for (const f of broken(sim)) {
    if (f.area === place) n *= FIX.rent.flat;
    else if (typeof f.area !== 'number' && f.kind !== 'boiler' && f.kind !== 'fuses' && f.kind !== 'leak') n *= FIX.rent.common;
  }
  return n;
}
/** Why nobody would take a flat, or null. */
export function unlettable(sim: Sim, place: number): string | null {
  if (down(sim, 'door', place)) return 'Its door is broken. Nobody will take it.';
  if (down(sim, 'fuses')) return 'There is no power in the building. Nobody will move in.';
  return null;
}

// ---------- materials and money ----------
const home = (sim: Sim) => sim.bizAt(sim.city.home)!.store;
/** What is wanted beyond what the player carries and has on the racks at home, and what that would cost. */
export function shortfall(sim: Sim, id: string) {
  const f = faultBy(sim, id)!, need: Partial<Record<Item, number>> = {}; let cost = 0;
  if (!f.paid) for (const k of ITEM_KEYS) { const n = (FAULTS[f.kind].needs[k] ?? 0) - sim.carrying(k) - Math.floor(home(sim)[k]); if (n > 0) { need[k] = n; cost += Math.round(n * ITEMS[k].price * FIX.markup); } }
  return { need, cost };
}
const funds = (sim: Sim) => sim.state.bank + sim.state.dirty;
/** From the bank, and the rest in cash. */
function pay(sim: Sim, cost: number) { const b = Math.min(cost, sim.state.bank); sim.state.bank -= b; sim.state.dirty -= cost - b; sim.bump('paidSupplies', cost); }
/** Takes a fault's materials from the player's hands and racks, and buys what is missing. False if it can't be had. */
export function gather(sim: Sim, id: string): boolean {
  const f = faultBy(sim, id)!; if (f.paid) return true;
  const { cost } = shortfall(sim, id); if (cost > funds(sim) || (cost && !landOf(sim).buys)) return false;
  for (const k of ITEM_KEYS) {
    let n = FAULTS[f.kind].needs[k] ?? 0; if (!n) continue;
    const held = Math.min(n, sim.carrying(k)); if (held) sim.spend(k, held); n -= held;
    const rack = Math.min(n, Math.floor(home(sim)[k])); home(sim)[k] -= rack;
  }
  if (cost) pay(sim, cost); f.paid = true; return true;
}

// ---------- putting it right ----------
function fix(sim: Sim, f: Fault, quality: number) {
  f.fixed = { day: sim.state.day, quality }; f.done = 1; delete f.paid; sim.bump('faultsFixed');
  sim.say(`${areaName(sim, f.area)}: ${faultName(f).toLowerCase()} put right`, 'good');
  if (!broken(sim).length && !flats(sim).some(p => needsRepair(sim, p))) { sim.bump('wholeBuilding'); sim.say('Nothing left broken in the building', 'good'); }
}
export function cantMend(sim: Sim, id: string): string | null {
  const f = faultBy(sim, id); if (!f || f.fixed) return 'Nothing to repair there.';
  const { need, cost } = shortfall(sim, id);
  if (cost && (!landOf(sim).buys || cost > funds(sim))) return `It takes ${ITEM_KEYS.filter(k => need[k]).map(k => `${need[k]} ${ITEMS[k].name.toLowerCase()}`).join(' and ')} more.`;
  return null;
}
/** The player finished the repair game. `score` is how well it went, 0 to 1. */
export function mend(sim: Sim, id: string, score: number): Result {
  const why = cantMend(sim, id); if (why) return no(why);
  gather(sim, id); const f = faultBy(sim, id)!; sim.bump('mendedByHand'); fix(sim, f, 0.4 + 0.6 * score);
  const days = Math.round(FIX.holds + FIX.lasts * f.fixed!.quality);
  return ok(`${faultName(f)} fixed. Work like that holds for ${days} days or more.`);
}
/** A try that went wrong spoils a little material, never the building. */
export function botched(sim: Sim, id: string): Result {
  const f = faultBy(sim, id); if (!f || f.fixed) return no('Nothing to repair there.');
  const k = ITEM_KEYS.find(q => FAULTS[f.kind].needs[q])!; sim.bump('botched');
  if (sim.carrying(k)) sim.spend(k, 1); else if (home(sim)[k] >= 1) home(sim)[k] -= 1; else if (!f.paid) pay(sim, Math.min(funds(sim), ITEMS[k].price));
  return no(`That went wrong, and some ${ITEMS[k].name.toLowerCase()} is spoiled. Try again.`);
}

// ---------- who does it ----------
/** The building's own people: operators posted to it, and the superintendent. */
export function hands(sim: Sim): Person[] {
  const L = landOf(sim); if (!L || L.building < 0) return [];
  const boss = superOf(sim), all = sim.state.people.filter(p => p.crew === 'operator' && p.post === L.building && p !== boss);
  return boss ? [boss, ...all] : all;
}
export const hasTools = (sim: Sim, p: Person) => !!landOf(sim).tools?.includes(p.id);
export const speedOf = (sim: Sim, p: Person) => 0.6 + 0.15 * (memberOf(sim, p).level - 1) + (hasTools(sim, p) ? FIX.quick : 0);
export const qualityOf = (sim: Sim, p: Person) => Math.min(0.95, 0.3 + 0.12 * (memberOf(sim, p).level - 1) + 0.05 * (memberOf(sim, p).skills.careful ?? 0) + (hasTools(sim, p) ? FIX.care : 0));
export function assignHand(sim: Sim, p: Person, on: boolean): Result {
  const L = landOf(sim); if (L.building < 0) return no('You have no building.');
  if (!on) { p.crew = 'idle'; p.post = sim.city.home; delete L.on?.[p.id]; return ok(`${p.first} is off the building.`); }
  if (L.super === p.id) return no(`${p.first} is the superintendent, and does repairs already.`);
  sim.assign(p, 'operator', L.building); return ok(`${p.first} is on the building's repairs.`);
}
export function buyTools(sim: Sim, p: Person): Result {
  if (hasTools(sim, p)) return no(`${p.first} has a set already.`); if (sim.state.dirty < FIX.tools) return no(`You need ${money(FIX.tools)} in cash.`);
  sim.state.dirty -= FIX.tools; (landOf(sim).tools ??= []).push(p.id); return ok(`${p.first} straps on a tool belt.`);
}

/** A piece of work: a fault by its id, or a flat's walls and floor as `walls:` and its place. */
export interface Work { key: string; area: Area; group: Group }
export const wallsKey = (place: number) => `walls:${place}`;
/** Everything waiting, in the order the player chose. */
export function queue(sim: Sim): Work[] {
  const L = landOf(sim); if (!L || L.building < 0) return [];
  const order = L.order ?? ORDER, rank = (a: Area) => (a === 'basement' ? 0 : a === 'roof' ? 1 : a === 'common' ? 2 : 3);
  const all: Work[] = [...broken(sim).map(f => ({ key: idOf(f), area: f.area, group: FAULTS[f.kind].group })), ...flats(sim).filter(p => needsRepair(sim, p)).map(p => ({ key: wallsKey(p), area: p as Area, group: 'walls' as Group }))];
  return all.sort((a, b) => order.indexOf(a.group) - order.indexOf(b.group) || rank(a.area) - rank(b.area) || Number(a.key.startsWith('walls:')) - Number(b.key.startsWith('walls:')));
}
/** Moves a kind of work to the front. */
export function first(sim: Sim, g: Group): Result {
  const L = landOf(sim); L.order = [g, ...(L.order ?? ORDER).filter(q => q !== g)]; L.on = {};
  return ok(`${GROUPS[g]} first.`);
}
const HIRED = -1;
/** Gives everybody at work a job, and keeps them on it until it is done. Returns who is on what. */
export function assignments(sim: Sim): Record<number, string> {
  const L = landOf(sim); if (!L || L.building < 0) return {};
  const on = (L.on ??= {}), waiting = queue(sim), live = new Set(waiting.map(w => w.key)), team = hands(sim).filter(p => working(sim, p)).map(p => p.id);
  if (L.hired && !hands(sim).length) team.push(HIRED);
  for (const k of Object.keys(on)) if (!team.includes(+k) || !live.has(on[+k]) || !canStart(sim, waiting.find(w => w.key === on[+k])!)) delete on[+k];
  const taken = new Set(Object.values(on));
  for (const id of team) {
    if (on[id]) continue;
    const next = waiting.find(w => !taken.has(w.key) && canStart(sim, w));
    if (next) { on[id] = next.key; taken.add(next.key); }
  }
  return on;
}
function canStart(sim: Sim, w: Work) {
  const L = landOf(sim);
  const cost = w.key.startsWith('walls:') ? supplyCost(sim, w.area as number) : shortfall(sim, w.key).cost; return !cost || (!!L.buys && cost <= funds(sim));
}
/** What a flat's walls still want beyond what is on the racks, bought in. */
function supplyCost(sim: Sim, place: number) {
  const need = jobAt(sim, place)?.need ?? needsFor(sim, place, REPAIR), store = home(sim);
  return Math.round(ITEM_KEYS.reduce((n, k) => n + Math.max(0, (need[k] ?? 0) - Math.floor(store[k])) * ITEMS[k].price, 0) * FIX.markup);
}
/** Whoever is on this piece of work just now. */
export const workerOn = (sim: Sim, key: string): Person | 'hired' | undefined => {
  const hit = Object.entries(landOf(sim)?.on ?? {}).find(([, k]) => k === key);
  return !hit ? undefined : +hit[0] === HIRED ? 'hired' : sim.state.people[+hit[0]];
};
/** Sends everybody round the whole building. With nobody posted to it, labor is hired, one job at a time. */
export function fixAll(sim: Sim): Result {
  const L = landOf(sim), list = queue(sim); if (!list.length) return no('Nothing is broken.');
  for (const w of list) if (w.key.startsWith('walls:') && !jobAt(sim, w.area as number)) planRepair(sim, w.area as number);
  if (hands(sim).length) return ok(`${list.length} jobs, in order. Your people take them one at a time.`);
  L.hired = true; return ok(`${list.length} jobs for hired labor, one at a time. About ${money(hireCost(sim))} in fees and materials.`);
}
export const hireCost = (sim: Sim) => queue(sim).reduce((n, w) => n + (w.key.startsWith('walls:') ? 120 + Math.round(listPrice({ lumber: 4, bricks: 5, pipes: 3 }) * FIX.markup) : FAULTS[faultBy(sim, w.key)!.kind].fee + shortfall(sim, w.key).cost), 0);

/** Work goes on as time passes, whether or not the player is there to see it. */
export function labor(sim: Sim, hours: number) {
  clean(sim, hours);
  const L = landOf(sim); if (!L || L.building < 0) return;
  if (L.hired && (hands(sim).length || !queue(sim).length)) L.hired = false;
  if (!L.hired && !hands(sim).length) return;
  for (const [who, key] of Object.entries(assignments(sim))) {
    const p = +who === HIRED ? null : sim.state.people[+who];
    if (key.startsWith('walls:')) {
      const place = Number(key.slice(6));
      if (!jobAt(sim, place) && !planRepair(sim, place).ok) continue;
      const j = jobAt(sim, place)!;
      if (Object.keys(j.need).length) { const cost = supplyCost(sim, place); if (cost && (!L.buys || cost > funds(sim))) continue; supply(sim, place); if (cost) pay(sim, cost); }
      // The crew's own rounds are counted in reno.ts. Hired labor is counted here.
      if (!p) { if (!j.hired) { if (funds(sim) < 120) continue; pay(sim, 120); j.hired = true; } advance(sim, place, hours / stepHours(sim, place), FIX.hired, 1); }
      continue;
    }
    const f = faultBy(sim, key)!, s = FAULTS[f.kind];
    if (!f.paid) {
      if (!p && funds(sim) < s.fee + shortfall(sim, key).cost) continue;
      if (!gather(sim, key)) continue; if (!p) pay(sim, s.fee);
    }
    f.done = Math.min(1, f.done + (hours * (p ? speedOf(sim, p) : 1)) / s.hours);
    if (f.done >= 1 - 1e-9) { sim.bump(p ? 'mendedByCrew' : 'mendedByHire'); fix(sim, f, p ? qualityOf(sim, p) : FIX.hired); delete L.on![+who]; }
  }
}
/** The dirtiest shared part that this worker can still do something for, or undefined. */
const grubby = (sim: Sim, p: Person) => sharedPlaces(sim).filter(q => dirtAt(sim, q) > Math.max(cleanFloor(sim, p), DIRT.dustFrom)).sort((a, b) => dirtAt(sim, b) - dirtAt(sim, a))[0];
function scrub(sim: Sim, p: Person, hours: number) {
  const place = grubby(sim, p); if (place === undefined) return;
  setDirt(sim, place, Math.max(cleanFloor(sim, p), dirtAt(sim, place) - cleanRate(sim, p) * hours));
}
/** Whoever has no repair to do cleans the halls and the basement, and sees to anything crawling there. */
function clean(sim: Sim, hours: number) {
  if (!sharedPlaces(sim).length) return;
  const on = assignments(sim);
  for (const p of hands(sim)) {
    if (on[p.id] || !working(sim, p)) continue;
    const pest = sharedPlaces(sim).find(q => pestsAt(sim, q));
    if (pest !== undefined && sendPestControl(sim, p, pest).ok) continue;
    scrub(sim, p, hours);
  }
}
/** The superintendent does a round first thing, repairs or not. */
export function round(sim: Sim) {
  const boss = superOf(sim); if (boss && sharedPlaces(sim).length) scrub(sim, boss, DIRT.round);
}
/** A dirty building gets complaints from whoever lives there. */
function complain(sim: Sim, r: Rng) {
  const shared = sharedPlaces(sim), vermin = shared.some(q => pestsAt(sim, q));
  if (!vermin && !shared.some(q => dirtAt(sim, q) >= DIRT.filthy)) return;
  const tenants = flats(sim).filter(p => landOf(sim).flats[p].tenant);
  if (!tenants.length || !r.chance(0.5)) return;
  const place = r.pick(tenants), p = sim.state.people[landOf(sim).flats[place].tenant!.who];
  sim.bump('complaints'); sim.feel(p, -1, 'The state of the halls');
  sim.say(`${p.first} in ${flatName(sim, place)} complains about ${vermin ? 'the rats and roaches' : 'the filth in the halls'}`, 'bad');
}
/** Each morning: water gets about, and old repairs may give out. */
export function wear(sim: Sim) {
  const L = landOf(sim); if (L.building < 0 || !L.faults) return;
  const r = new Rng(hashSeed(`${sim.city.seed}:wear:${sim.state.day}`));
  round(sim); complain(sim, new Rng(hashSeed(`${sim.city.seed}:complain:${sim.state.day}`)));
  for (const f of L.faults) {
    if (!f.fixed || sim.state.day - f.fixed.day < FIX.holds + FIX.lasts * f.fixed.quality || !r.chance(FIX.again)) continue;
    delete f.fixed; f.done = 0; sim.say(`${areaName(sim, f.area)}: the old repair gave out. ${faultName(f)}`, 'bad');
  }
  // A roof left leaking comes through the ceilings below it.
  if (down(sim, 'leak')) for (const place of flats(sim)) {
    const flat = L.flats[place];
    if (!topFloor(sim, place) || !flat.fixed || flat.damaged || !r.chance(FIX.drip)) continue;
    flat.damaged = true; sim.say(`${flatName(sim, place)}: the roof leak has come through the ceiling`, 'bad');
  }
}
/** Floodwater spoils whatever is left in the basement. */
export function soak(sim: Sim) {
  const L = landOf(sim); if (L.building < 0 || !down(sim, 'flood')) return;
  const l = sim.city.lots[L.building]; let lost = 0;
  sim.state.crates = sim.state.crates.filter(c => {
    if (!c.item || c.on || levelAt(c.y) >= 0 || !onLot(l, c.x, c.z)) return true;
    lost += c.n; return false;
  });
  for (const b of sim.state.biz) {
    const u = lotOf(b.lot) === L.building ? unitOf(sim.city, b.lot) : undefined; if (!u || u.level >= 0 || b.faction !== 0) continue;
    for (const k of ITEM_KEYS) { const n = Math.floor(b.store[k]); if (n > 0) { lost += n; b.store[k] -= n; } }
  }
  if (lost) { sim.bump('flooded', lost); sim.say(`The flood in your basement ruined ${lost} goods`, 'bad'); }
}
