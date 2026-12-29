import type { Reg } from './registration';
import { exchangeValue, repairCost, type Rough } from './carworth';
import { money } from '../core/money';
import { clamp } from '../core/rng';
import { ITEMS, type Item } from './data';
import type { Harm } from './damage';
import type { Feature } from './features';
import { law } from './laws';
import { workWorth, type Tune } from './tune';
import type { Biz, Person, Result, Sim } from './sim';

/** The player's own state: how tired they are, what they wear, and what an arrest costs them. Rules and numbers only, no rendering. */
export type ArrestLevel = 'easy' | 'medium' | 'hard';
export type Slot = 'top' | 'shoes' | 'chain' | 'watch' | 'bag' | 'mask' | 'armor' | 'gloves';
export interface Self {
  /** 0 worn out, 100 rested. */ energy: number; /** Coffees and meals since the last sleep. Each one helps less than the last. */ cups: number;
  worn: Partial<Record<Slot, PieceId>>; closet: PieceId[]; /** 0 filthy, 1 fresh from the laundromat. */ clean: number; /** A haircut looks sharp until this day. */ cut: number;
  /** Style of the car the player is in or standing by. The street keeps it up to date. */ car: number;
  /** The car that was bought, not stolen, and where it stands. */ ride: Ride | null; arrest: ArrestLevel;
  /** The hour somebody last tried to rob the player in the street. */ jumped?: number;
  /** What the last good meal is doing for the player, and the hour it wears off. */ fed?: { dish: DishId; until: number } | null;
  /** Meals bought to go and not yet eaten, under the name the shop sold them by. */ takeout?: Takeout[];
  /** Punches landed on a bag towards the next warm up, and the hour a warm up wears off. */ reps?: number; warm?: number;
}
export interface Ride { kind: string; color: number; damage: number; /** Where the damage is. */ harm?: Harm; x: number; z: number; /** Set when it was left up a parking garage. */ y?: number; yaw: number; /** Paint, rims and parts: see tune.ts. */ tune?: Tune; /** What was paid for it, on a car bought used, and the worn look it came with. See carworth.ts. */ paid?: number; rough?: Rough; /** The damage it had when it was bought. */ bad?: number; /** Registration and new papers, see registration.ts. */ reg?: Reg }

// ---------- energy ----------
export const ENERGY = {
  /** At or below these: tired, then worn out. */ tired: 35, spent: 15,
  /** An hour awake. */ hour: 2.6,
  /** A second of sprinting, then one slide, climb, jump and swing. */ sprint: 0.1, slide: 1, climb: 1.5, jump: 0.3, swing: 0.4,
  /** Standing still gets the breath back, but only this far, so nobody is ever stuck behind a fence. */ breath: 20, breathe: 1,
  coffee: 25, meal: 15, snack: 6, sofa: 20, /** How much each cup leaves of what the next would give. */ wear: 0.75,
};
export const COFFEE = 5, MEAL = 14, MEAL_HEALTH = 30, WASH = 12, HAIRCUT = 25, VALET = 40;

// ---------- sleep and rest ----------
/** What an hour in bed or on a sofa gives back. `most` is the longest that can be picked by the hour. */
export const REST = { bed: { energy: 25, health: 35, most: 12 }, sofa: { energy: ENERGY.sofa, health: 25, most: 8 }, /** Sleeping this long, or waking up full, clears the coffees. */ clears: 4 };
export type RestSpot = 'bed' | 'sofa';
/** Hours left until 7 in the morning. */
export const untilMorning = (hour: number) => (hour < 7 ? 7 - hour : 31 - hour);
/** How the player gets up after so long. Time on a sofa is spent awake, so it tires a little as well. */
export function restedAfter(energy: number, health: number, spot: RestSpot, hours: number) {
  const r = REST[spot], left = spot === 'bed' ? energy : Math.max(0, energy - ENERGY.hour * hours);
  return { energy: Math.min(100, left + r.energy * hours), health: Math.min(100, health + r.health * hours) };
}

// ---------- meals ----------
/** Each dish does one thing for a while. Only the last one counts, so it is worth choosing for what comes next. */
export interface Dish { name: string; cost: number; health: number; energy: number; /** In-game hours it lasts. */ hours: number; boost: string; does: string; at: ('diner' | 'bar' | 'corner')[] }
export const DISHES = {
  burger: { name: 'Burger and fries', cost: MEAL, health: MEAL_HEALTH, energy: ENERGY.meal, hours: 6, boost: 'Heavy hands', does: 'punches and swings hit 35% harder', at: ['diner', 'bar'] },
  noodles: { name: 'Noodle soup', cost: 12, health: 25, energy: ENERGY.meal, hours: 6, boost: 'Steady hands', does: 'locks, wires and machine work are 20% easier', at: ['diner', 'corner'] },
  pancakes: { name: 'Pancake stack', cost: 11, health: 15, energy: 22, hours: 5, boost: 'Light feet', does: 'sprint 12% faster without tiring', at: ['diner'] },
  steak: { name: 'Steak dinner', cost: 28, health: 50, energy: ENERGY.meal, hours: 6, boost: 'Iron gut', does: 'take 30% less damage', at: ['diner', 'bar'] },
  pie: { name: 'Pie at the counter', cost: 9, health: 10, energy: 8, hours: 6, boost: 'Good mood', does: 'people warm to you 20% faster', at: ['diner'] },
} satisfies Record<string, Dish>;
export type DishId = keyof typeof DISHES;
export const DISH_KEYS = Object.keys(DISHES) as DishId[];
export const dish = (id: DishId): Dish => DISHES[id];
/** The dish still working, and the hours it has left. */
export function fedOn(sim: Sim): { id: DishId; left: number } | null { const f = me(sim).fed, left = f ? f.until - sim.now() : 0; return f && left > 0 ? { id: f.dish, left } : null; }
/** Food in a bag keeps until it is eaten. It takes its own room, not the pockets'. */
export interface Takeout { dish: DishId; name: string }
export const TAKEOUT = 4;
export const takeout = (sim: Sim): Takeout[] => me(sim).takeout ?? [];
const has = (sim: Sim, id: DishId) => fedOn(sim)?.id === id;
/** What each boost does to the numbers. */
export const hitPower = (sim: Sim) => (has(sim, 'burger') ? 1.35 : 1) * (warmFor(sim) ? BAG.hit : 1), toughness = (sim: Sim) => (has(sim, 'steak') ? 0.7 : 1) * armorBonus(sim).dmg, fleet = (sim: Sim) => (has(sim, 'pancakes') ? 1.12 : 1);
/** 0 fit, 1 tired (no sliding, slower sprint), 2 worn out (no sprinting or climbing either). */
export type Fatigue = 0 | 1 | 2;
export const fatigueOf = (energy: number): Fatigue => (energy <= ENERGY.spent ? 2 : energy <= ENERGY.tired ? 1 : 0);
/** How steady the hands are: 1 when rested, 0.6 when there is nothing left. Mini games multiply what has to be hit by this. */
export const steady = (energy: number) => 0.6 + 0.4 * clamp(energy / ENERGY.tired, 0, 1);

// ---------- style ----------
export interface Piece { name: string; slot: Slot; style: number; cost: number; /** Kinds of shop that sell it on the public rack. */ at: ('streetwear' | 'jewelry' | 'pawn' | 'garden' | 'corner')[]; color: number; /** Your own goods that can be worn instead of sold. */ from?: Item; /** Jewelry is a thing you can hold: this is what it is in your pocket or on a rack. */ item?: Item; /** Extra pocket / found capacity when worn (backpacks). */ pocket?: number; loot?: number; /** Multiplier extending police alarm / witness call response & camera spotting (facemasks). */ alertDelay?: number; /** Prevents cameras from identifying you to shop owners. */ hideId?: boolean; /** Heat multiplier on alarms/bust-ups while worn. */ heatMult?: number; /** Incoming attack damage multiplier while worn (bulletproof vests). */ armorDmg?: number; /** Prevents leaving fingerprint evidence. */ noPrints?: boolean; /** Mini-game steadiness multiplier (tactical gloves). */ steadyBonus?: number; /** Minimum trust required to buy under the counter at a pawn shop (not sold on normal racks). */ shadyTrust?: number; /** Short perk note shown in shops and on the Me screen. */ perk?: string }
const pc = (name: string, slot: Slot, style: number, cost: number, at: Piece['at'], color: number, from?: Item, item?: Item, pocket?: number, loot?: number): Piece => ({ name, slot, style, cost, at, color, from, item, pocket, loot });
const maskPc = (name: string, cost: number, at: Piece['at'], color: number, item: Item, alertDelay: number, hideId: boolean, heatMult: number, perk: string, shadyTrust?: number): Piece => ({ name, slot: 'mask', style: 0, cost, at, color, item, alertDelay, hideId, heatMult, perk, shadyTrust });
const armorPc = (name: string, cost: number, color: number, item: Item, armorDmg: number, shadyTrust: number, perk: string): Piece => ({ name, slot: 'armor', style: 0, cost, at: [], color, item, armorDmg, shadyTrust, perk });
const glovesPc = (name: string, cost: number, at: Piece['at'], color: number, item: Item, steadyBonus: number, perk: string, shadyTrust?: number): Piece => ({ name, slot: 'gloves', style: 0, cost, at, color, item, noPrints: true, steadyBonus, perk, shadyTrust });
export const PIECES = {
  tee: pc('Plain tee', 'top', 10, 0, [], 0x54555c), knockoff: pc('Bootleg t-shirt', 'top', 14, 0, [], 0xe05a7a, 'knockoffs'), hoodie: pc('Heavy hoodie', 'top', 15, 60, ['streetwear'], 0x3b5238), track: pc('Tracksuit', 'top', 19, 160, ['streetwear'], 0x2c425f),
  leather: pc('Leather jacket', 'top', 23, 380, ['streetwear', 'pawn'], 0x2a211d), puffer: pc('Designer puffer', 'top', 28, 850, ['streetwear'], 0xb0402a), suit: pc('Tailored suit', 'top', 34, 1800, ['streetwear'], 0x24262c),
  worn: pc('Worn trainers', 'shoes', 8, 0, [], 0xb09468), trainers: pc('Fresh trainers', 'shoes', 12, 90, ['streetwear'], 0xe2ded6), limited: pc('Limited trainers', 'shoes', 17, 320, ['streetwear'], 0xd03a34), loafers: pc('Italian loafers', 'shoes', 21, 750, ['streetwear'], 0x3a2218),
  daypack: pc('Canvas backpack', 'bag', 3, 55, ['streetwear', 'pawn'], 0x5c6858, undefined, undefined, 8, 6),
  slingbag: pc('Street sling pack', 'bag', 7, 140, ['streetwear'], 0x2a2e38, undefined, undefined, 12, 10),
  duffelbag: pc('Designer backpack', 'bag', 12, 420, ['streetwear'], 0x6b3c2c, undefined, undefined, 18, 16),
  bandana: maskPc('Bandana', 35, ['streetwear', 'pawn'], 0x2a2e38, 'g_bandana', 1.25, false, 1.0, '+25% police alert & alarm delay'),
  skimask: maskPc('Ski mask', 95, [], 0x1c2026, 'g_skimask', 1.45, true, 0.9, '+45% police alert delay · hides ID from cameras', 5),
  balaclava: maskPc('Tactical balaclava', 240, [], 0x14181e, 'g_balaclava', 1.65, true, 0.75, '+65% police alert delay · hides ID · -25% alarm heat', 12),
  kevlar: armorPc('Concealed vest', 420, 0x262c34, 'g_kevlar', 0.72, 5, '-28% attack & gunshot damage'),
  platevest: armorPc('Heavy tactical vest', 980, 0x161a20, 'g_platevest', 0.52, 15, '-48% attack & gunshot damage'),
  workgloves: glovesPc('Work gloves', 25, ['corner', 'garden'], 0x8a6c44, 'g_workgloves', 1.0, 'Prevents fingerprints on locks & scenes'),
  tacgloves: glovesPc('Tactical gloves', 120, [], 0x1e2228, 'g_tacgloves', 1.15, 'Prevents fingerprints · +15% steadier bypass & lockpick', 5),
  fake: pc('Fake chain', 'chain', 7, 0, [], 0xe8c860, 'chains', 'j_fake'), silver: pc('Silver chain', 'chain', 9, 350, ['jewelry', 'pawn'], 0xc8ccd4, undefined, 'j_silver'), gold: pc('Gold chain', 'chain', 14, 1500, ['jewelry'], 0xf0b830, undefined, 'j_gold'), diamond: pc('Diamond chain', 'chain', 20, 5200, ['jewelry'], 0xd8f0ff, undefined, 'j_diamond'),
  necklace: pc('Found necklace', 'chain', 8, 0, [], 0xf0d060, undefined, 'j_necklace'),
  digital: pc('Digital watch', 'watch', 4, 60, ['jewelry', 'pawn'], 0x303438, undefined, 'j_digital'), steel: pc('Steel watch', 'watch', 8, 700, ['jewelry'], 0xb8bcc4, undefined, 'j_steel'), goldwatch: pc('Gold watch', 'watch', 12, 2800, ['jewelry'], 0xf0b830, undefined, 'j_goldwatch'), iced: pc('Iced out watch', 'watch', 16, 7500, ['jewelry'], 0xd8f0ff, undefined, 'j_iced'),
  oldwatch: pc('Found watch', 'watch', 6, 0, [], 0xc8b070, undefined, 'j_watch'),
} satisfies Record<string, Piece>;
export type PieceId = keyof typeof PIECES;
export const PIECE_KEYS = Object.keys(PIECES) as PieceId[];
export const piece = (id: PieceId): Piece => PIECES[id];
export const SLOTS: Slot[] = ['mask', 'armor', 'gloves', 'top', 'shoes', 'bag', 'chain', 'watch'];
/** Extra pocket & found-item capacity granted by a worn backpack. */
export function bagBonus(sim: Sim): { pocket: number; loot: number } {
  const id = sim.state.x.needs?.worn?.bag;
  const p = id ? PIECES[id] : undefined;
  return { pocket: p?.pocket ?? 0, loot: p?.loot ?? 0 };
}
/** Police alert / alarm delay & stealth benefits granted by a worn facemask. */
export function maskBonus(sim: Sim): { delay: number; hideId: boolean; heat: number; name: string | null } {
  const id = sim.state.x.needs?.worn?.mask;
  const p = id ? PIECES[id] : undefined;
  return { delay: p?.alertDelay ?? 1, hideId: !!p?.hideId, heat: p?.heatMult ?? 1, name: p?.name ?? null };
}
/** Incoming attack damage reduction granted by a worn bulletproof vest. */
export function armorBonus(sim: Sim): { dmg: number; name: string | null } {
  const id = sim.state.x.needs?.worn?.armor;
  const p = id ? PIECES[id] : undefined;
  return { dmg: p?.armorDmg ?? 1, name: p?.name ?? null };
}
/** Fingerprint prevention and mini-game steadiness granted by worn gloves. */
export function glovesBonus(sim: Sim): { noPrints: boolean; steady: number; name: string | null } {
  const id = sim.state.x.needs?.worn?.gloves;
  const p = id ? PIECES[id] : undefined;
  return { noPrints: !!p?.noPrints, steady: p?.steadyBonus ?? 1, name: p?.name ?? null };
}

/** What a car says about whoever steps out of it. A stolen one says a little less, and dents say something else. */
export const CAR_STYLE: Record<string, number> = { limo: 25, coupe: 18, vintage: 15, offroad: 12, cruiser: 10, pickup: 7, sedan: 6, wagon: 4, hatch: 3, van: 1, taxi: 1, roadster: 8, sportbike: 16, steambike: 14, gt: 22, luxsuv: 18, lowrider: 16, compact: 10, trail: 8, hearse: 5, minivan: 3, armored: 4, tow: 2, ambulance: 2, boxtruck: 1 };
export const carStyle = (kind: string, damage: number, bought: boolean) => (CAR_STYLE[kind] ?? 0) * (1 - Math.min(1, damage)) * (bought ? 1 : 0.6);
/** Cars that can be bought with clean money at a garage. */
export const SHOWROOM: { kind: string; cost: number }[] = [{ kind: 'roadster', cost: 900 }, { kind: 'cruiser', cost: 2200 }, { kind: 'steambike', cost: 2600 }, { kind: 'lowrider', cost: 2800 }, { kind: 'offroad', cost: 2900 }, { kind: 'vintage', cost: 3400 }, { kind: 'compact', cost: 3600 }, { kind: 'sportbike', cost: 3800 }, { kind: 'coupe', cost: 4600 }, { kind: 'luxsuv', cost: 6200 }, { kind: 'gt', cost: 7200 }, { kind: 'limo', cost: 8800 }];
export const TRADE_IN = 0.5;

/** How people take to somebody by their looks. `gain` and `loss` scale changes of trust, and `hello` is what a first meeting is worth. */
export interface Rank { from: number; name: string; gain: number; loss: number; hello: number }
export const RANKS: Rank[] = [
  { from: 0, name: 'Scruffy', gain: 0.8, loss: 1.2, hello: -2 }, { from: 12, name: 'Ordinary', gain: 1, loss: 1, hello: 0 }, { from: 35, name: 'Sharp', gain: 1.15, loss: 0.9, hello: 2 },
  { from: 60, name: 'Fly', gain: 1.3, loss: 0.8, hello: 4 }, { from: 85, name: 'Legend', gain: 1.45, loss: 0.7, hello: 6 },
];
export const rankOf = (style: number): Rank => RANKS.reduce((a, r) => (style >= r.from ? r : a));
export const HAIRCUT_STYLE = 6, HAIRCUT_DAYS = 6, /** Dirt lost from clothes a day, and never below this. */ GRIME = 0.05, FILTHY = 0.3;
export function styleOf(s: Pick<Self, 'worn' | 'clean' | 'cut'>, day: number, car = 0): number {
  let n = s.cut > day ? HAIRCUT_STYLE : 0;
  for (const slot of SLOTS) { const id = s.worn[slot]; if (id) n += piece(id).style * (slot === 'top' || slot === 'shoes' ? s.clean : 1); }
  return Math.round(clamp(n + car, 0, 100));
}

// ---------- arrests ----------
export interface Arrest { name: string; /** Share of cash lost. */ cash: number; takes: 'nothing' | 'illegal' | 'all'; /** Hours in a cell. */ hours: number; /** How fast the cuffs go on. */ cuffing: number; note: string }
export const ARRESTS: Record<ArrestLevel, Arrest> = {
  easy: { name: 'Easy', cash: 0.1, takes: 'nothing', hours: 2, cuffing: 0.75, note: 'Lose 10% of your cash. You keep everything you carry.' },
  medium: { name: 'Medium', cash: 0.3, takes: 'illegal', hours: 3, cuffing: 1, note: 'Lose 30% of your cash and all contraband you carry.' },
  hard: { name: 'Hard', cash: 1, takes: 'all', hours: 8, cuffing: 1.2, note: 'Lose all your cash, everything you carry and your weapons. Only the bank is safe.' },
};

/** Fatigue, style, and how hard arrests hit. */
export const needs = {
  fresh: (): Self => ({ energy: 100, cups: 0, worn: { top: 'tee', shoes: 'worn' }, closet: [], clean: 1, cut: 0, car: 0, ride: null, arrest: 'medium' }),
  flow: (sim, hours) => tire(sim, ENERGY.hour * hours),
  day: sim => soil(sim, GRIME),
  // There is a bench in the cell, and a bed on the ward.
  busted: sim => { me(sim).energy = Math.max(me(sim).energy, 50); if (me(sim).arrest === 'hard') me(sim).takeout = []; },
  downed: sim => { me(sim).energy = Math.max(me(sim).energy, 60); soil(sim, 0.15); },
} satisfies Feature<Self>;

const ok = (text: string): Result => ({ ok: true, text }), no = (text: string): Result => ({ ok: false, text });
export const me = (sim: Sim): Self => sim.state.x.needs;

// ---------- what the rest of the game asks ----------
/** How steady the player's hands are: 1 is normal, down to 0.6 when worn out. Every game of dexterity multiplies what has to be hit by this. */
export const dexterity = (sim: Sim): number => steady(me(sim).energy) * (has(sim, 'noodles') ? 1.2 : 1);
export const fatigue = (sim: Sim): Fatigue => fatigueOf(me(sim).energy);
/** What the player's body is up to right now. */
export const athletic = (sim: Sim) => { const f = fatigue(sim); return { sprint: f < 2, jump: true, slide: f < 1, climb: f < 2 }; };
/** 0 to 100. About 20 is ordinary. */
export const style = (sim: Sim) => styleOf(me(sim), sim.state.day, me(sim).car);
export const rank = (sim: Sim) => rankOf(style(sim));
/** How well people take to the player: multiplies trust they gain. 1 is normal. */
export const charm = (sim: Sim): number => rank(sim).gain * (has(sim, 'pie') ? 1.2 : 1);
/** Multiplies trust they lose. */
export const offence = (sim: Sim): number => rank(sim).loss;
/** What an arrest costs: the share of cash taken, what is taken off the player, hours held, and how fast the cuffs go on. */
export const arrestTerms = (sim: Sim) => { const a = ARRESTS[me(sim).arrest]; return { fine: a.cash, takes: a.takes, hours: a.hours, cuffing: a.cuffing }; };

// ---------- energy ----------
export function rest(sim: Sim, n: number) { const f = me(sim); f.energy = clamp(f.energy + n, 0, 100); }
export const tire = (sim: Sim, n: number) => rest(sim, -n);
/** A full night, all at once. */
export function sleepOff(sim: Sim) { const f = me(sim); f.energy = 100; f.cups = 0; }
/** Sleeps or rests for so many hours while the city carries on. */
export function restFor(sim: Sim, spot: RestSpot, hours: number) {
  const s = sim.state, energy = me(sim).energy; sim.advance(hours);
  const up = restedAfter(energy, s.health, spot, hours), f = me(sim);
  f.energy = up.energy; s.health = up.health;
  if (spot === 'bed' && (hours >= REST.clears || up.energy >= 100)) f.cups = 0;
}
/** Energy from food or drink. The more since the last sleep, the less it does. */
export function perk(sim: Sim, n: number, cups: number) { const f = me(sim); rest(sim, n * ENERGY.wear ** f.cups); f.cups += cups; }
/** Pays for something over the counter. Part of it stays in the till. */
function pay(sim: Sim, b: Biz, cost: number) { if (sim.state.dirty < cost) return false; sim.state.dirty -= cost; b.till += Math.min(cost, 300) * 0.4; return true; }
export function coffee(sim: Sim, b: Biz): Result {
  if (me(sim).energy > 95) return no("You're wide awake already.");
  if (!pay(sim, b, COFFEE)) return no(`You need ${money(COFFEE)}.`);
  perk(sim, ENERGY.coffee, 1); return ok(me(sim).cups > 3 ? 'It barely touches you now. You need to sleep.' : 'That wakes you up.');
}
const stuffed = (sim: Sim, id: DishId) => me(sim).energy > 95 && sim.state.health > 95 && (fedOn(sim)?.left ?? 0) > dish(id).hours - 2 && has(sim, id);
function digest(sim: Sim, id: DishId): Result {
  const s = sim.state, d = dish(id);
  s.health = Math.min(100, s.health + d.health); perk(sim, d.energy, 0.6); me(sim).fed = { dish: id, until: sim.now() + d.hours };
  return ok(`${d.boost}: ${d.does} for ${d.hours} hours.`);
}
export function meal(sim: Sim, b: Biz, id: DishId = 'burger'): Result {
  if (stuffed(sim, id)) return no("You couldn't eat another bite.");
  if (!pay(sim, b, dish(id).cost)) return no(`You need ${money(dish(id).cost)}.`);
  return digest(sim, id);
}
/** Pays for a meal and bags it for later. It does nothing until it is eaten. */
export function takeAway(sim: Sim, b: Biz, id: DishId, name = dish(id).name): Result {
  const bag = takeout(sim);
  if (bag.length >= TAKEOUT) return no(`You can't carry more than ${TAKEOUT} meals.`);
  if (!pay(sim, b, dish(id).cost)) return no(`You need ${money(dish(id).cost)}.`);
  me(sim).takeout = [...bag, { dish: id, name }];
  return ok(`${name} to go. It is on your Bag page.`);
}
export function eatTakeout(sim: Sim, i: number): Result {
  const bag = takeout(sim), t = bag[i];
  if (!t) return no('Nothing to eat.');
  if (stuffed(sim, t.dish)) return no("You couldn't eat another bite.");
  me(sim).takeout = bag.filter((_, k) => k !== i);
  return digest(sim, t.dish);
}

// ---------- the punching bag ----------
/** Punches that make a warm up, how long it lasts, and what it adds to every hit. */
export const BAG = { punches: 5, hours: 8, hit: 1.15 };
/** Hours of a warm up left. */
export const warmFor = (sim: Sim) => Math.max(0, (me(sim).warm ?? 0) - sim.now());
export function punchBag(sim: Sim): Result {
  const f = me(sim);
  if (warmFor(sim) > BAG.hours - 1) return ok('You are warmed up already.');
  f.reps = (f.reps ?? 0) + 1;
  if (f.reps < BAG.punches) return ok(`Punch ${f.reps} of ${BAG.punches}.`);
  f.reps = 0; f.warm = sim.now() + BAG.hours;
  return ok(`Warmed up. Your hits land ${Math.round((BAG.hit - 1) * 100)}% harder for ${BAG.hours} hours.`);
}

// ---------- looks ----------
export function soil(sim: Sim, n: number) { const f = me(sim); f.clean = clamp(f.clean - n, FILTHY, 1); }
export function wash(sim: Sim, b: Biz): Result {
  if (me(sim).clean > 0.97) return no('Your clothes are clean.');
  if (!pay(sim, b, WASH)) return no(`You need ${money(WASH)}.`);
  me(sim).clean = 1; return ok('Clean and pressed.');
}
export function haircut(sim: Sim, b: Biz): Result {
  if (me(sim).cut > sim.state.day + 1) return no('It still looks sharp.');
  if (!pay(sim, b, HAIRCUT)) return no(`You need ${money(HAIRCUT)}.`);
  me(sim).cut = sim.state.day + HAIRCUT_DAYS; return ok('Fresh cut. It lasts a few days.');
}
export const owns = (sim: Sim, id: PieceId) => me(sim).worn[piece(id).slot] === id || me(sim).closet.includes(id) || (!!piece(id).item && sim.carrying(piece(id).item!) > 0);
/** Puts something on, or takes jewelry off. Clothes go back in the closet; jewelry goes in your pocket. */
export function wear(sim: Sim, id: PieceId): Result {
  const f = me(sim), { slot, name, item } = piece(id), was = f.worn[slot];
  if (was === id) {
    if (slot === 'bag') { delete f.worn[slot]; f.closet.push(id); return ok(`Took off the ${name.toLowerCase()}.`); }
    if (!item) return no("You can't go without.");
    delete f.worn[slot]; sim.state.bag[item]++; return ok(`${name} in your pocket. You can stash it on a rack or in a safe.`);
  }
  if (item ? sim.carrying(item) < 1 : !f.closet.includes(id)) return no("You don't have that on you.");
  if (item) sim.spend(item, 1); else f.closet = f.closet.filter(x => x !== id);
  if (was) { const old = piece(was).item; if (old) sim.state.bag[old]++; else f.closet.push(was); }
  f.worn[slot] = id;
  return ok(`Wearing the ${name.toLowerCase()}. Style ${style(sim)}.`);
}
export function buyPiece(sim: Sim, b: Biz, id: PieceId): Result {
  if (owns(sim, id)) return no('You already have one.');
  const p = piece(id), kind = sim.kind(b);
  if (!(p.at as string[]).includes(kind) && !(p.shadyTrust !== undefined && kind === 'pawn')) return no("They don't sell that.");
  if (!pay(sim, b, p.cost)) return no(`You need ${money(p.cost)}.`);
  const { item } = p; if (item) sim.state.bag[item]++; else me(sim).closet.push(id);
  return wear(sim, id);
}
/** Jewelry used to sit in the closet or among the small finds. Now it is things you carry, so an older save's moves to the pockets. */
export function pocketOldJewelry(sim: Sim) {
  const f = me(sim), bag = sim.state.bag, street = sim.state.x.street;
  for (const id of f.closet) { const { item } = piece(id); if (item) bag[item]++; }
  f.closet = f.closet.filter(id => !piece(id).item);
  for (const l of street.loot) if (l.kind === 'ring' || l.kind === 'necklace' || l.kind === 'watch') bag[`j_${l.kind}`]++;
  street.loot = street.loot.filter(l => l.kind !== 'ring' && l.kind !== 'necklace' && l.kind !== 'watch');
}
/** What a jeweler or pawn shop pays for one piece off your pocket. */
export function jewelryPrice(sim: Sim, b: Biz, item: Item): number {
  const k = sim.kind(b); if (k !== 'jewelry' && k !== 'pawn') return 0;
  const found = item === 'j_ring' || item === 'j_necklace' || item === 'j_watch';
  return Math.round(ITEMS[item].price * (found ? (k === 'jewelry' ? 1.3 : 1) : k === 'jewelry' ? 0.5 : 0.4));
}
/** Keeps one of the player's own goods to wear. */
export function wearGoods(sim: Sim, id: PieceId): Result {
  const { from } = piece(id); if (owns(sim, id)) return no('You already have one.');
  if (!from || sim.carrying(from) < 1) return no(`You have no ${from ? ITEMS[from].name.toLowerCase() : 'such thing'} on you.`);
  sim.spend(from, 1); const { item } = piece(id); if (item) sim.state.bag[item]++; else me(sim).closet.push(id); return wear(sim, id);
}
/** The first time somebody lays eyes on the player, looks do the talking. */
export function meet(sim: Sim, p: Person) {
  if (p.met) return; p.met = true;
  const { hello, name } = rank(sim); if (!hello) return;
  p.rel = clamp(p.rel + hello, -50, 50); p.memory.unshift({ day: sim.state.day, text: hello > 0 ? `You looked ${name.toLowerCase()} when you met` : 'You looked rough when you met', delta: hello }); p.memory.length = Math.min(p.memory.length, 6);
}

// ---------- a car of one's own ----------
const listed = (kind: string) => SHOWROOM.find(c => c.kind === kind)?.cost ?? 0;
/** What a car costs today, after handing in the last one. */
export function ridePrice(sim: Sim, kind: string) { return Math.max(0, Math.round(listed(kind) * law(sim).vehicles) - tradeValue(sim)); }
/** What the car the player has now is worth in part exchange, work done to it and all. */
export function tradeValue(sim: Sim) {
  const old = me(sim).ride; if (!old) return 0;
  return (old.paid === undefined ? Math.round(listed(old.kind) * TRADE_IN * (1 - old.damage)) : exchangeValue(old.kind, old.damage, old.paid)) + workWorth(old);
}
/** Bought with clean money, like property. The street decides where it is parked. */
export function buyRide(sim: Sim, kind: string): Result {
  const f = me(sim), cost = ridePrice(sim, kind);
  if (!listed(kind)) return no("They can't get one of those.");
  if (f.ride?.kind === kind) return no('You already drive one.');
  if (sim.state.bank < cost) return no(`You need ${money(cost)} in the bank.`);
  sim.state.bank -= cost; f.ride = { kind, color: sim.rng.int(0, 99), damage: 0, x: 0, z: 0, yaw: 0 };
  return ok('The papers are in your name.');
}
/** The call out, and for a car bought used, the repairs it needs as well. */
export const valetCost = (sim: Sim) => { const r = me(sim).ride; return VALET + (r?.paid === undefined ? 0 : repairCost(r.kind, r.damage)); };
/** Has the car repaired and driven round to the player. */
export function valet(sim: Sim): Result {
  const f = me(sim); if (!f.ride) return no("You don't own a car.");
  const cost = valetCost(sim); if (sim.state.dirty < cost) return no(`You need ${money(cost)}.`);
  sim.state.dirty -= cost; f.ride.damage = 0; delete f.ride.harm; delete f.ride.rough; return ok('Patched up and brought round.');
}
