/**
 * Growing weed: what a crop costs while it grows and what can happen to it. Plants take days, need water and a grow light
 * each, and a big room of them brings mold, smell, attention and thieves. Planters that were already growing in an old save
 * carry no `crop` mark, and finish under the old rules.
 */
import { COUNTY, inCounty } from './county';
import { lotOf } from '../world/city';
import { money } from '../core/money';
import { hashSeed, Rng } from '../core/rng';
import { FURN } from './data';
import { dark } from './lease';
import { evidence } from './feds';
import type { Feature } from './features';
import { contraband } from './laws';
import { pestsAt } from './pests';
import { waters } from './posts';
import { burglaryChance } from './risks';
import { drawAt } from './power';
import type { Furn, Sim } from './sim';

export const GROW = {
  /** Dollars a day for the light over each plant. */ light: 8, /** How fast a plant grows with its light bill unpaid. */ unlit: 0.3,
  /** Hours from soaked soil to dry. */ soak: 24,
  /** Dry hours after which a harvest comes out as dry weed; each dry hour loses this share of it, up to a limit. */ parched: 18, wilt: 1 / 150, most: 0.4,
  /** Mold starts where this many grow together, with this chance a day. A fan looks after so many, and mold costs this much a day. */ crowd: 4, mold: 0.08, fan: 6, rot: 0.12,
  /** Share of a crop pests eat in a day. */ eaten: 0.08,
  /** Most of a crop that can be lost. */ ruined: 0.6,
  /**
   * Fertilizer spray, once a day a plant: a good misting takes `skip` hours off, which needs `full` of the leaves covered.
   * A second spray the same day loses `burn` of the crop and leaves `dry` of the rest dry; soaking one spot costs `scorch` and
   * `singe`. A sprayed plant with no fan can catch mold with this chance a day. An operator covers `average` of the leaves.
   */
  spray: { skip: 8, full: 0.85, burn: 0.2, dry: 0.25, scorch: 0.08, singe: 0.1, mold: 0.1, average: 0.75 },
  /** Lamps in one place that pass for ordinary use. Police notice the rest after some days, and agents later. */ lamps: 8, police: 2, heat: 2, agents: 5,
  /** A farm has at least this many planters. Its plants are worth stealing this near harvest, and thieves try this much harder. */ farm: 3, ripe: 24, keen: 3, /** Plants they can cut down in a night. */ armful: 4,
  /** Tap water: drains >2x faster (45% soak), toxic (-5% yield, +10% dry weed per pour). */ tapSoak: 0.45, tapHurt: 0.05, tapBurnt: 0.1,
  /** Free yard dirt from parks/yards: -20% yield and +12% daily mold risk. */ yardDirtHurt: 0.2, yardDirtMold: 0.12,
  /** Replanting in depleted soil already in the planter: -25% yield and +18 hours longer. */ spentHurt: 0.25, spentHours: 18,
};
export interface Grow { /** Places whose light bill went unpaid today. */ unlit: number[]; /** Places where operators may use the spray on the racks. */ racks: number[]; /** Days in a row a place has had too many lamps lit, by place. */ bright: Record<number, number>; /** Whether an old save has been brought over. */ since: boolean }

/** A new planting, under the present rules. */
export function sow(f: Furn) { f.crop = true; f.wet = 1; f.parched = 0; f.hurt = 0; delete f.mold; delete f.fed; delete f.burnt; }
/** Whether a plant is in the ground under a lamp. */
const lit = (f: Furn) => f.kind === 'planter' && !!f.crop && f.left > 0;
export const lampsAt = (sim: Sim, lot: number) => sim.state.furn.reduce((n, f) => n + (f.lot === lot && lit(f) ? 1 : 0), 0);
export const lampRate = (sim: Sim, f: Furn) => (f.crop && sim.state.x.grow.unlit.includes(f.lot) ? GROW.unlit : 1);
/** What a plant looks like, from how far along it is. */
export const stageOf = (grown: number) => (grown < 0.34 ? 'Seedling' : grown < 0.75 ? 'Leafy' : 'Flowering');
/** Whether the fans in a place keep up with what grows there. */
export const aired = (sim: Sim, lot: number) => sim.state.furn.filter(f => f.lot === lot && f.kind === 'fan').length * GROW.fan >= lampsAt(sim, lot);

const hurt = (f: Furn, share: number) => { f.hurt = Math.min(GROW.ruined, (f.hurt ?? 0) + share); };

/** Toxicity penalty when watering a planter with tap water: smaller yield and harsher/dryer weed. */
export function tapWaterPlant(f: Furn) {
  hurt(f, GROW.tapHurt);
  f.burnt = Math.min(0.65, (f.burnt ?? 0) + GROW.tapBurnt);
}

/** Fill empty bottles at an apartment bathroom sink into tap water. */
export function fillTapWater(sim: Sim, lot: number): { ok: boolean; text: string } {
  if (dark(sim, lot)) return { ok: false, text: 'The water is shut off. Pay what is owed on this place.' };
  const have = sim.carrying('empties');
  if (have < 1) return { ok: false, text: 'You need empty bottles to fill at the sink.' };
  const room = sim.pocketRoom('tapwater');
  if (room < 1) return { ok: false, text: 'Your pockets are full of tap water.' };
  const n = Math.min(have, room);
  sim.spend('empties', n);
  sim.state.bag.tapwater += n;
  return { ok: true, text: `Filled ${n} ${n === 1 ? 'bottle' : 'bottles'} of tap water from the sink.` };
}

/** Replant a harvested planter straight into its depleted soil (0 fresh soil, needs seeds + water/tapwater). */
export function replantSpent(sim: Sim, f: Furn): { ok: boolean; text: string } {
  if (f.kind !== 'planter' || !f.spentSoil || f.done || f.left > 0) return { ok: false, text: 'No spent soil to reuse here.' };
  if (dark(sim, f.lot)) return { ok: false, text: 'There is no power. Pay what is owed on this place.' };
  if (sim.carrying('seeds') < 1) return { ok: false, text: 'You need seed packets to replant.' };
  const hasClean = sim.carrying('water') > 0, hasTap = sim.carrying('tapwater') > 0;
  if (!hasClean && !hasTap) return { ok: false, text: 'You need water or tap water to replant.' };
  sim.spend('seeds', 1);
  if (hasClean) {
    sim.spend('water', 1);
    if (sim.pocketRoom('empties') > 0) sim.state.bag.empties++;
  } else {
    sim.spend('tapwater', 1);
  }
  f.left = FURN.planter.recipe!.hours + GROW.spentHours;
  sow(f);
  delete f.spentSoil;
  delete f.roughSoil;
  hurt(f, GROW.spentHurt);
  if (!hasClean) { f.wet = GROW.tapSoak; tapWaterPlant(f); }
  sim.bump('started'); sim.bump('sown');
  return { ok: true, text: `Replanted in depleted soil${!hasClean ? ' with tap water' : ''}. Ready in ${Math.ceil(f.left)} hours (lower yield).` };
}

/** Whether this plant has had its spray today. */
export const sprayedToday = (sim: Sim, f: Furn) => f.fed === sim.state.day;
/** Whether there is a crop here that fertilizer would still do something for. */
export const sprayable = (f: Furn) => f.kind === 'planter' && !!f.crop && f.left > 0;
/** How many hours a misting takes off, for this share of the leaves covered. */
export const sprayHours = (cover: number) => Math.round(GROW.spray.skip * Math.min(1, cover / GROW.spray.full));
/** Sprays a growing plant, with one can already paid for. Says the hours it saved and whether the leaves burned. */
export function feed(sim: Sim, f: Furn, cover: number, scorched = false): { hours: number; burned: boolean } {
  const S = GROW.spray, twice = sprayedToday(sim, f), burn = (share: number, dry: number) => { hurt(f, share); f.burnt = Math.min(0.5, (f.burnt ?? 0) + dry); };
  f.fed = sim.state.day; sim.bump('sprayed');
  if (twice) { burn(S.burn, S.dry); return { hours: 0, burned: true }; }
  if (scorched) burn(S.scorch, S.singe);
  const hours = sprayHours(cover);
  // The batch finishes as time next moves, the way it always does.
  f.left = Math.max(1e-7, f.left - hours);
  return { hours, burned: scorched };
}
/** Operators spray their own plants once a day, where the player has said they may, from what is on the racks. */
function crewSprays(sim: Sim) {
  for (const lot of sim.state.x.grow.racks) {
    const b = sim.bizAt(lot); if (!b || b.faction !== 0) continue;
    for (const f of sim.state.furn) if (b.store.fert > 0 && f.lot === lot && sprayable(f) && !sprayedToday(sim, f) && waters(sim, f)) { b.store.fert--; feed(sim, f, GROW.spray.average); }
  }
}
export const crewMaySpray = (sim: Sim, lot: number) => sim.state.x.grow.racks.includes(lot);
export function letCrewSpray(sim: Sim, lot: number, on: boolean) {
  const G = sim.state.x.grow; G.racks = G.racks.filter(l => l !== lot); if (on) G.racks.push(lot);
}
const dice = (sim: Sim, what: string) => new Rng(hashSeed(`${what} ${sim.city.seed} ${sim.state.day}`));

/** The morning's light bill, from your pocket first. A place that can't pay grows slowly until it can. */
function lights(sim: Sim) {
  const s = sim.state, G = s.x.grow; G.unlit = [];
  for (const lot of new Set(s.furn.filter(lit).map(f => f.lot))) {
    if (dark(sim, lot)) continue;
    const due = lampsAt(sim, lot) * GROW.light;
    if (s.dirty >= due) { s.dirty -= due; sim.bump('paidLights', due); } else if (s.bank >= due) { s.bank -= due; sim.bump('paidLights', due); }
    else { G.unlit.push(lot); sim.say(`No money for the grow lights at ${sim.lotName(lot)} (${money(due)}). The plants there hardly grow`, 'bad'); }
  }
}
function moldAndPests(sim: Sim, lot: number, plants: Furn[]) {
  const name = sim.lotName(lot), sick = plants.filter(f => f.mold), rng = dice(sim, `mold ${lot}`);
  if (!aired(sim, lot)) {
    if (sick.length) {
      const next = plants.find(f => !f.mold); if (next) next.mold = true;
      for (const f of plants.filter(q => q.mold)) hurt(f, GROW.rot);
      sim.say(`Mold is spreading at ${name}. A fan stops it`, 'bad');
    } else {
      // Sprayed leaves stay damp, so they catch mold even where nothing is crowded; unsterilized yard dirt raises mold risk too.
      const damp = plants.filter(f => f.fed !== undefined), rough = plants.filter(f => f.roughSoil);
      const odds = Math.max(plants.length >= GROW.crowd ? GROW.mold : 0, damp.length ? GROW.spray.mold : 0, rough.length ? GROW.yardDirtMold : 0);
      if (odds && rng.chance(odds)) {
        const f = rng.pick(rough.length ? rough : damp.length ? damp : plants); f.mold = true; hurt(f, GROW.rot);
        sim.say(`Mold has started on a plant at ${name}. ${rough.length ? 'Rough yard dirt needs' : damp.length ? 'Sprayed' : 'Crowded'} plants need a fan`, 'bad');
      }
    }
  }
  if (pestsAt(sim, lot)) { for (const f of plants) hurt(f, GROW.eaten); sim.say(`Pests are eating the plants at ${name}. Spray the place`, 'bad'); }
}
/** A big farm shows on the meter: the police come to notice, and in time the agents. */
function meter(sim: Sim, lot: number, plants: number) {
  const G = sim.state.x.grow, over = plants - GROW.lamps * (sim.city.lots[lotOf(lot)].barn && inCounty(sim, lot) ? COUNTY.barnLamps : 1);
  if (over <= 0 || !contraband(sim, 'weed')) { delete G.bright[lot]; return; }
  const days = (G.bright[lot] = (G.bright[lot] ?? 0) + 1), name = sim.lotName(lot);
  if (days < GROW.police) return;
  sim.crime(sim.district(lot), over * GROW.heat);
  if (days === GROW.police) sim.say(`Police have noticed how much power ${name} is using. Fewer lamps in one place would not stand out`, 'bad');
  if (days >= GROW.agents) evidence(sim, 'power', `Power bills at ${name}`, over);
}
/** Thieves cut down a farm that is nearly ready. A camera and guards put them off. */
function thieves(sim: Sim, lot: number) {
  const planters = sim.state.furn.filter(f => f.lot === lot && f.kind === 'planter');
  if (planters.length < GROW.farm) return;
  const ready = planters.filter(f => f.crop && (f.done > 0 || (f.left > 0 && f.left <= GROW.ripe)));
  if (ready.length < GROW.farm || !dice(sim, `ripe ${lot}`).chance(burglaryChance(sim, lot) * GROW.keen)) return;
  const took = ready.slice(0, GROW.armful); sim.bump('plantsStolen', took.length);
  for (const f of took) { if (f.done) { f.done = 0; f.extra = 0; delete f.shake; } else { f.left = 0; delete f.mold; } }
  sim.say(`Thieves got into ${sim.lotName(lot)} and cut down ${took.length} ripe plants. A camera or a guard would put them off`, 'bad');
}

/** What an old save keeps: what was growing or baking finishes as it would have, and nothing that fitted loses its power. */
function bringOver(sim: Sim) {
  const s = sim.state, allow = s.x.risks.allow;
  for (const f of s.furn) {
    const was = f.kind === 'planter' && !f.crop ? -6 : f.kind === 'oven' ? 4 : 0; if (!was) continue;
    if (f.done) f.extra = (f.extra ?? 0) + was * f.done;
    if (f.left > 0) f.was = was;
  }
  for (const lot of new Set(s.furn.filter(f => f.kind === 'planter').map(f => f.lot))) allow[lot] = Math.max(allow[lot] ?? 0, drawAt(s, lot));
}

export const grow = {
  fresh: (): Grow => ({ unlit: [], racks: [], bright: {}, since: false }),
  ready(sim) {
    const G = sim.state.x.grow; if (G.since) return;
    G.since = true; bringOver(sim);
  },
  hour: crewSprays,
  day(sim) {
    lights(sim);
    const s = sim.state, rooms = new Map<number, Furn[]>();
    for (const f of s.furn) if (lit(f)) rooms.set(f.lot, [...(rooms.get(f.lot) ?? []), f]);
    for (const lot of Object.keys(s.x.grow.bright).map(Number)) if (!rooms.has(lot)) delete s.x.grow.bright[lot];
    for (const [lot, plants] of rooms) { moldAndPests(sim, lot, plants); meter(sim, lot, plants.length); }
    for (const b of s.biz) if (b.faction === 0 && b.status === 'owned') thieves(sim, b.lot);
  },
} satisfies Feature<Grow>;
