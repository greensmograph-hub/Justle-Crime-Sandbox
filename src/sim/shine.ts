/**
 * Moonshine: what makes it its own business. A barrel of mash ferments for days, the still runs a finished barrel, and the
 * first jar off the still has to be poured away or the batch is rough. It can sit in oak for much more money. A still fire
 * spreads to what stands near it, upscale places know a fake label, and bars want more at the weekend.
 * The machines and goods themselves are in data.ts. All of it is made-up game steps, not a recipe for anything.
 */
import { hashSeed, Rng } from '../core/rng';
import { FURN, ITEMS, ITEM_KEYS, spoken, type FurnKind, type Item } from './data';
import { memberOf } from './crew';
import type { Feature } from './features';
import type { Biz, Furn, Person, Sim } from './sim';

export const SHINE = {
  /**
   * The first jar: the odds of a rough batch when nobody poured it off, and how much of that is left after a poor job by
   * hand. An operator does it as well as this, plus this for each level, up to a best.
   */
  jar: { skipped: 0.5, worker: 0.4, level: 0.08, best: 0.96 },
  /** A batch at the still catches fire this often, against the usual for a bottling table. It spreads this far, to each thing with these odds, and burns up to this much off a rack. */
  fire: { odds: 0.07, reach: 1.9, spread: 0.6, rack: 16 },
  /** An upscale place knows a printed label for what it is, this often on any one day, and thinks this much less of you. */
  fake: { spot: 0.35, trust: -8, heat: 6 },
  /** How a run is shared out until the player says otherwise, in hundredths, and the most set aside for one use. */ split: { bottle: 50, age: 25 }, aside: 16,
  /** How much selling liquor brings its price down, against other goods: a town drinks more than it smokes. */ glut: 0.25,
  /** What a buyer thinks of being sold rough liquor. */ rough: -5,
  /** How much more bars want at the weekend, the last two days of every week. */ weekend: 1.5,
};
/** What a place does with the moonshine off its still: a share of every run in hundredths for each, and the rest is sold plain. */
export interface Split { bottle: number; age: number }
export interface Shine { /** Whether an old save has been brought over. */ since: boolean; split?: Record<number, Split>; /** Bottles on each place's racks set aside and not yet loaded. */ due?: Record<number, Split> }

// ---------- what goes where ----------
const has = (sim: Sim, lot: number, k: FurnKind) => sim.state.furn.some(f => f.lot === lot && f.kind === k);
/** The player's choice for a place. */
export const splitOf = (sim: Sim, lot: number): Split => sim.state.x.shine.split?.[lot] ?? SHINE.split;
/** The choice as it works out with what stands there: a share with nothing to take it is sold plain. */
export const shares = (sim: Sim, lot: number): Split => { const q = splitOf(sim, lot); return { bottle: has(sim, lot, 'bottler') ? q.bottle : 0, age: has(sim, lot, 'oakbarrel') ? q.age : 0 }; };
/** Whether a place shares out its moonshine. One with no still takes whatever is brought to it, as before. */
export const splits = (sim: Sim, lot: number) => has(sim, lot, 'still');
/** The bottles set aside at a place. The first look shares out what is already on the racks. */
export function dueAt(sim: Sim, lot: number): Split {
  const all = (sim.state.x.shine.due ??= {});
  if (!all[lot]) { const n = sim.bizAt(lot)?.store.hooch ?? 0, q = shares(sim, lot); all[lot] = { bottle: Math.min(SHINE.aside, (n * q.bottle) / 100), age: Math.min(SHINE.aside, (n * q.age) / 100) }; }
  return all[lot];
}
/** A run has come off a still: set each share of it aside. */
export function shareOut(sim: Sim, lot: number, bottles: number) {
  if (bottles <= 0) return;
  const d = dueAt(sim, lot), q = shares(sim, lot);
  for (const k of ['bottle', 'age'] as const) d[k] = q[k] ? Math.min(SHINE.aside, d[k] + (bottles * q[k]) / 100) : 0;
}
/** How much of the moonshine on the racks is spoken for, so sellers leave it. */
export function setAside(sim: Sim, lot: number) { const d = dueAt(sim, lot), q = shares(sim, lot); return Math.floor((q.bottle ? d.bottle : 0) + (q.age ? d.age : 0)); }
export type Use = keyof Split;
export const useOf = (k: FurnKind): Use | null => (k === 'bottler' ? 'bottle' : k === 'oakbarrel' ? 'age' : null);
/** Sets one share. The other gives way if the two would pass the whole run. */
export function setSplit(sim: Sim, lot: number, use: Use, share: number) {
  const q = { ...splitOf(sim, lot), [use]: share }, other: Use = use === 'age' ? 'bottle' : 'age';
  q[other] = Math.min(q[other], 100 - share);
  (sim.state.x.shine.split ??= {})[lot] = q;
  // What is on the racks now is shared out again the new way.
  if (sim.state.x.shine.due) delete sim.state.x.shine.due[lot];
  dueAt(sim, lot);
}

/** Drink that bars want more of at the weekend. */
export const LIQUOR: Item[] = ['hooch', 'topshelf', 'aged', 'rotgut'];
export const weekend = (day: number) => day % 7 === 6 || day % 7 === 0;

// ---------- the first jar ----------
/** A still's batch from before the first jar: it finishes as it would have, with nothing to pour. */
export const oldRun = (f: Furn) => f.kind === 'still' && f.was !== undefined;
/** How well this operator pours off the first jar. */
export const workerPour = (sim: Sim, p: Person) => Math.min(SHINE.jar.best, SHINE.jar.worker + SHINE.jar.level * memberOf(sim, p).level);
/** The odds that a batch comes out rough, from how well the first jar was poured. `undefined` means nobody did. */
export const roughOdds = (care: number | undefined) => SHINE.jar.skipped * (care === undefined ? 1 : 1 - care);
/** A batch has just come off the still. Says what went wrong, if the whole of it is rough. */
export function firstJar(sim: Sim, f: Furn): string {
  if (f.kind !== 'still' || oldRun(f)) return '';
  const s = sim.state, rng = new Rng(hashSeed(`jar ${sim.city.seed} ${f.id} ${s.day} ${Math.floor(s.hour)}`));
  if (!rng.chance(roughOdds(f.care))) return '';
  const bottles = FURN.still.recipe!.out.hooch!;
  f.shake = (f.shake ?? 0) + bottles; sim.bump('roughBatches');
  return `The batch at ${sim.lotName(f.lot)} came out rough: ${f.care === undefined ? 'nobody poured off the first jar' : 'the first jar was not all poured off'}. It sells for less, and buyers will not thank you`;
}

// ---------- fire ----------
/** A still fire that nobody put out reaches what stands close by. Returns what it took, in words. */
export function spread(sim: Sim, from: Furn, rng: Rng): string {
  const F = SHINE.fire, b = sim.bizAt(from.lot), hit: string[] = [];
  for (const f of sim.furnIn(from.lot)) {
    if (f === from || f.kind === 'vent' || f.kind === 'extinguisher' || Math.hypot(f.u - from.u, f.v - from.v) > F.reach || !rng.chance(F.spread)) continue;
    if (FURN[f.kind].recipe) {
      if (!f.done && f.left <= 0 && !Object.values(f.load).some(n => n)) continue;
      f.load = {}; f.left = 0; f.done = 0; f.extra = 0;
      for (const k of ['care', 'shake', 'was', 'crop', 'mold', 'hurt', 'fed', 'burnt'] as const) delete f[k];
      hit.push(`the ${spoken(f.kind)}`);
    } else if (FURN[f.kind].stores && b) {
      let room = F.rack;
      for (const k of ITEM_KEYS) { if (!ITEMS[k].illegal && k !== 'empties' && k !== 'labels' && k !== 'sugar') continue; const n = Math.min(b.store[k], room); b.store[k] -= n; room -= n; }
      if (room < F.rack) hit.push(`${F.rack - room} things off the racks`);
    }
  }
  return hit.length ? ` It spread and took ${hit.join(', ')}.` : '';
}

// ---------- buyers ----------
/** Places that know their liquor: galleries, and whatever serves or sells it downtown. */
export const upscale = (sim: Sim, b: Biz) => b.faction !== 0 && (sim.kind(b) === 'gallery' || sim.city.districts[sim.district(b.lot)].kind === 'downtown');
/** Whether they would see through a fake label today. The same answer all day, so asking again is no use. */
export const spotsFake = (sim: Sim, b: Biz) => upscale(sim, b) && new Rng(hashSeed(`label ${sim.city.seed} ${sim.state.day} ${b.lot}`)).chance(SHINE.fake.spot);
/** Offered a fake: if they see through it, the sale is off and they remember. */
export function caught(sim: Sim, b: Biz, item: Item): boolean {
  if (item !== 'topshelf' || !spotsFake(sim, b)) return false;
  const owner = sim.state.people[b.owner];
  // Once a day is enough to think less of you.
  if (b.demand.topshelf) { b.demand.topshelf = 0; if (owner) sim.feel(owner, SHINE.fake.trust, 'You tried to pass off a fake bottle'); sim.crime(sim.district(b.lot), SHINE.fake.heat); sim.bump('fakesSpotted'); }
  return true;
}
/** Rough liquor went over the counter. */
export function soured(sim: Sim, b: Biz, item: Item) {
  const owner = sim.state.people[b.owner];
  if (item === 'rotgut' && owner && b.faction !== 0) sim.feel(owner, SHINE.rough, 'Sold me rough liquor');
}

// ---------- old saves ----------
/** Stills keep what they were doing: a batch under way or waiting comes out as it would have, and sugar loaded goes to the racks. */
function bringOver(sim: Sim) {
  const s = sim.state, was = 8, now = FURN.still.recipe!.out.hooch!;
  let stills = 0;
  for (const f of s.furn) {
    if (f.kind === 'still') {
      stills++;
      if (f.done) f.extra = (f.extra ?? 0) - (now - was) * f.done;
      // Work by hand on the old batch is paid at the old size.
      if (f.left > 0) f.was = was - now + Math.round(was * 0.25 * (f.care ?? 0));
      delete f.care;
      const b = sim.bizAt(f.lot), sugar = f.load.sugar ?? 0; if (b && sugar) { b.store.sugar += sugar; delete f.load.sugar; }
    }
    if (f.kind === 'bottler' && f.load.paper) { f.load.labels = (f.load.labels ?? 0) + f.load.paper; delete f.load.paper; }
  }
  if (stills) sim.say('Stills now run on mash. Ferment sugar and water in a mash barrel, then feed the still with it, propane and empty bottles', 'info');
}

export const shine = {
  fresh: (): Shine => ({ since: false }),
  ready(sim) { const S = sim.state.x.shine; if (S.since) return; S.since = true; bringOver(sim); },
  day(sim) {
    if (sim.state.day % 7 === 6 && sim.owned().some(b => LIQUOR.some(k => b.store[k] > 0))) sim.say('It is the weekend. Bars want more liquor than usual', 'info');
  },
} satisfies Feature<Shine>;
