import { waters } from './posts';
import { FURN, type FurnKind, type Item } from './data';
import { GROW, lampRate, tapWaterPlant } from './grow';
import { oldRun } from './shine';
import type { Feature } from './features';
import type { Furn, Sim } from './sim';

/**
 * Growing and making goods by hand. Every machine still runs by itself at its usual rate; a batch somebody worked by hand
 * comes out bigger. So nobody has to do it, and crew can take all of it over.
 */
export const craft = { fresh: () => ({}) } satisfies Feature<object>;

/** The jobs there are to do by hand. */
export type Task = 'sow' | 'water' | 'trim' | 'heat' | 'fill' | 'weigh' | 'cut' | 'harvest' | 'load' | /** Fertilizer spray, see grow.ts. */ 'mist' | /** Renovating, see reno.ts. */ 'roll' | 'lay' | /** The first jar off the still, see shine.ts. */ 'jar';
/** The job a running batch offers on each machine. */
export const TASK: Partial<Record<FurnKind, Task>> = { planter: 'sow', still: 'jar', oven: 'heat', vaper: 'fill', bottler: 'fill', bagger: 'weigh', dryer: 'weigh', cutting: 'cut', trap: 'harvest', dome: 'load' };
export const CRAFT = {
  /** Most that good work adds to a batch, as a share of it: sowing and trimming for plants, one job for everything else. */ sow: 0.1, trim: 0.2, work: 0.25,
  /** Soil goes from soaked to dry in this many hours of growing, for a plant begun under the old rules. */ soak: 10, /** How fast plants grow in dry soil. */ dry: 0.6,
  /** Below this, soil looks dry and can be watered. */ thirsty: 0.4,
  /** How fast crystal tanks grow after dark, and by day: they only grow in the dark, so they give one harvest a night. */ night: 1, day: 0,
};
/** How wet a planter's soil is, 0 to 1. Every planting starts soaked. */
export const wetness = (f: Furn) => f.wet ?? 1;
/** Someone or something else does the watering: a drip pump in the room, or an operator posted there. */
export const watered = (s: Sim, f: Furn) => s.has(f.lot, 'pump') || waters(s, f);
/** Water standing on the racks in this place (bottled or tap). */
export const rackWater = (s: Sim, lot: number) => { const b = s.bizAt(lot); return b ? b.store.water + b.store.tapwater : 0; };
/** Uses one water: bottled first, falling back to tap water. Returns 'clean', 'tap', or null. */
export function drawWater(s: Sim, lot: number, byHand = false): 'clean' | 'tap' | null {
  if (byHand && s.carrying('water') > 0) { s.spend('water', 1); if (s.pocketRoom('empties') > 0) s.state.bag.empties++; return 'clean'; }
  const b = s.bizAt(lot);
  if (b && b.store.water >= 1) { b.store.water--; return 'clean'; }
  if (byHand && s.carrying('tapwater') > 0) { s.spend('tapwater', 1); return 'tap'; }
  if (b && b.store.tapwater >= 1) { b.store.tapwater--; return 'tap'; }
  return null;
}
/** Whether crystal tanks are growing at their best. */
export const dark = (hour: number) => hour >= 20 || hour < 6;
/** How many hours of work a machine gets done in h hours. Plants slow in dry soil, and crystal tanks only grow at night. */
export function progress(s: Sim, f: Furn, h: number) {
  if (f.kind === 'trap') return h * (dark(s.state.hour) ? CRAFT.night : CRAFT.day);
  if (f.kind !== 'planter' || h <= 0) return h;
  const soak = f.crop ? GROW.soak : CRAFT.soak, rate = lampRate(s, f);
  h *= rate;
  let work = 0;
  while (h > 1e-9 && work < f.left - 1e-9) {
    // Once the soil is dry, a pump or a crew pours another water, as long as the racks have some.
    if (wetness(f) <= 0) {
      const kind = watered(s, f) ? drawWater(s, f.lot) : null;
      if (!kind) { if (f.crop) f.parched = (f.parched ?? 0) + h / rate; return work + h * CRAFT.dry; }
      if (kind === 'tap') { f.wet = GROW.tapSoak; tapWaterPlant(f); } else f.wet = 1;
    }
    const t = Math.min(h, wetness(f) * soak, f.left - work), wet = wetness(f) - t / soak;
    f.wet = wet < 1e-6 ? 0 : wet; h -= t; work += t;
  }
  return work;
}
const units = (f: Furn) => Object.values(FURN[f.kind].recipe?.out ?? {}).reduce((a, n) => a + n, 0);
/** Whether the running batch still has its job by hand to do. */
export const canWork = (f: Furn) => !!TASK[f.kind] && f.left > 0 && f.care === undefined && !oldRun(f);
/** Records how well a job went, 0 to 1. The batch pays it back when it is done. */
export function workByHand(f: Furn, score: number) { if (canWork(f)) f.care = score; }
/** A batch has just finished: turn the care it got into goods, and take off what happened to a plant while it grew. Says how much of a crop was lost. */
export function finishBatch(f: Furn) {
  let spoiled = 0;
  // The first jar off a still adds nothing; skipping it costs, see shine.ts.
  const bonus = f.care === undefined || f.kind === 'still' ? 0 : Math.round(units(f) * (f.kind === 'planter' ? CRAFT.sow : CRAFT.work) * f.care);
  let change = bonus + (f.was ?? 0);
  if (f.kind === 'planter' && f.crop) {
    const lost = Math.round(units(f) * Math.min(GROW.ruined, (f.hurt ?? 0) + Math.min(GROW.most, (f.parched ?? 0) * GROW.wilt)));
    change -= lost; spoiled = lost;
    // Dry weed: all of it for a plant left to parch, and the burnt part of one sprayed too hard.
    const dry = (f.parched ?? 0) > GROW.parched ? 1 : f.burnt ?? 0;
    if (dry) f.shake = (f.shake ?? 0) + Math.round((units(f) - lost + bonus) * dry);
    delete f.fed; delete f.burnt;
    delete f.crop; delete f.mold; delete f.hurt; delete f.parched;
  }
  if (change) f.extra = (f.extra ?? 0) + change;
  delete f.was; f.care = undefined;
  return spoiled;
}
/** Extra goods from trimming the plants that are ready, instead of pulling them up. */
export const trimmed = (f: Furn, score: number) => Math.round(units(f) * f.done * CRAFT.trim * score);
/** Cash from a machine that makes money, with whatever upgrades added to it. */
export const cashOf = (f: Furn) => { const r = FURN[f.kind].recipe; return r?.cash ? r.cash * f.done + (f.extra ?? 0) : 0; };
/** What emptying a machine gives, with any extra from work by hand. */
export function yieldOf(f: Furn): Partial<Record<Item, number>> {
  const out = { ...FURN[f.kind].recipe?.out }; let extra = f.extra ?? 0;
  for (const k of Object.keys(out) as Item[]) { out[k] = out[k]! * f.done + extra; extra = 0; }
  // What came out worse than it should: dry weed off a plant, rough liquor off a still.
  for (const [good, poor] of [['weed', 'shake'], ['baggies', 'drybags'], ['hooch', 'rotgut']] as const) {
    const n = Math.min(f.shake ?? 0, out[good] ?? 0);
    if (n > 0) { out[poor] = n; out[good]! -= n; if (!out[good]) delete out[good]; }
  }
  return out;
}
