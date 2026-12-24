import { Rng } from '../core/rng';
import { lotOf, type BizKind, type City } from '../world/city';
import { unitOf } from '../world/interior';
import { ITEMS, POCKET, type Item } from './data';
import type { Feature } from './features';
import { HOURS, clock, within } from './schedule';
import type { Biz, Person, Sim } from './sim';
import { collecting, seize, valuables } from './seize';
import { FINDS, LOOT_ROOM, keep, type Find, type Thing } from './street';

/**
 * After hours. How well each kind of business is locked up, and the loose things lying around inside
 * that belong to somebody. What the player can see and do with all of it is in src/game/security.ts.
 */
export { HOURS, clock };
export const openAt = (kind: BizKind, hour: number) => within(hour, HOURS[kind]);
export const hoursText = (kind: BizKind) => (kind === 'home' ? 'Always open' : `${clock(HOURS[kind][0])} to ${clock(HOURS[kind][1])}`);

/** 0 a deadbolt and no more, 1 a camera too, 2 an alarm with a keypad, 3 laser beams on top. */
export type Tier = 0 | 1 | 2 | 3;
const GUARDED: Record<BizKind, Tier> = {
  corner: 0, diner: 0, laundry: 0, barber: 0, garden: 0, home: 0, bank: 0, checks: 2, video: 1, bar: 1, garage: 1, print: 1, streetwear: 1,
  pawn: 2, phones: 2, chop: 2, miner: 2, clicks: 2, render: 2, jewelry: 3, gas: 1, liquor: 1, gym: 0, tattoo: 0, records: 0, arcade: 1, gallery: 2, cycles: 0,
};
/** Money buys more security: a step up downtown, and a step down in the projects. */
export function securityOf(city: City, lot: number): Tier {
  const l = city.lots[lotOf(lot)]; if (!l.biz || l.biz === 'home' || l.biz === 'bank') return 0;
  const kind = city.districts[city.corners[l.corner].district].kind;
  return Math.max(l.biz === 'jewelry' ? 2 : 0, Math.min(3, GUARDED[l.biz] + (kind === 'downtown' ? 1 : kind === 'projects' ? -1 : 0))) as Tier;
}
export const securityText = (t: Tier) => ['a heavy deadbolt', 'a heavy deadbolt and a camera', 'a reinforced lock, a camera and an alarm keypad', 'a high security lock, a camera, laser beams and an alarm keypad'][t];

/** Days before what was taken from a room is replaced. */
export const RESTOCK = 6;
export interface Burglary { /** What has gone from each place, and since when. */ taken: Record<number, { day: number; ids: number[] }>; /** Alarms switched off or already rung, and the hour of the game until which that holds. */ quiet: Record<number, number> }
export const burglary = { fresh: (): Burglary => ({ taken: {}, quiet: {} }) } satisfies Feature<Burglary>;

const LYING: Partial<Record<BizKind, Find[]>> = {
  corner: ['bills', 'coins', 'smokes', 'lighter', 'candy', 'gum'], diner: ['bills', 'coins', 'wallet', 'purse', 'pen'], bar: ['bills', 'wallet', 'lighter', 'smokes', 'shades', 'watch'],
  laundry: ['coins', 'coins', 'bills', 'ring', 'book'], barber: ['bills', 'brush', 'mirror', 'watch', 'pager'], garden: ['bills', 'coins', 'pen', 'phone'], print: ['bills', 'pen', 'camera', 'player'],
  pawn: ['watch', 'ring', 'camera', 'player', 'necklace', 'bills'], jewelry: ['ring', 'ring', 'necklace', 'watch', 'watch'], phones: ['phone', 'phone', 'pager', 'player', 'camera'],
  video: ['bills', 'player', 'candy', 'coins'], streetwear: ['bills', 'shades', 'player', 'wallet'], garage: ['bills', 'lighter', 'phone', 'smokes'], chop: ['bills', 'wallet', 'watch', 'pager'],
  gas: ['bills', 'coins', 'smokes', 'lighter', 'candy'], liquor: ['bills', 'smokes', 'lighter', 'wallet'], gym: ['wallet', 'watch', 'phone', 'player'], tattoo: ['bills', 'ring', 'lighter', 'pager'], records: ['player', 'player', 'bills', 'shades'], arcade: ['coins', 'coins', 'bills', 'player', 'gum'],
  cycles: ['bills', 'coins', 'lighter', 'player'],
  checks: ['bills', 'bills', 'coins', 'pen'], miner: ['pager', 'phone', 'bills'], clicks: ['phone', 'phone', 'bills', 'pills'], render: ['player', 'camera', 'bills', 'pills'],
};
const AT_HOME: Find[] = ['bills', 'coins', 'wallet', 'purse', 'watch', 'ring', 'necklace', 'camera', 'player', 'perfume', 'book', 'photo'];

/** Who the loose things in a place belong to: the shopkeeper, or whoever lives there if the city knows them. */
export function ownerOf(sim: Sim, place: number): Person | null {
  if (place < 0) return null;
  const b: Biz | undefined = sim.bizAt(place);
  if (b) return b.owner >= 0 ? sim.state.people[b.owner] : null;
  return sim.state.people.find(p => p.job === 'street' && p.lot === place) ?? null;
}
/** What the label says: whose it is. */
export function whose(sim: Sim, place: number) {
  const p = ownerOf(sim, place); if (p) return p.met ? `${p.first}'s` : sim.bizAt(place) ? "the shopkeeper's" : "a resident's";
  const u = unitOf(sim.city, place); return u ? `belongs to ${u.name}` : "somebody's";
}

/** Ids of valuables left for a debt, far from those of anything else. */
const PLANTED = 10_000_000;
/** What something counts for against a debt. */
export const worthOf = (ware: Ware, cash = 0) => cash + (ware in ITEMS ? ITEMS[ware as Item].price : FINDS[ware as Find].value);
/** `u` and `v` are how far across and back in the room it lies, 0 to 1. */
export interface Owned { id: number; thing: Thing; u: number; v: number }
/** The things still lying in a place. Nothing in the player's own places is anybody else's. */
export function ownedIn(sim: Sim, place: number): Owned[] {
  const b = sim.bizAt(place), s = sim.state; if (b && (b.faction === 0 || sim.kind(b) === 'bank' || sim.kind(b) === 'home')) return [];
  // A place with a debt to collect has enough lying about to cover it, shut down or not.
  const job = collecting(sim, place), planted: Owned[] = [];
  if (job) {
    const had = s.x.burglary.taken[place]?.ids ?? [], list = valuables(job, k => FINDS[k].value);
    list.forEach((thing, i) => { const id = PLANTED + job.id * 20 + i; if (!had.includes(id)) planted.push({ id, thing, u: ((i * 3) % list.length + 0.5) / list.length, v: (i * 0.37 + 0.2) % 1 }); });
  }
  if (b?.status === 'shut') return planted;
  const gone = s.x.burglary.taken[place], rng = new Rng((s.seed ^ Math.imul(place + 11, 0x2c1b3c6d)) >>> 0);
  const list = b ? LYING[sim.kind(b)] ?? AT_HOME : AT_HOME, n = rng.int(1, 3), out: Owned[] = [];
  const skip = gone && s.day - gone.day < RESTOCK ? gone.ids : [];
  for (let id = 0; id < n; id++) {
    const kind = rng.pick(list), cash = kind === 'bills' ? rng.int(12, 60) : kind === 'coins' ? rng.int(2, 9) : kind === 'wallet' || kind === 'purse' ? rng.int(5, 40) : 0;
    const u = (id + rng.range(0.2, 0.8)) / n, v = rng.range(0, 1);
    if (!skip.includes(id)) out.push({ id, thing: { kind, cash }, u, v });
  }
  return [...out, ...planted];
}
/** One kind of thing a shop has out on its shelves: goods the player can use and sell on, or small things for the pawnbroker. */
export type Ware = Item | Find;
export const wareName = (w: Ware) => (w in ITEMS ? ITEMS[w as Item].name : FINDS[w as Find].name);
export const wareColor = (w: Ware) => (w in ITEMS ? ITEMS[w as Item].color : FINDS[w as Find].color);
const WARES: Partial<Record<BizKind, Ware[]>> = {
  corner: ['snacks', 'snacks', 'water', 'sims', 'sugar', 'smokes', 'candy', 'gum', 'lighter'], garden: ['seeds', 'seeds', 'water', 'sugar'], print: ['paper', 'ink', 'cards', 'tees', 'pen'],
  diner: ['snacks', 'sugar', 'candy', 'gum'], bar: ['snacks', 'smokes', 'lighter'], laundry: ['snacks', 'candy', 'tissues'], pawn: ['watch', 'ring', 'camera', 'player', 'necklace'],
  garage: ['carparts', 'lighter', 'water', 'smokes'], barber: ['brush', 'mirror', 'perfume'], phones: ['phone', 'pager', 'player', 'sims', 'shells'], video: ['discs', 'player', 'candy', 'snacks'],
  streetwear: ['tees', 'tees', 'shades'], jewelry: ['ring', 'necklace', 'watch', 'stones'], chop: ['carparts', 'parts'], miner: ['shells', 'parts'], clicks: ['sims', 'cards', 'phone'], render: ['discs', 'player', 'camera'],
  gas: ['snacks', 'water', 'smokes', 'lighter', 'gum', 'carparts'], liquor: ['snacks', 'smokes', 'lighter', 'gum'], gym: ['water', 'water', 'snacks', 'tissues'], tattoo: ['ink', 'ink', 'mirror', 'lighter'], records: ['discs', 'discs', 'player', 'cards'], arcade: ['candy', 'candy', 'snacks', 'gum', 'cards'], cycles: ['bikeparts', 'bikeparts', 'paint', 'water'],
};
/** Each shelf has its own numbers, far from those of the things lying loose. */
const SHELF = 100, PER_SHELF = 8;
export interface Unit { id: number; ware: Ware }
/** What is left on one shelf of a shop. Empty wherever nothing is for stealing. */
export function shelfStock(sim: Sim, place: number, shelf: number): Unit[] {
  const b = sim.bizAt(place), s = sim.state; if (!b || b.faction === 0 || b.status === 'shut') return [];
  const list = WARES[sim.kind(b)]; if (!list) return [];
  const rng = new Rng((s.seed ^ Math.imul(place * 31 + shelf + 5, 0x2c1b3c6d)) >>> 0), gone = s.x.burglary.taken[place], skip = gone && s.day - gone.day < RESTOCK ? gone.ids : [];
  const out: Unit[] = [], kinds = [rng.pick(list), rng.pick(list)], n = rng.int(3, 6);
  for (let i = 0; i < n; i++) { const id = SHELF + shelf * PER_SHELF + i; if (!skip.includes(id)) out.push({ id, ware: kinds[i < (n + 1) >> 1 ? 0 : 1] }); }
  return out;
}
/** Puts one thing off a shelf in the player's pockets. Says no when there is no room, and then it stays on the shelf. */
export function pocketWare(sim: Sim, place: number, unit: Unit): { ok: boolean; text: string } {
  const { ware } = unit, name = wareName(ware).toLowerCase();
  const owed = seize(sim, place, worthOf(ware), wareName(ware));
  if (owed) { markTaken(sim, place, unit.id); return { ok: true, text: owed }; }
  if (ware in ITEMS) {
    if (sim.pocketUsed() >= POCKET) return { ok: false, text: 'Your pockets are full.' };
    sim.state.bag[ware as Item]++;
  } else {
    if (sim.state.x.street.loot.length >= LOOT_ROOM) return { ok: false, text: "You can't carry any more small things." };
    keep(sim, { kind: ware as Find, cash: 0 }, null);
  }
  markTaken(sim, place, unit.id); return { ok: true, text: `Took ${name} off the shelf` };
}
// ---------- furniture and racks ----------
/** Ids of what is in furniture and on racks, far from those of shelves. Each piece has its own run of them. */
const STASH = 100000, PER_STASH = 20;
export type Furnishing = 'drawers' | 'wardrobe' | 'cupboard' | 'fridge' | 'bookcase' | 'locker' | 'rack';
export const FURNISHING: Record<Furnishing, string> = { drawers: 'the drawers', wardrobe: 'the wardrobe', cupboard: 'the cupboard', fridge: 'the fridge', bookcase: 'the bookcase', locker: 'the locker', rack: 'the rack' };
/** What can turn up in each, and how often there is anything at all. */
const IN: Record<Exclude<Furnishing, 'rack'>, { often: number; things: Ware[] }> = {
  drawers: { often: 0.7, things: ['bills', 'bills', 'coins', 'watch', 'ring', 'lighter', 'smokes', 'pen', 'phone', 'pager', 'camera'] },
  wardrobe: { often: 0.55, things: ['bills', 'wallet', 'purse', 'necklace', 'ring', 'shades', 'watch', 'perfume'] },
  cupboard: { often: 0.6, things: ['snacks', 'sugar', 'water', 'candy', 'gum', 'coins', 'tissues'] },
  fridge: { often: 0.6, things: ['water', 'water', 'snacks', 'snacks', 'candy'] },
  bookcase: { often: 0.4, things: ['bills', 'bills', 'book', 'photo', 'player'] },
  locker: { often: 0.6, things: ['wallet', 'phone', 'smokes', 'snacks', 'bills', 'watch', 'gum'] },
};
const RACKED: Ware[] = ['carparts', 'parts', 'paper', 'ink', 'tees', 'sugar', 'water', 'snacks', 'seeds', 'discs', 'shells', 'sims'];
/** Whether a taken id is out of this piece, or says that it has been searched. */
export const isOf = (id: number, stash: number) => Math.floor((id - STASH) / PER_STASH) === stash;
/** Notes that a piece has been gone through, whether or not there was anything in it. */
export function markSearched(sim: Sim, at: Stash) { markTaken(sim, at.key, STASH + at.id * PER_STASH + PER_STASH - 1); }
/** Where what has been taken is noted: the place, or for the rooms a whole building shares, the building. */
export const stashKey = (place: number, lot: number) => (place >= 0 ? place : -(lot + 1));
/** One piece of furniture or rack: the key it is noted under, its own number in the building, and what it is. */
export interface Stash { key: number; id: number; kind: Furnishing }
/** What is still in one. The same until it has been emptied and restocked, and different from one piece to the next. */
export function stashStock(sim: Sim, at: Stash): Unit[] {
  const s = sim.state, rng = new Rng((s.seed ^ Math.imul(at.key * 977 + at.id + 13, 0x2c1b3c6d)) >>> 0), gone = s.x.burglary.taken[at.key], skip = gone && s.day - gone.day < RESTOCK ? gone.ids : [], out: Unit[] = [];
  const put = (i: number, ware: Ware) => { const id = STASH + at.id * PER_STASH + i; if (!skip.includes(id)) out.push({ id, ware }); };
  if (at.kind === 'rack') {
    // A business keeps its own goods out the back. Anywhere else it could be anything.
    const b = at.key >= 0 ? sim.bizAt(at.key) : undefined, own = b ? WARES[sim.kind(b)] : undefined, list = own ?? RACKED;
    const kinds = [rng.pick(list), rng.pick(list), rng.pick(list)], n = rng.int(2, 14);
    for (let i = 0; i < n; i++) put(i, kinds[rng.int(0, rng.int(0, 2))]);
  } else if (rng.chance(IN[at.kind].often)) {
    const n = rng.chance(0.25) ? 2 : 1; for (let i = 0; i < n; i++) put(i, rng.pick(IN[at.kind].things));
  }
  return out;
}
/** Money found with something: loose bills and change are money, and a wallet or purse has some in it. */
function cashIn(sim: Sim, ware: Ware, id: number) {
  const rng = new Rng((sim.state.seed ^ Math.imul(id + 29, 0x9e3779b1)) >>> 0);
  return ware === 'bills' ? rng.int(12, 60) : ware === 'coins' ? rng.int(2, 9) : ware === 'wallet' || ware === 'purse' ? rng.int(5, 40) : 0;
}
/** Goes through a piece of furniture and pockets what is in it. What there is no room for stays where it is. */
export function search(sim: Sim, at: Stash): { ok: boolean; text: string; took: Ware[]; cash: number } {
  const from = FURNISHING[at.kind], stock = stashStock(sim, at), took: Ware[] = [], names: string[] = []; let cash = 0, owed = '';
  for (const unit of stock) {
    const { ware } = unit, c = cashIn(sim, ware, unit.id);
    const aside = seize(sim, at.key, worthOf(ware, c), wareName(ware));
    if (aside) { markTaken(sim, at.key, unit.id); took.push(ware); owed = aside; continue; }
    if (ware === 'bills' || ware === 'coins') { keep(sim, { kind: ware, cash: c }, null); markTaken(sim, at.key, unit.id); cash += c; }
    else if (ware === 'wallet' || ware === 'purse') { if (!pocketWare(sim, at.key, unit).ok) continue; sim.state.dirty += c; cash += c; names.push(wareName(ware).toLowerCase()); }
    else { if (!pocketWare(sim, at.key, unit).ok) continue; names.push(wareName(ware).toLowerCase()); }
    took.push(ware);
  }
  if (!stock.length) return { ok: true, text: `Nothing worth taking in ${from}`, took, cash };
  if (!took.length) return { ok: false, text: `No room for what is in ${from}`, took, cash };
  const mine = [...(cash ? [`$${cash}`] : []), ...names].join(', ');
  return { ok: true, text: [owed, mine && `In ${from}: ${mine}`].filter(Boolean).join('. '), took, cash };
}
export function markTaken(sim: Sim, place: number, id: number) {
  const t = sim.state.x.burglary.taken, old = t[place];
  if (old && sim.state.day - old.day < RESTOCK) old.ids.push(id); else t[place] = { day: sim.state.day, ids: [id] };
}
/** The hour of the game at which a business next opens its doors. */
export function nextOpening(sim: Sim, kind: BizKind) { const at = sim.state.day * 24 + HOURS[kind][0]; return at > sim.now() ? at : at + 24; }
export const isQuiet = (sim: Sim, lot: number) => (sim.state.x.burglary.quiet[lot] ?? 0) > sim.now();
export const hush = (sim: Sim, lot: number, kind: BizKind) => { sim.state.x.burglary.quiet[lot] = nextOpening(sim, kind); };
