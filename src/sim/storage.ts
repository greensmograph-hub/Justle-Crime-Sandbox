import { money } from '../core/money';
import { hashSeed, Rng } from '../core/rng';
import { planOf, unitOf, type Unit } from '../world/interior';
import { storageLot, STORAGE_NAME } from '../world/storage';
import type { CarKind } from '../game/carPhysics';
import { FURN, ITEMS, isSalvage, type FurnKind, type Item } from './data';
import { pushed, loadOf } from './dolly';
import type { Feature } from './features';
import { inPlace } from './lease';
import { newcomer } from './missions';
import { FINDS, lootCap, type Find } from './street';
import type { Person, Result, Sim } from './sim';

/**
 * Self storage. Units whose renter stopped paying are auctioned on days announced ahead: the winner keeps what is inside
 * and has two days to clear it. Units can also be rented by the month, and other people's can be broken into. The bidding
 * is in game/auction.ts and the street in game/storage.ts. Games saved before there was a building have none of this.
 */
export const SALE = { /** Days between sales, and how long ahead one is announced. */ every: 3, notice: 2, from: 10, to: 18, units: 3, /** Hours to clear a unit, and how many are left when the player is reminded. */ clear: 48, warn: 12 };
/** The most things in somebody else's unit, and how much of each counted lot is there. */
export const BROKEN = { things: 2, share: 0.5 };
export const MONTH = { days: 30, grace: 3, /** A month by floor space, in square metres. */ price: [[5.5, 90], [7.5, 140], [99, 200]] as [number, number][] };
export type StoryKey = 'junk' | 'home' | 'trade' | 'dj' | 'jeweller' | 'ride' | 'wall' | 'hot';
/** One thing in a unit. It has one of `item` (a crate of `n`), `furn`, `find`, `cash` or `car`. */
export interface Thing { name: string; item?: Item; n?: number; furn?: FurnKind; find?: Find; cash?: number; car?: { kind: CarKind; color: number; damage: number }; /** Not seen from the doorway. */ hidden?: boolean }
export interface Listing { place: number; story: StoryKey; things: Thing[]; state: 'open' | 'sold' | 'passed' }
export interface Won { place: number; story: StoryKey; things: Thing[]; taken: Thing[]; until: number; paid: number; /** Told that time is nearly up. */ warned?: true }
export interface Ask { id: number; by: 'owner' | 'police'; who: string; place: number; thing: Thing; /** When they turn up, and when they stop waiting. */ at: number; due: number; pay: number; told?: boolean }
export interface Storage {
  sale: { day: number; units: Listing[] } | null; next: number; won: Won[];
  rented: Record<number, { until: number; late?: true }>;
  /** Other people's units as the player left them, and the week they were filled. */ broken: Record<number, { week: number; things: Thing[] }>;
  asks: Ask[]; asked: number; keeper: number; guard: number; regulars: number[];
}

/** What the story of each kind of unit is, how often it comes up, and what the manager lets slip about it. */
export const STORIES: Record<StoryKey, { weight: number; hint: string; who: string; owner: number; police: number }> = {
  junk: { weight: 22, hint: 'Man said it was all very valuable. They all say that.', who: '', owner: 0, police: 0 },
  home: { weight: 22, hint: 'Couple split up. Neither of them came back for it.', who: 'Dolores Pike', owner: 0.3, police: 0 },
  trade: { weight: 16, hint: 'Belonged to a contractor who stopped getting contracts.', who: 'Ray Sutter', owner: 0.15, police: 0 },
  dj: { weight: 10, hint: 'Some DJ. Used to come in at three in the morning.', who: 'Nico Vell', owner: 0.45, police: 0 },
  jeweller: { weight: 7, hint: 'Old lady paid cash for years, then stopped.', who: 'Irene Castell', owner: 0.5, police: 0 },
  ride: { weight: 6, hint: 'He had something under a sheet. Kept it polished.', who: 'Teddy Orsini', owner: 0.3, police: 0.15 },
  wall: { weight: 7, hint: 'Paranoid type. Always tapping on the walls.', who: 'Walt Greer', owner: 0.35, police: 0 },
  hot: { weight: 10, hint: 'I did not ask, and you should not either.', who: '', owner: 0, police: 0.6 },
};

function fill(story: StoryKey, r: Rng): Thing[] {
  const out: Thing[] = [];
  const salvage = (item: Item, a: number, b: number, name: string) => out.push({ name, item, n: Math.round(r.range(a, b) / 5) * 5 });
  const furn = (...k: FurnKind[]) => { const f = r.pick(k); out.push({ name: FURN[f].name, furn: f, n: 1 }); };
  const find = (k: Find) => out.push({ name: FINDS[k].name, find: k });
  const junk = (n: number) => { for (let i = 0; i < n; i++) salvage('oldgoods', 5, 30, r.pick(['Box of newspapers', 'Bag of old clothes', 'Broken appliances', 'Box of cables', 'Holiday lights', 'Box of paperbacks'])); };
  if (story === 'junk') junk(r.int(4, 6));
  else if (story === 'home') { furn('sofa', 'bed'); furn('table', 'lamp'); furn('tv', 'table', 'lamp'); salvage('oldgoods', 40, 110, 'Box of kitchenware'); if (r.chance(0.5)) find('watch'); junk(1); }
  else if (story === 'trade') { salvage('oldtools', 90, 220, 'Chest of hand tools'); salvage('oldtools', 60, 160, 'Power tools'); out.push({ name: 'Stack of sheet metal', item: 'sheet', n: 8 }, { name: 'Lengths of pipe', item: 'pipes', n: 8 }); if (r.chance(0.6)) out.push({ name: 'Lumber', item: 'lumber', n: 10 }); if (r.chance(0.4)) furn('extinguisher', 'fan', 'vent'); junk(1); }
  else if (story === 'dj') { salvage('oldrecords', 120, 300, 'Crate of records'); salvage('oldrecords', 60, 200, 'Crate of records'); if (r.chance(0.5)) salvage('oldrecords', 80, 260, 'White label pressings'); find('player'); furn('tv', 'lamp'); junk(1); }
  else if (story === 'jeweller') { find('ring'); find('necklace'); find('watch'); if (r.chance(0.5)) find('ring'); furn('lamp', 'table'); salvage('oldgoods', 30, 90, 'Hat boxes'); junk(1); }
  else if (story === 'ride') { const kind = r.pick(['sportbike', 'oldbike', 'oldbike', 'vintage', 'coupe'] as const); out.push({ name: /bike/.test(kind) ? 'Motorcycle under a tarp' : 'Car under a tarp', car: { kind, color: r.int(0, 5), damage: Math.round(r.range(0.1, 0.55) * 100) / 100 } }); salvage('oldtools', 20, 70, 'Spares and manuals'); junk(1); }
  else if (story === 'wall') { junk(r.int(2, 4)); furn('table', 'lamp'); out.push({ name: 'Cash in the wall', cash: Math.round(r.range(150, 700) / 10) * 10, hidden: true }); }
  else { const what = r.pick(['hot', 'guns', 'jars', 'hot'] as const); out.push({ name: what === 'guns' ? 'Case of handguns' : what === 'jars' ? 'Jars in a footlocker' : 'Boxes still sealed', item: what, n: what === 'guns' ? r.int(2, 4) : what === 'jars' ? r.int(6, 12) : r.int(3, 6) }); if (r.chance(0.5)) out.push({ name: 'Sealed cartons', item: 'hot', n: r.int(2, 6) }); furn('table', 'safe', 'lamp'); junk(2); }
  // The good things are not always where the door can see them.
  if (story !== 'junk' && story !== 'ride') for (const t of out) if (t.find || (r.chance(0.2) && out.length > 3)) t.hidden = true;
  return out;
}
export const rollStory = (r: Rng) => r.weighted((Object.keys(STORIES) as StoryKey[]).map(k => [k, STORIES[k].weight] as const));
export const contents = (seed: number, place: number, turn: number) => { const r = new Rng(hashSeed(`storage ${seed} ${place} ${turn}`)), story = rollStory(r); return { story, things: fill(story, r) }; };

/** A gun case or footlocker is low and dark and is lost behind anything else, so it goes last, which puts it nearest the door. */
const low = (t: Thing) => t.item === 'guns' || t.item === 'jars';
const inFront = (all: Thing[]) => [...all.filter(t => !low(t)), ...all.filter(low)];

/** About what a thing fetches. */
export function worthOf(t: Thing): number {
  if (t.cash) return t.cash;
  if (t.find) return FINDS[t.find].value;
  if (t.furn) return Math.round(FURN[t.furn].cost * 0.4);
  if (t.car) return Math.round((t.car.kind === 'oldbike' || t.car.kind === 'sportbike' ? 420 : 750) * (1 - t.car.damage / 2));
  return (t.n ?? 1) * ITEMS[t.item!].price;
}

const ok = (text: string): Result => ({ ok: true, text }), no = (text: string): Result => ({ ok: false, text });
const of = (sim: Sim): Storage => sim.state.x.storage;
const weekOf = (sim: Sim) => Math.floor(sim.state.day / 7);
/** A unit the player has had is bare until the week is out, so handing one back doesn't fill it again. */
const bare = (sim: Sim, place: number) => { of(sim).broken[place] = { week: weekOf(sim), things: [] }; };
export const lotStore = (sim: Sim) => storageLot(sim.city);
export const unitsOf = (sim: Sim): Unit[] => { const l = lotStore(sim); return l ? [...planOf(sim.city, l.id).units.values()] : []; };
export const isStorage = (sim: Sim, place: number) => unitOf(sim.city, place)?.kind === 'storage';
export const unitName = (sim: Sim, place: number) => `Unit ${unitOf(sim.city, place)?.name ?? '?'}`;
export const listingAt = (sim: Sim, place: number) => of(sim).sale?.units.find(u => u.place === place);
export const wonAt = (sim: Sim, place: number) => of(sim).won.find(w => w.place === place);
export const rentedAt = (sim: Sim, place: number) => of(sim).rented[place];
/** The player's to walk into: won and being cleared, or rented and paid for. */
export const openTo = (sim: Sim, place: number) => !!wonAt(sim, place) || (!!rentedAt(sim, place) && !rentedAt(sim, place)!.late);
/** Whether bidding is on now. */
export const saleOn = (sim: Sim) => { const s = of(sim).sale; return !!s && s.day === sim.state.day && sim.state.hour >= SALE.from && sim.state.hour < SALE.to && s.units.some(u => u.state === 'open'); };
export const saleWhen = (sim: Sim) => { const s = of(sim).sale; if (!s) return null; const d = s.day - sim.state.day; return `${d <= 0 ? 'Today' : d === 1 ? 'Tomorrow' : `In ${d} days`}, ${SALE.from} AM to ${SALE.to - 12} PM`; };

/** Who runs the place. They join the city the first time anybody needs them. */
export function keeperOf(sim: Sim): Person {
  const x = of(sim);
  if (x.keeper < 0) { const p = newcomer(sim, new Rng(hashSeed(`storage keeper ${sim.state.seed}`)), lotStore(sim)!.id); p.job = 'owner'; x.keeper = p.id; }
  return sim.state.people[x.keeper];
}
export function guardOf(sim: Sim): Person {
  const x = of(sim);
  if (x.guard < 0) x.guard = newcomer(sim, new Rng(hashSeed(`storage guard ${sim.state.seed}`)), lotStore(sim)!.id).id;
  return sim.state.people[x.guard];
}

/** The three who turn up to every sale, as people of the city. */
export function regularsOf(sim: Sim): Person[] {
  const x = of(sim);
  if (!x.regulars.length) x.regulars = ['Dot', 'Marcus', 'Lou'].map(first => { const p = newcomer(sim, new Rng(hashSeed(`storage regular ${first} ${sim.state.seed}`)), lotStore(sim)!.id); p.first = first; return p.id; });
  return x.regulars.map(i => sim.state.people[i]);
}

// ---------- renting ----------
export const monthly = (sim: Sim, place: number) => { const m2 = sim.space(place); return MONTH.price.find(p => m2 < p[0])![1]; };
export function rentStorage(sim: Sim, place: number): Result {
  const x = of(sim), price = monthly(sim, place);
  if (!isStorage(sim, place) || x.rented[place] || wonAt(sim, place) || listingAt(sim, place)?.state === 'open') return no('That one is not to let.');
  if (sim.state.dirty < price) return no(`You need ${money(price)} in cash.`);
  sim.state.dirty -= price; x.rented[place] = { until: sim.state.day + MONTH.days }; bare(sim, place);
  return ok(`${unitName(sim, place)} is yours for ${MONTH.days} days.`);
}
export const cratesIn = (sim: Sim, place: number) => sim.state.crates.filter(c => c.on === undefined && inPlace(sim, place, c));
export function endRent(sim: Sim, place: number): Result {
  const x = of(sim); if (!x.rented[place]) return no('You do not rent it.');
  if (cratesIn(sim, place).length) return no('Empty the unit first.');
  delete x.rented[place]; return ok('Handed back.');
}
export function payLate(sim: Sim, place: number): Result {
  const q = of(sim).rented[place], price = monthly(sim, place); if (!q?.late) return no('Nothing is owed.');
  if (sim.state.dirty < price) return no(`You need ${money(price)} in cash.`);
  sim.state.dirty -= price; q.until = sim.state.day + MONTH.days; delete q.late; return ok('Paid. The lock is off.');
}

// ---------- the sale ----------
function announce(sim: Sim, day: number) {
  const x = of(sim), r = new Rng(hashSeed(`sale ${sim.state.seed} ${day}`));
  const free = r.shuffle(unitsOf(sim).map(u => u.place).filter(p => !x.rented[p] && !wonAt(sim, p) && x.broken[p]?.week !== weekOf(sim))).slice(0, SALE.units);
  x.sale = { day, units: free.map(place => { const c = contents(sim.state.seed, place, day); return { place, story: c.story, things: inFront(c.things), state: 'open' as const }; }) };
}
/** The hammer fell for the player. */
export function winUnit(sim: Sim, place: number, price: number): Result {
  const x = of(sim), q = listingAt(sim, place); if (!q || q.state !== 'open') return no('That one has gone.');
  if (sim.state.dirty < price) return no(`You need ${money(price)} in cash.`);
  sim.state.dirty -= price; q.state = 'sold'; x.won.push({ place, story: q.story, things: q.things, taken: [], until: sim.now() + SALE.clear, paid: price });
  sim.bump('unitsWon'); sim.feel(keeperOf(sim), 2, 'You bought a unit and paid on the spot', false);
  return ok(`${unitName(sim, place)} is yours. Clear it within ${SALE.clear} hours.`);
}

// ---------- taking things ----------
/** Why it can't be taken up now, or null. */
export function refuses(sim: Sim, t: Thing): string | null {
  if (t.find && sim.state.x.street.loot.length >= lootCap(sim)) return 'Your pockets are full of odds and ends already.';
  if ((t.item || t.furn) && sim.state.hand && !pushed(sim)) return 'Your hands are full.';
  const truck = pushed(sim); if ((t.item || t.furn) && truck && loadOf(sim, truck).reduce((n, c) => n + (c.furn ? 2 : 1), t.furn ? 2 : 1) > 4) return 'The hand truck is full.';
  return null;
}
/** Takes one thing out of a pile. Cars are seen to in game/storage.ts, which knows where they can go. */
export function takeThing(sim: Sim, pile: Thing[], i: number, at: { x: number; y: number; z: number }, taken?: Thing[]): Result {
  const t = pile[i]; if (!t || t.car) return no('It is not there any more.');
  const why = refuses(sim, t); if (why) return no(why);
  pile.splice(i, 1); taken?.push(t);
  if (t.cash) { sim.state.dirty += t.cash; sim.bump('earned', t.cash); return ok(`${money(t.cash)}, rolled up in a coffee can.`); }
  if (t.find) { sim.state.x.street.loot.push({ kind: t.find, from: -1 }); return ok(`${t.name} goes in your pocket.`); }
  sim.give({ item: t.item ?? null, furn: t.furn ?? null, n: t.n ?? 1 }, at);
  return ok(t.name);
}
/** Crates of second-hand things and boxed furniture that the player has to hand, which a pawn shop takes. */
export function secondHand(sim: Sim) {
  const s = sim.state, truck = pushed(sim), all = [...(s.hand ? [s.hand] : []), ...(truck ? loadOf(sim, truck) : []), ...s.trunk];
  const goods = all.filter(c => isSalvage(c.item) || c.furn);
  return { goods, pay: goods.reduce((n, c) => n + (c.furn ? Math.round(FURN[c.furn].cost * 0.4) : c.n), 0) };
}
export function sellSecondHand(sim: Sim): Result {
  const s = sim.state, { goods, pay } = secondHand(sim); if (!goods.length) return no('Nothing they want.');
  const gone = new Set<object>(goods);
  if (s.hand && gone.has(s.hand)) s.hand = null; s.trunk = s.trunk.filter(c => !gone.has(c)); s.crates = s.crates.filter(c => !gone.has(c));
  s.dirty += pay; sim.bump('earned', pay); sim.bump('sales');
  return ok(`${goods.length === 1 ? 'One lot' : `${goods.length} lots`} for ${money(pay)}.`);
}

// ---------- breaking in ----------
/** What is in somebody else's unit, filled the first time it is opened each week. */
export function othersAt(sim: Sim, place: number): Thing[] {
  const x = of(sim), week = weekOf(sim), had = x.broken[place];
  if (had?.week === week) return had.things;
  const things = inFront(kept(contents(sim.state.seed, place, -1 - week).things));
  x.broken[place] = { week, things }; return things;
}
/** What people pay to keep is mostly ordinary: no car or cash, one small valuable at most, and less of everything counted. */
function kept(all: Thing[]): Thing[] {
  const found = all.findIndex(t => t.find);
  return all.filter((t, i) => !t.car && !t.cash && (!t.find || i === found)).slice(0, BROKEN.things)
    .map(t => (t.item ? { ...t, n: Math.max(1, Math.round((t.n ?? 1) * BROKEN.share)) } : t));
}

// ---------- who comes looking ----------
/** Called when a cleared unit is closed. Somebody may want something back, or somebody may want a word. */
export function follow(sim: Sim, w: Won) {
  const taken = w.taken, x = of(sim), s = STORIES[w.story], r = new Rng(hashSeed(`follow ${sim.state.seed} ${w.place} ${w.until}`));
  const bad = taken.find(t => t.item && ITEMS[t.item].illegal), dear = [...taken].sort((a, b) => worthOf(b) - worthOf(a))[0];
  const by = bad && r.chance(s.police) ? 'police' : dear && s.who && r.chance(s.owner) ? 'owner' : null;
  if (!by) return;
  const thing = by === 'police' ? bad! : dear, at = sim.now() + r.int(20, 44);
  x.asks.push({ id: ++x.asked, by, who: by === 'police' ? 'Detective Moreno' : s.who, place: w.place, thing, at, due: at + 48, pay: by === 'police' ? 120 : Math.max(20, Math.round(worthOf(thing) * 0.75 / 5) * 5) });
}
/** The crates and pocket things of the same kind that the player still has. */
function holding(sim: Sim, t: Thing) {
  const s = sim.state;
  if (t.find) return s.x.street.loot.some(l => l.kind === t.find);
  if (t.car) return false;
  return [...(s.hand ? [s.hand] : []), ...s.trunk, ...s.crates].some(c => (t.furn ? c.furn === t.furn : c.item === t.item && c.n >= 1));
}
function surrender(sim: Sim, t: Thing) {
  const s = sim.state;
  if (t.find) { const i = s.x.street.loot.findIndex(l => l.kind === t.find); if (i >= 0) s.x.street.loot.splice(i, 1); return; }
  const same = (c: { item: Item | null; furn: FurnKind | null }) => (t.furn ? c.furn === t.furn : c.item === t.item);
  if (s.hand && same(s.hand)) { s.hand = null; return; }
  for (const list of [s.trunk, s.crates]) { const i = list.findIndex(same); if (i >= 0) { list.splice(i, 1); return; } }
}
export interface Answer { key: 'give' | 'pay' | 'claim' | 'empty' | 'bribe'; label: string; note: string; off?: boolean }
export function answers(sim: Sim, a: Ask): Answer[] {
  const has = holding(sim, a.thing), poor = sim.state.dirty < a.pay;
  if (a.by === 'owner') return [
    { key: 'give', label: `Give back the ${a.thing.name.toLowerCase()}`, note: has ? 'They will not forget it' : 'You do not have it any more', off: !has },
    { key: 'pay', label: `Pay them ${money(a.pay)} for it`, note: 'Keeps it, and keeps the peace', off: poor },
    { key: 'claim', label: 'Tell them you bought it fair', note: 'You did. They may not take it well' }];
  return [
    { key: 'give', label: 'Hand it over', note: has ? 'No charges' : 'You do not have it any more', off: !has },
    { key: 'empty', label: 'Say the unit was empty', note: 'Believed about half the time' },
    { key: 'bribe', label: `Slip them ${money(a.pay)}`, note: 'The question goes away', off: poor }];
}
export function answer(sim: Sim, id: number, key: Answer['key']): Result {
  const x = of(sim), a = x.asks.find(q => q.id === id); if (!a) return no('They have gone.');
  if (answers(sim, a).find(q => q.key === key)?.off) return no('Not possible.');
  x.asks.splice(x.asks.indexOf(a), 1);
  const where = sim.district(a.place), r = new Rng(hashSeed(`answer ${sim.state.seed} ${a.id}`));
  if (a.by === 'owner') {
    if (key === 'give') { surrender(sim, a.thing); sim.feel(keeperOf(sim), 6, 'You gave somebody their things back'); return ok(`${a.who} holds it for a long moment. "Thank you."`); }
    if (key === 'pay') { sim.state.dirty -= a.pay; return ok(`${a.who} counts it and leaves.`); }
    if (r.chance(0.5)) return ok(`${a.who} swears at you and leaves.`);
    sim.crime(where, 6); return ok(`${a.who} goes straight to the police.`);
  }
  if (key === 'give') { surrender(sim, a.thing); return ok('"Smart. We never spoke."'); }
  if (key === 'bribe') { sim.state.dirty -= a.pay; return ok('The notebook closes.'); }
  if (r.chance(0.5)) return ok('"Empty. Right." The detective leaves.');
  sim.crime(where, 14); return ok('"We have the camera tape." That went badly.');
}

/** The player is done with a unit, or their time is up. Whatever is still on the floor goes. */
export function closeUnit(sim: Sim, w: Won) {
  const x = of(sim); x.won.splice(x.won.indexOf(w), 1);
  const gone = new Set(cratesIn(sim, w.place)); if (gone.size) sim.state.crates = sim.state.crates.filter(c => !gone.has(c));
  bare(sim, w.place); follow(sim, w);
}

export const storage = {
  fresh: (): Storage => ({ sale: null, next: 2, won: [], rented: {}, broken: {}, asks: [], asked: 0, keeper: -1, guard: -1, regulars: [] }),
  ready(sim) { const x = of(sim); if (lotStore(sim) && !x.sale) { x.next = Math.max(x.next, sim.state.day + 1); announce(sim, x.next); } },
  hour(sim) {
    const x = of(sim), now = sim.now(); if (!lotStore(sim)) return;
    for (const w of [...x.won]) {
      // Nothing is thrown out early while there are crates still lying in it.
      if (now < w.until && (w.things.length || cratesIn(sim, w.place).length)) {
        if (!w.warned && w.until - now <= SALE.warn) { w.warned = true; const text = `${SALE.warn} hours left to clear ${unitName(sim, w.place)}. What is still in it then is gone`; sim.say(text, 'bad'); sim.report(text); }
        continue;
      }
      const left = w.things.length + cratesIn(sim, w.place).length;
      closeUnit(sim, w);
      sim.say(left ? `Time is up on ${unitName(sim, w.place)}. What you left is gone` : `${unitName(sim, w.place)} is cleared out`, left ? 'bad' : 'good');
    }
    for (const a of [...x.asks]) {
      if (!a.told && now >= a.at) { a.told = true; sim.say(`${a.who} is asking about ${unitName(sim, a.place)}. Answer on the phone, under Empire`, 'bad'); sim.report(`${a.who} is asking about ${unitName(sim, a.place)}`); }
      else if (now >= a.due) { x.asks.splice(x.asks.indexOf(a), 1); if (a.by === 'police') sim.crime(sim.district(a.place), 10); sim.say(a.by === 'police' ? `${a.who} stops waiting and opens a file on you` : `${a.who} gave up waiting`, 'bad'); }
    }
    const s = x.sale;
    if (s && (sim.state.day > s.day || (sim.state.day === s.day && sim.state.hour >= SALE.to) || s.units.every(u => u.state !== 'open'))) { x.sale = null; x.next = s.day + SALE.every; }
  },
  day(sim) {
    const x = of(sim), day = sim.state.day; if (!lotStore(sim)) return;
    if (!x.sale && day >= x.next - SALE.notice) { x.next = Math.max(x.next, day + 1); announce(sim, x.next); sim.say(`Storage auction at ${STORAGE_NAME}: ${saleWhen(sim)!.toLowerCase()}`, 'info'); sim.report(`Storage auction: ${saleWhen(sim)!.toLowerCase()} at ${STORAGE_NAME}`); }
    else if (x.sale?.day === day) sim.say(`The storage auction is today, from ${SALE.from} AM`, 'info');
    for (const [k, q] of Object.entries(x.rented)) {
      const place = Number(k), price = monthly(sim, place); if (day < q.until) continue;
      if (sim.state.bank >= price) { sim.state.bank -= price; q.until = day + MONTH.days; delete q.late; sim.say(`${money(price)} rent paid on ${unitName(sim, place)}`, 'info'); }
      else if (!q.late) { q.late = true; sim.say(`Rent is due on ${unitName(sim, place)} and your bank cannot cover it. The lock is on for ${MONTH.grace} days`, 'bad'); }
      else if (day >= q.until + MONTH.grace) { delete x.rented[place]; const gone = new Set(cratesIn(sim, place)); sim.state.crates = sim.state.crates.filter(c => !gone.has(c)); sim.say(`${unitName(sim, place)} was emptied for unpaid rent`, 'bad'); }
    }
  },
} satisfies Feature<Storage>;

