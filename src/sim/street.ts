import { eatTakeout, takeout } from './needs';
import { clamp } from '../core/rng';
import { planOf, unitOf } from '../world/interior';
import { lotOf } from '../world/city';
import type { BizKind } from '../world/city';
import { bagBonus } from './needs';
import type { Feature } from './features';
import { arrestTerms, charm, jewelryPrice } from './needs';
import { ITEMS, type Item } from './data';
import { isStraight } from './straight';
import type { Biz, Person, Result, Sim } from './sim';

/** Pickpocketing and mugging: what people carry on them, what it is worth, and how they take it. Plain functions over the Sim's state. */
export type Find =
  | 'bills' | 'coins' | 'wallet' | 'purse' | 'keys' | 'phone' | 'pager' | 'player' | 'camera' | 'shades' | 'smokes' | 'lighter' | 'gum' | 'candy' | 'pills'
  | 'perfume' | 'lipstick' | 'mirror' | 'brush' | 'book' | 'umbrella' | 'card' | 'pass' | 'pen' | 'tissues' | 'receipt' | 'photo'
  | 'watch' | 'ring' | 'necklace';
/**
 * value: dollars at a pawn shop, 0 for things nobody wants. pocket and bag: how often it turns up there. worn: only handed over, never lifted.
 * heft: seconds it takes to ease out. wide: how much room it takes, as a share of the opening. noise: how much it gives away. art: see src/ui/icons.ts.
 */
export interface FindSpec { name: string; value: number; pocket: number; bag: number; worn?: number; heft: number; wide: number; noise: number; heal?: number; color: number; art: string }
const f = (name: string, value: number, pocket: number, bag: number, heft: number, wide: number, noise: number, color: number, art: string, more: Partial<FindSpec> = {}): FindSpec => ({ name, value, pocket, bag, heft, wide, noise, color, art, ...more });
export const FINDS: Record<Find, FindSpec> = {
  bills: f('Loose bills', 0, 9, 7, 0.8, 0.11, 0.7, 0x5ac070, '25c62 26c11 66443 77224 35a11'),
  coins: f('Loose change', 0, 8, 6, 1, 0.12, 1.8, 0xd8b050, '38552 39313 85552 86313 8a552 8b313'),
  wallet: f('Wallet', 4, 9, 4, 1.5, 0.15, 0.9, 0x8a5a38, '35a82 36a13 3a611 99431 a9114'),
  purse: f('Coin purse', 4, 0, 8, 1.4, 0.15, 1, 0xc04a6a, '46862 37a52 47811 64113 94113 56213'),
  keys: f('House keys', 0, 7, 7, 1.1, 0.12, 2.2, 0xb8c0c8, '34552 45330 78223 9a223 ac223 8a111 bc112'),
  phone: f('Phone', 26, 6, 7, 1.3, 0.12, 0.9, 0x5a6a88, '52692 63453 74234 6a113 8a113 a9113 6c113 8c113'),
  pager: f('Pager', 9, 3, 2, 0.9, 0.11, 0.9, 0x606870, '35a62 36634 b6113 b8113 39a11'),
  player: f('Disc player', 20, 0, 4, 1.8, 0.19, 1.1, 0x6a8ac8, '34a92 45862 56643 77220 3c411'),
  camera: f('Pocket camera', 14, 0, 4, 1.4, 0.15, 1, 0xd0a040, '35a72 36a11 67442 78224 b5113 54311'),
  shades: f('Sunglasses', 7, 3, 5, 1, 0.13, 0.9, 0x484c58, '26c11 27541 97541 38214 a8214'),
  smokes: f('Cigarettes', 4, 5, 4, 0.9, 0.11, 0.7, 0xd05040, '45892 45833 53214 82314 69413'),
  lighter: f('Lighter', 2, 5, 3, 0.7, 0.08, 0.8, 0x40a0c0, '66592 65221 75111 73223 72114'),
  gum: f('Pack of gum', 0, 6, 6, 0.7, 0.09, 0.9, 0x60d0a0, '37b42 37233 69413 b7231', { heal: 4 }),
  candy: f('Candy bar', 0, 3, 5, 0.9, 0.12, 1.3, 0xc06030, '27c52 28833 25223 c5223 5a411', { heal: 10 }),
  pills: f('Headache pills', 0, 2, 5, 0.8, 0.1, 1.9, 0xe06060, '55692 53623 57634 78221', { heal: 18 }),
  perfume: f('Perfume', 9, 0, 5, 1.2, 0.12, 1, 0xd090c0, '37a62 38433 74232 72211 a8223'),
  lipstick: f('Lipstick', 0, 1, 6, 0.6, 0.08, 0.8, 0xd03050, '68471 68113 65332 63232 63113'),
  mirror: f('Pocket mirror', 2, 0, 4, 0.9, 0.12, 1, 0xa0b8d0, '35a92 46772 57533 57224'),
  brush: f('Hairbrush', 0, 0, 4, 1.4, 0.16, 1, 0x9060a0, '25872 26633 a7311 98611 27121'),
  book: f('Paperback', 1, 0, 5, 1.9, 0.19, 0.9, 0x5080a0, '43992 44113 65513 67311 4b914'),
  umbrella: f('Umbrella', 2, 0, 3, 2.1, 0.17, 1.1, 0x5060b0, '37a42 48813 28114 d8221 e9131'),
  card: f('Business card', 0, 4, 4, 0.5, 0.09, 0.6, 0xe0dcd0, '26c73 38511 3a711 b8221'),
  pass: f('Bus pass', 1, 4, 5, 0.5, 0.09, 0.6, 0x50a0d0, '26c82 27c13 39434 a9211 3b611'),
  pen: f('Pen', 0, 3, 5, 0.5, 0.07, 0.6, 0x4060c0, '27a32 27213 c8121 d8111 57112'),
  tissues: f('Tissues', 0, 4, 6, 0.6, 0.11, 0.9, 0xe8e8f0, '36a72 64424 75213 39a11'),
  receipt: f('Old receipt', 0, 6, 6, 0.4, 0.08, 0.8, 0xe8e4d8, '52693 64411 66311 68411 6a211'),
  photo: f('Family photo', 0, 2, 2, 0.4, 0.09, 0.5, 0xc0a080, '33a93 44861 56223 96223 58421'),
  watch: f('Wristwatch', 34, 0, 0, 1, 0.1, 1, 0xc8b070, '61432 6c432 45882 56663 78111 76121', { worn: 5 }),
  ring: f('Ring', 42, 0, 0, 1, 0.1, 1, 0xf0c848, '56662 67440 74222 72224', { worn: 2 }),
  necklace: f('Necklace', 30, 0, 0, 1, 0.1, 1, 0xf0d060, '33122 c3122 45122 b5122 57222 97222 79222 7b223', { worn: 2 }),
};
export const FIND_KEYS = Object.keys(FINDS) as Find[];
/** Most stolen bits and pieces the player can carry. */
/** Base found-item slots without a backpack (smaller than base Pockets 24); backpacks expand this. */
export const LOOT_ROOM = 12;
export const lootCap = (sim: Sim) => LOOT_ROOM + bagBonus(sim).loot;
/** Days before somebody has anything worth taking on them again. */
const REFILL = 2;
/** What each kind of shop takes, and how well it pays. */
const TAKES: Partial<Record<BizKind, { pay: number; only?: Find[] }>> = { pawn: { pay: 1 }, jewelry: { pay: 1.3, only: ['watch', 'ring', 'necklace'] }, phones: { pay: 1.2, only: ['phone', 'pager', 'player', 'camera'] } };

/** One thing on somebody. `cash` is the money in it, and `place` the home a key opens. */
export interface Thing { kind: Find; cash: number; place?: number }
/** A stolen thing, and whose it was: a person's number, or -1. */
export interface Loot { kind: Find; from: number; place?: number }
export interface Mark { person: Person | null; kind: string; bag: boolean; district: number }

const ok = (text: string): Result => ({ ok: true, text }), no = (text: string): Result => ({ ok: false, text });
const cash = (n: number) => `$${Math.round(n).toLocaleString('en-US')}`;
const bump = (sim: Sim, k: string, n = 1) => { sim.state.stats[k] = (sim.state.stats[k] ?? 0) + n; };

export interface Street { /** Small stolen things in the player's pockets. */ loot: Loot[]; /** The day each person was last robbed, by their number. */ picked: Record<number, number> }
export const street = {
  fresh: (): Street => ({ loot: [], picked: {} }),
  busted: sim => { if (arrestTerms(sim).takes === 'nothing') return undefined; const n = mine(sim).loot.length; mine(sim).loot = []; return n ? `They also kept ${n} stolen ${n === 1 ? 'thing' : 'things'}.` : undefined; },
} satisfies Feature<Street>;
const mine = (sim: Sim): Street => sim.state.x.street;

/** Where somebody lives: one of the homes in their building, or nothing if it has none. */
export function homeOf(sim: Sim, p: Person): number | undefined {
  // Gang members carry the key to their safehouse.
  if (p.job === 'gang') return unitOf(sim.city, p.lot) ? p.lot : undefined;
  const units = [...planOf(sim.city, lotOf(p.lot)).units.values()].filter(u => ['flat', 'studio', 'loft', 'penthouse'].includes(u.kind));
  return units.length ? (units.find(u => u.place === p.lot) ?? units[p.id % units.length]).place : undefined;
}
/** Whether somebody was cleaned out too recently to have anything on them. */
export const isEmptied = (sim: Sim, p: Person | null) => !!p && (mine(sim).picked[p.id] ?? -9) > sim.state.day - REFILL;

/** Fills somebody's pockets or bag with everyday things. Richer districts mean fuller wallets, never stranger ones. */
export function rollPockets(sim: Sim, m: Mark, rand: () => number = Math.random): Thing[] {
  if (isEmptied(sim, m.person)) return [];
  const rich = sim.state.wealth[m.district] ?? 1, int = (a: number, b: number) => a + Math.floor(rand() * (b - a + 1)), out: Thing[] = [], where = m.bag ? 'bag' : 'pocket';
  const home = m.person ? homeOf(sim, m.person) : undefined, pool = FIND_KEYS.filter(k => FINDS[k][where] && (k !== 'keys' || home !== undefined));
  for (let n = m.bag ? int(5, 7) : int(3, 5); n > 0 && pool.length; n--) {
    let at = rand() * pool.reduce((a, k) => a + FINDS[k][where], 0), i = 0; while (i < pool.length - 1 && (at -= FINDS[pool[i]][where]) > 0) i++;
    const kind = pool.splice(i, 1)[0];
    // Nobody carries both a wallet and a purse.
    if (kind === 'wallet' || kind === 'purse') { const j = pool.indexOf(kind === 'wallet' ? 'purse' : 'wallet'); if (j >= 0) pool.splice(j, 1); }
    const money = kind === 'bills' ? int(2, 16) * rich : kind === 'coins' ? int(1, 4) : kind === 'wallet' ? int(6, 46) * rich : kind === 'purse' ? int(4, 32) * rich : 0;
    out.push({ kind, cash: Math.max(money ? 1 : 0, Math.round(money)), ...(kind === 'keys' ? { place: home } : {}) });
  }
  return out;
}
/** Jewelry somebody is wearing. It only changes hands when they are made to take it off. */
export function rollWorn(sim: Sim, m: Mark, rand: () => number = Math.random): Thing[] {
  if (isEmptied(sim, m.person)) return [];
  return FIND_KEYS.filter(k => rand() * 14 < (FINDS[k].worn ?? 0) * (sim.state.wealth[m.district] ?? 1)).map(kind => ({ kind, cash: 0 }));
}

/** The player gets one thing. Money goes straight to cash, and things nobody wants are dropped. */
export function keep(sim: Sim, t: Thing, from: Person | null): Result {
  const s = sim.state, { loot, picked } = mine(sim), spec = FINDS[t.kind]; if (from) picked[from.id] = s.day;
  s.dirty += t.cash; bump(sim, 'lifted');
  if (t.kind === 'bills' || t.kind === 'coins') return ok(`${spec.name}, ${cash(t.cash)}`);
  // Jewelry is a thing of its own: it can be worn, stashed or sold.
  if (t.kind === 'ring' || t.kind === 'necklace' || t.kind === 'watch') { s.bag[`j_${t.kind}`]++; return ok(`${spec.name}`); }
  const inside = t.cash ? ` with ${cash(t.cash)} in it` : '';
  if (!spec.value && !spec.heal && t.kind !== 'keys') return ok(`${spec.name}. Not worth keeping`);
  if (loot.length >= lootCap(sim)) return ok(`${spec.name}${inside}. You can't carry any more, so you let it go`);
  loot.push({ kind: t.kind, from: from?.id ?? -1, ...(t.place !== undefined ? { place: t.place } : {}) });
  return ok(`${spec.name}${inside}${t.place !== undefined ? ` for ${sim.lotName(t.place)}` : ''}`);
}
/** Sells one piece of jewelry out of the pockets. */
export function sellJewelry(sim: Sim, b: Biz, item: Item): Result {
  const pay = jewelryPrice(sim, b, item); if (!pay || sim.state.bag[item] < 1) return no('Nothing they want.');
  if (isStraight(sim, b) && ['j_ring', 'j_necklace', 'j_watch'].includes(item)) return no("They won't buy without knowing where it came from.");
  sim.state.bag[item]--; sim.state.dirty += pay; bump(sim, 'earned', pay); return ok(`${ITEMS[item].name} for ${cash(pay)}.`);
}
/** Eat, chew or swallow one of these. */
export function consume(sim: Sim, kind: Find): Result {
  const s = sim.state, { loot } = mine(sim), i = loot.findIndex(l => l.kind === kind), heal = FINDS[kind].heal; if (i < 0 || !heal) return no('Nothing happens.');
  loot.splice(i, 1); s.health = Math.min(100, s.health + heal); return ok('That helps.');
}
/** Whatever food is carried, the plainest first, so that a meal to go and its boost are kept for last. */
export function eatAny(sim: Sim): Result {
  if (sim.carrying('snacks') >= 1) return sim.eat();
  const sweet = (['candy', 'gum'] as Find[]).find(k => mine(sim).loot.some(l => l.kind === k)); if (sweet) return consume(sim, sweet);
  let last = no('Nothing to eat.');
  for (let i = 0; i < takeout(sim).length; i++) { last = eatTakeout(sim, i); if (last.ok) break; }
  return last;
}
/** Stolen things of somebody's that could be handed back to them. */
export const owedTo = (sim: Sim, p: Person) => mine(sim).loot.filter(l => l.from === p.id && ['wallet', 'purse', 'phone', 'keys'].includes(l.kind));
/** "You dropped this." They never find out who took it. */
export function handBack(sim: Sim, p: Person): Result {
  const l = owedTo(sim, p)[0]; if (!l) return no('You have nothing of theirs.');
  mine(sim).loot.splice(mine(sim).loot.indexOf(l), 1); const name = FINDS[l.kind].name.toLowerCase();
  sim.feel(p, 5, `You handed back their ${name}`); bump(sim, 'returned');
  return ok(`"My ${name}! I thought that was gone for good."`);
}
export const hasKey = (sim: Sim, place: number) => mine(sim).loot.find(l => l.place === place);

/** What a shop would pay for the stolen things it takes. */
export function pawnQuote(sim: Sim, b: Biz) {
  const t = isStraight(sim, b) ? undefined : TAKES[sim.kind(b)], things = t ? mine(sim).loot.filter(l => FINDS[l.kind].value && (!t.only || t.only.includes(l.kind))) : [];
  return { takes: !!t, n: things.length, pay: Math.round(things.reduce((a, l) => a + FINDS[l.kind].value * t!.pay, 0)) };
}
export function pawn(sim: Sim, b: Biz): Result {
  const { n, pay } = pawnQuote(sim, b), only = TAKES[sim.kind(b)]?.only; if (!n) return no('You have nothing they want.');
  mine(sim).loot = mine(sim).loot.filter(l => !FINDS[l.kind].value || (!!only && !only.includes(l.kind)));
  sim.state.dirty += pay; bump(sim, 'earned', pay); return ok(`${n} ${n === 1 ? 'thing' : 'things'} for ${cash(pay)}, and no questions.`);
}

// ---------- the odds ----------
/** 0 to 1: how practised the player is at lifting things. */
export const touchOf = (sim: Sim) => Math.min(1, (sim.state.stats.lifted ?? 0) / 60);
/** 0 to 1: how much somebody has their guard up against a thief. Police heat makes a whole district hold on to its bags, and a well-dressed player worries people less. */
export function waryOf(sim: Sim, m: Mark, crouched = false) {
  const burnt = m.person?.memory.some(q => q.text === CAUGHT || q.text === MUGGED) ? 0.3 : 0;
  return clamp(sim.state.heat[m.district] / 220 + burnt + (m.kind === 'cop' ? 0.35 : m.kind === 'goon' ? 0.25 : 0) - (crouched ? 0.08 : 0) - (charm(sim) - 1) * 0.4, 0, 0.8);
}
export const CAUGHT = 'They caught your hand in their pocket', MUGGED = 'You mugged them';
/** How frightening each weapon is: fists, bat, pistol. */
const THREAT = [0.42, 0.68, 0.94];
/** 0 to 1: how likely somebody is to stand up to a mugger. Every person has a temper of their own. */
export function nerveOf(sim: Sim, m: Mark, look: number, weapon: number, alone: boolean) {
  const own = ((Math.imul(look | 0, 2654435761) >>> 0) % 1000) / 1000, name = Math.min(0.2, sim.corners(0) * 0.012 + (sim.state.stats.muggings ?? 0) * 0.004), hour = sim.state.hour, dark = hour < 6 || hour > 20 ? 0.05 : 0;
  return clamp(1 - THREAT[weapon] - name - dark + own * 0.3 + (m.kind === 'goon' ? 0.35 : 0) + (alone ? -0.05 : 0.08) - (m.person ? (sim.bend('scare', m.person) - 1) * 0.3 : 0), 0.03, 0.95);
}
export type Stand = 'yield' | 'run' | 'fight';
/** What somebody does when they are told to hand it over. */
export function standOff(nerve: number, weapon: number, tough: boolean, rand: () => number = Math.random): Stand {
  if (rand() >= nerve) return 'yield';
  return rand() < (tough ? 0.9 : [0.5, 0.3, 0.12][weapon]) ? 'fight' : 'run';
}
/** Bookkeeping for a mugging that got as far as somebody handing things over. */
export function mugged(sim: Sim, p: Person | null, district: number) { if (p) { mine(sim).picked[p.id] = sim.state.day; sim.feel(p, -18, MUGGED); } sim.crime(district, 7); bump(sim, 'muggings'); }
