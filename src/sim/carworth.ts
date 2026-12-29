/**
 * What a car is worth: its condition, its faults and its value, in one place, so that lots, body shops, part exchange and
 * whatever repairs cars later all go by the same rules. `damage` and `harm` are the ones the game already tracks.
 */
import { Rng, clamp } from '../core/rng';
import { faults, harmFor, type Fault, type Harm } from './damage';

/** The worn look of a car that has had a hard life, apart from its dents. `odd` is a paint off another car, or -1. */
export interface Rough { rust: number; odd: number; caps: boolean; /** On a car bought used: the jobs still to do, as bits of JOB, and the damage it was bought with. */ todo?: number; was?: number }
/** What one in good order is worth, by kind. Work vehicles match what the crew's have always cost. */
export const CLEAN: Record<string, number> = { hatch: 1100, sedan: 1500, wagon: 1700, pickup: 2100, van: 2600, truck: 3400, coupe: 4600, cruiser: 2200, roadster: 900, steambike: 2600, offroad: 2900, vintage: 3400, sportbike: 3800, limo: 8800, boxtruck: 3200, tow: 3500, lowrider: 2800, compact: 3600, gt: 7200, minivan: 1900, hearse: 2400, trail: 2700, luxsuv: 6200, wedge: 7200, executive: 6200, roundback: 1500 };
export const cleanValue = (kind: string) => CLEAN[kind] ?? 1200;

export const WORTH = {
  /** Price lost for each point of damage. */ wear: 1.15,
  /** What a seller asks, lowest and highest, by where it stands. */ junk: [300, 900], used: [900, 3500], shop: [300, 2000],
  /** Share of its value a part exchange gives, and never more than this share of what was paid for it. */ exchange: 0.5, paid: 0.8,
  /** Share of a car's value that putting all of its damage right costs, on top of the call out. */ repair: 0.5,
};
const ten = (n: number) => Math.round(n / 10) * 10;
/** What a car in this shape is worth, before anybody asks or haggles. */
export const valueOf = (kind: string, damage: number) => ten(cleanValue(kind) * Math.max(0.1, 1 - WORTH.wear * clamp(damage, 0, 1)));

/** A worn car as it stands: its dents and glass, a wheel that wobbles, rust and paint off another car. */
export function worn(damage: number, seed: number): { harm?: Harm; rough?: Rough } {
  const r = new Rng(seed >>> 0); if (damage < 0.08) return {};
  const harm = harmFor(damage, seed % 100000);
  if (damage > 0.4 && r.chance(0.6)) harm.tires[r.int(0, 3)] = 0.6;
  return { harm, rough: damage < 0.2 ? undefined : { rust: clamp((damage - 0.15) * 1.6, 0.1, 1), odd: damage > 0.35 && r.chance(0.65) ? r.int(0, 15) : -1, caps: damage > 0.3 && r.chance(0.7) } };
}
/** What is wrong with it, worst first. A wheel that wobbles is named too, though it takes nothing more off. */
export function faultsOf(damage: number, harm?: Harm): Fault[] {
  const out = faults(damage, harm);
  if (harm?.tires.some(t => t > 0.3 && t < 1)) out.push({ what: 'A wobbly wheel', share: 0 });
  return out;
}
export const condition = (damage: number) => (damage < 0.02 ? 'Like new' : damage < 0.15 ? 'Good' : damage < 0.3 ? 'Fair' : damage < 0.5 ? 'Rough' : 'A beater');
/** What a part exchange gives for a car that was bought used. */
export const exchangeValue = (kind: string, damage: number, paid: number) => Math.min(ten(cleanValue(kind) * (1 - clamp(damage, 0, 1)) * WORTH.exchange), ten(paid * WORTH.paid));
/** What it costs, on top of the call out, to have a used car's damage put right. */
export const repairCost = (kind: string, damage: number) => ten(cleanValue(kind) * clamp(damage, 0, 1) * WORTH.repair);

// ---------- fixing one up ----------
/**
 * A used car's damage is four jobs: dents (the hammer), glass and wheels, paint (rust and the odd panel) and engine wear.
 * `WEIGHT` is each one's share of the damage it was bought with, and of what fixing it up adds to the price. Dents are
 * whatever damage the other three do not account for, so a knock taken later is a dent too.
 */
export const JOB = { glass: 1, paint: 2, engine: 4 } as const;
export type Job = keyof typeof JOB;
export const WEIGHT = { dents: 0.3, glass: 0.2, paint: 0.25, engine: 0.25 };
export const JOB_NAMES: Record<Job | 'dents', string> = { dents: 'dents', glass: 'glass and wheels', paint: 'paint', engine: 'engine' };
const JOBS = Object.keys(JOB) as Job[];
export interface Worn { damage: number; bad?: number; rough?: Rough }
export const needs = (c: Worn, job: Job) => ((c.rough?.todo ?? 0) & JOB[job]) !== 0;
/** Damage the hammer can't touch. */
export const locked = (c: Worn) => JOBS.reduce((n, j) => n + (needs(c, j) ? (c.rough!.was ?? 0) * WEIGHT[j] : 0), 0);
/** Marks a bought car as wanting all its jobs. A car in good order has none. */
export function toFix(rough: Rough | undefined, damage: number): Rough | undefined {
  return damage < 0.08 ? rough && { ...rough } : { rust: 0, odd: -1, caps: false, ...rough, todo: JOB.glass | JOB.paint | JOB.engine, was: damage };
}
/** How much of the work has been done, 0 to 1, and the damage it has taken on since it was bought. */
export function progress(c: Worn): { done: number; extra: number } {
  const was = c.rough?.was ?? c.bad ?? c.damage, split = c.rough?.was !== undefined, share = split ? WEIGHT.dents : 1, dents = Math.max(0, c.damage - locked(c)), first = was * share;
  const beaten = first > 0.001 ? 1 - Math.min(1, dents / first) : 1;
  return { done: share * beaten + (split ? JOBS.reduce((n, j) => n + (needs(c, j) ? 0 : WEIGHT[j]), 0) : 0), extra: Math.max(0, dents - first) };
}
/** The jobs still to do, by name. */
export function jobsLeft(c: Worn): string[] {
  const dents = c.damage - locked(c) > 0.03;
  return [...(dents ? [JOB_NAMES.dents] : []), ...JOBS.filter(j => needs(c, j)).map(j => JOB_NAMES[j])];
}
/** One job finished: its damage comes off, and so does the look of it. Changes the car's `rough` where it is. */
export function finishJob(c: Worn, job: Job): number {
  if (!needs(c, job)) return c.damage;
  const r = c.rough!; r.todo! &= ~JOB[job];
  if (job === 'paint') { r.rust = 0; r.odd = -1; r.caps = false; }
  return Math.round(Math.max(0, c.damage - (r.was ?? 0) * WEIGHT[job]) * 1000) / 1000;
}
