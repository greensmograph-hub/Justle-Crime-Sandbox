import { money } from '../core/money';
import { clamp } from '../core/rng';
import type { Biz, Result, Sim } from './sim';
import { carStyle, me, type Ride } from './needs';

const ok = (text: string): Result => ({ ok: true, text }), no = (text: string): Result => ({ ok: false, text });

/**
 * What has been done to the player's own car or motorcycle. Everything is optional, so a stock car has none of it and
 * older saves need nothing. It is kept on the car (`Ride.tune`), and goes with it when the car is traded in.
 */
export interface Look {
  /** Index into PAINTS, and into FINISHES. */ paint?: number; finish?: number; /** How evenly it went on, 0 to 1. */ coat?: number;
  /** Indexes into STRIPES, RIMS, TINTS and NEONS. */ stripe?: number; rims?: number; tint?: number; neon?: number;
}
export type Part = 'engine' | 'tires' | 'brakes' | 'springs';
export interface Tune extends Look { /** How far each part has been taken, 1 and up. */ parts?: Partial<Record<Part, number>>; /** How well the engine is set up, 0 to 1. */ tuned?: number }

export interface Color { name: string; hex: number }
export const PAINTS: Color[] = [
  { name: 'Jet black', hex: 0x17171b }, { name: 'Gunmetal', hex: 0x50565e }, { name: 'Silver', hex: 0xaab0b6 }, { name: 'Pearl white', hex: 0xe4e2da },
  { name: 'Candy red', hex: 0xb01622 }, { name: 'Burnt orange', hex: 0xc9581a }, { name: 'Taxi yellow', hex: 0xd6ae1c }, { name: 'Lime', hex: 0x7fb526 },
  { name: 'Racing green', hex: 0x14502f }, { name: 'Teal', hex: 0x168080 }, { name: 'Electric blue', hex: 0x1d53c4 }, { name: 'Midnight blue', hex: 0x1a2450 },
  { name: 'Grape', hex: 0x5b2a8c }, { name: 'Hot pink', hex: 0xce3a86 }, { name: 'Champagne', hex: 0xb79b6c }, { name: 'Chocolate', hex: 0x4c2c1c },
];
export const FINISHES = [{ name: 'Gloss', cost: 0 }, { name: 'Matte', cost: 40 }, { name: 'Pearl', cost: 160 }] as const;
export const STRIPES: Color[] = [{ name: 'White stripes', hex: 0xe8e6df }, { name: 'Black stripes', hex: 0x141416 }, { name: 'Red stripes', hex: 0xb01622 }, { name: 'Gold stripes', hex: 0xc79a35 }];
/** How a rim is cut: 0 keeps the wheel it had and only colors it, 1 has five spokes, 2 is a deep dish, 3 a fine mesh. */
export interface Rim extends Color { cut: 0 | 1 | 2 | 3; cost: number }
export const RIMS: Rim[] = [
  { name: 'Painted black', hex: 0x1c1c20, cut: 0, cost: 90 }, { name: 'Painted gold', hex: 0xc79a35, cut: 0, cost: 110 },
  { name: 'Five spokes', hex: 0xb9bec4, cut: 1, cost: 260 }, { name: 'Black five spokes', hex: 0x26262b, cut: 1, cost: 280 },
  { name: 'Chrome deep dish', hex: 0xdde3e8, cut: 2, cost: 420 }, { name: 'Gold mesh', hex: 0xd2a640, cut: 3, cost: 480 },
];
export const TINTS: Color[] = [{ name: 'Blackout', hex: 0x050506 }, { name: 'Blue mirror', hex: 0x2b5d9c }, { name: 'Gold mirror', hex: 0x9c7a2c }];
export const NEONS: Color[] = [{ name: 'Blue', hex: 0x2f6bff }, { name: 'Purple', hex: 0x9a3cff }, { name: 'Green', hex: 0x2dff6a }, { name: 'Red', hex: 0xff2a2a }, { name: 'White', hex: 0xdfe8ff }];

export const TUNE = {
  paint: 180, stripe: 70, tint: 110, neon: 260,
  /** Doing the paint yourself costs only the paint. */ ownPaint: 0.45, /** What a hired painter and mechanic manage. */ hiredCoat: 0.9, hiredTune: 0.6, tuneUp: 80,
  /** A motorcycle takes less of everything. */ bike: 0.6, /** At a shop of the player's own only the materials are paid for. */ own: 0.6,
  /** What a part exchange gives back of the work, on top of the car. */ back: 0.25,
  /** How near the shop the car has to stand, in meters. */ near: 18,
  /** Style from a full set, at most. */ style: 16,
};
export interface PartSpec { name: string; /** What each step is called, what it costs, and what the player is told it does. */ steps: { name: string; cost: number; does: string }[] }
export const PARTS: Record<Part, PartSpec> = {
  engine: { name: 'Engine', steps: [{ name: 'Intake and exhaust', cost: 380, does: 'pulls 8% harder' }, { name: 'Cams and carburetor', cost: 850, does: 'pulls 18% harder' }, { name: 'Race build', cost: 1700, does: 'pulls 30% harder' }] },
  tires: { name: 'Tires', steps: [{ name: 'Wide street tires', cost: 180, does: '4% more grip' }, { name: 'Soft track tires', cost: 420, does: '9% more grip' }] },
  brakes: { name: 'Brakes', steps: [{ name: 'Vented discs', cost: 190, does: 'stops 12% harder' }, { name: 'Race calipers', cost: 440, does: 'stops 25% harder' }] },
  springs: { name: 'Suspension', steps: [{ name: 'Lowering springs', cost: 220, does: 'sits lower, leans 20% less' }, { name: 'Coilovers', cost: 520, does: 'sits lower still, leans 40% less' }] },
};
export const PART_KEYS = Object.keys(PARTS) as Part[];
/** The last engine step is not street legal, and neither is neon. Only chop shops fit them. */
export const chopOnly = (what: 'neon' | Part, step = 1) => what === 'neon' || (what === 'engine' && step === 3);

/** What the work does to how a car drives: each number scales what the car has. */
export interface Boost { power: number; top: number; grip: number; stop: number; soft: number; /** Meters the body sits lower. */ low: number }
export function boostOf(t: Tune | undefined): Boost {
  const e = t?.parts?.engine ?? 0, s = t?.parts?.springs ?? 0;
  return { power: [1, 1.08, 1.18, 1.3][e] * (1 + 0.06 * (t?.tuned ?? 0)), top: [1, 1.03, 1.07, 1.12][e] * (1 + 0.02 * (t?.tuned ?? 0)), grip: [1, 1.04, 1.09][t?.parts?.tires ?? 0], stop: [1, 1.12, 1.25][t?.parts?.brakes ?? 0], soft: [1, 0.8, 0.6][s], low: [0, 0.035, 0.065][s] };
}

// ---------- how it looks to others ----------
/** Style from the work alone. A bad paint job counts against the car. */
export function tuneStyle(t: Tune | undefined): number {
  if (!t) return 0; let n = 0;
  if (t.paint !== undefined) n += ((t.coat ?? 1) - 0.4) * 5 + (t.finish === 2 ? 2 : 0);
  if (t.stripe !== undefined) n += 1; if (t.rims !== undefined) n += [1, 2, 3.5, 4][RIMS[t.rims].cut]; if (t.tint !== undefined) n += 1.5; if (t.neon !== undefined) n += 3;
  return Math.min(TUNE.style, n);
}
/**
 * How showy a car is, with the work done to it and the dents taken off. This is the one number for how much a car draws
 * the eye, for good and bad: style uses it now, and anything else about flashy cars should read it as well.
 */
export const carShow = (kind: string, damage: number, bought: boolean, t?: Tune) => Math.max(0, carStyle(kind, damage, bought) + tuneStyle(t) * (1 - Math.min(1, damage)));

// ---------- the bill ----------
export const tuned = (sim: Sim): Tune => me(sim).ride?.tune ?? {};
/** Prices follow the kind of vehicle, and drop in a shop of the player's own. */
const rate = (sim: Sim, b: Biz, bike: boolean) => (bike ? TUNE.bike : 1) * (b.faction === 0 ? TUNE.own : 1);
const round = (n: number) => Math.round(n / 5) * 5;
const same = (a: Look, b: Look, ...k: (keyof Look)[]) => k.every(q => a[q] === b[q]);
export const newPaint = (was: Look, want: Look) => want.paint !== undefined && !same(was, want, 'paint', 'finish');
/** What a new look costs. Taking something off is free. */
export function lookPrice(sim: Sim, b: Biz, bike: boolean, want: Look, byHand = false): number {
  const was = tuned(sim), r = rate(sim, b, bike); let n = 0;
  if (newPaint(was, want)) n += (TUNE.paint + FINISHES[want.finish ?? 0].cost) * (byHand ? TUNE.ownPaint : 1);
  if (want.stripe !== undefined && (want.stripe !== was.stripe || newPaint(was, want))) n += TUNE.stripe;
  if (want.rims !== undefined && want.rims !== was.rims) n += RIMS[want.rims].cost;
  if (want.tint !== undefined && want.tint !== was.tint) n += TUNE.tint;
  if (want.neon !== undefined && want.neon !== was.neon) n += TUNE.neon;
  return round(n * r);
}
export const partPrice = (sim: Sim, b: Biz, bike: boolean, part: Part, step: number) => round(PARTS[part].steps[step - 1].cost * rate(sim, b, bike));
export const tunePrice = (sim: Sim, b: Biz, bike: boolean) => round(TUNE.tuneUp * rate(sim, b, bike));
function pay(sim: Sim, b: Biz, cost: number) { if (sim.state.dirty < cost) return false; sim.state.dirty -= cost; if (b.faction !== 0) b.till += Math.min(cost, 300) * 0.4; return true; }
/** Whether this shop works on the player's car. */
export const works = (sim: Sim, b: Biz) => ['garage', 'chop'].includes(sim.kind(b)) && b.status !== 'shut' && b.faction <= 0;

/** Pays for a new look and puts it on. `coat` is how the paint came out, if the player sprayed it. */
export function restyle(sim: Sim, b: Biz, bike: boolean, want: Look, coat?: number): Result {
  const ride = me(sim).ride; if (!ride) return no("You don't own a car."); if (!works(sim, b)) return no("They don't do that here.");
  const was = ride.tune ?? {}; if (want.neon !== undefined && want.neon !== was.neon && sim.kind(b) !== 'chop') return no('Only chop shops fit neon.');
  if (bike && ((want.stripe !== undefined) || want.tint !== undefined || (want.rims !== undefined && RIMS[want.rims].cut))) return no("That doesn't fit a motorcycle.");
  const cost = lookPrice(sim, b, bike, want, coat !== undefined); if (!pay(sim, b, cost)) return no(`You need ${money(cost)}.`);
  const painted = newPaint(was, want), t: Tune = { parts: was.parts, tuned: was.tuned, ...want, coat: want.paint === undefined ? undefined : painted ? clamp(coat ?? TUNE.hiredCoat, 0, 1) : was.coat };
  for (const k of Object.keys(t) as (keyof Tune)[]) if (t[k] === undefined) delete t[k];
  ride.tune = t; return ok(painted && coat !== undefined && coat < 0.5 ? 'It dried with runs in it. Everybody will know you did it yourself.' : cost ? `Done. ${money(cost)}.` : 'Taken off.');
}
/** The next step of one part. Fitting an engine part upsets how the engine was set up. */
export function fitPart(sim: Sim, b: Biz, bike: boolean, part: Part): Result {
  const ride = me(sim).ride; if (!ride) return no("You don't own a car."); if (!works(sim, b)) return no("They don't do that here.");
  const step = (ride.tune?.parts?.[part] ?? 0) + 1, to = PARTS[part].steps[step - 1]; if (!to) return no('It has the best there is.');
  if (chopOnly(part, step) && sim.kind(b) !== 'chop') return no('That is not street legal. Ask at a chop shop.');
  const cost = partPrice(sim, b, bike, part, step); if (!pay(sim, b, cost)) return no(`You need ${money(cost)}.`);
  const t = (ride.tune ??= {}); t.parts = { ...t.parts, [part]: step }; if (part === 'engine') delete t.tuned;
  return ok(`${to.name} fitted: ${to.does}.${part === 'engine' ? ' It wants tuning now.' : ''}`);
}
/** Sets the engine up, by a mechanic or by the player's own hand. A worse result never undoes a better one. */
export function tuneUp(sim: Sim, b: Biz, bike: boolean, score?: number): Result {
  const ride = me(sim).ride; if (!ride) return no("You don't own a car."); if (!works(sim, b)) return no("They don't do that here.");
  const was = ride.tune?.tuned ?? 0, got = clamp(score ?? TUNE.hiredTune, 0, 1); if (score === undefined && was >= got) return no('It runs as well as they can make it.');
  if (score === undefined && !pay(sim, b, tunePrice(sim, b, bike))) return no(`You need ${money(tunePrice(sim, b, bike))}.`);
  if (got <= was) return ok('No better than before. You put it back the way it was.');
  (ride.tune ??= {}).tuned = got; return ok(got > 0.85 ? 'It runs like a watch.' : got > 0.5 ? 'It runs smoother than it did.' : 'It runs, more or less.');
}
/** What the work adds to a part exchange. */
export function workWorth(ride: Ride): number {
  const t = ride.tune; if (!t) return 0; let n = 0;
  if (t.paint !== undefined) n += (TUNE.paint + FINISHES[t.finish ?? 0].cost) * (t.coat ?? 1); if (t.stripe !== undefined) n += TUNE.stripe; if (t.rims !== undefined) n += RIMS[t.rims].cost; if (t.tint !== undefined) n += TUNE.tint; if (t.neon !== undefined) n += TUNE.neon;
  for (const p of PART_KEYS) for (let i = 0; i < (t.parts?.[p] ?? 0); i++) n += PARTS[p].steps[i].cost;
  return Math.round(n * TUNE.back * (1 - Math.min(1, ride.damage)));
}
