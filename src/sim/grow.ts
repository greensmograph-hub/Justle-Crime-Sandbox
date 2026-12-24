/**
 * Growing weed: what a crop costs while it grows and what can happen to it. Plants take days, need water and a grow light
 * each, and a big room of them brings mold, smell, attention and thieves. Planters that were already growing in an old save
 * carry no `crop` mark, and finish under the old rules.
 */
import { money } from '../core/money';
import { hashSeed, Rng } from '../core/rng';
import { dark } from './lease';
import { evidence } from './feds';
import type { Feature } from './features';
import { contraband } from './laws';
import { pestsAt } from './pests';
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
  /** Lamps in one place that pass for ordinary use. Police notice the rest after some days, and agents later. */ lamps: 8, police: 2, heat: 2, agents: 5,
  /** A farm has at least this many planters. Its plants are worth stealing this near harvest, and thieves try this much harder. */ farm: 3, ripe: 24, keen: 3, /** Plants they can cut down in a night. */ armful: 4,
};
export interface Grow { /** Places whose light bill went unpaid today. */ unlit: number[]; /** Days in a row a place has had too many lamps lit, by place. */ bright: Record<number, number>; /** Whether an old save has been brought over. */ since: boolean }

/** A new planting, under the present rules. */
export function sow(f: Furn) { f.crop = true; f.wet = 1; f.parched = 0; f.hurt = 0; delete f.mold; }
/** Whether a plant is in the ground under a lamp. */
const lit = (f: Furn) => f.kind === 'planter' && !!f.crop && f.left > 0;
export const lampsAt = (sim: Sim, lot: number) => sim.state.furn.reduce((n, f) => n + (f.lot === lot && lit(f) ? 1 : 0), 0);
export const lampRate = (sim: Sim, f: Furn) => (f.crop && sim.state.x.grow.unlit.includes(f.lot) ? GROW.unlit : 1);
/** What a plant looks like, from how far along it is. */
export const stageOf = (grown: number) => (grown < 0.34 ? 'Seedling' : grown < 0.75 ? 'Leafy' : 'Flowering');
/** Whether the fans in a place keep up with what grows there. */
export const aired = (sim: Sim, lot: number) => sim.state.furn.filter(f => f.lot === lot && f.kind === 'fan').length * GROW.fan >= lampsAt(sim, lot);

const hurt = (f: Furn, share: number) => { f.hurt = Math.min(GROW.ruined, (f.hurt ?? 0) + share); };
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
    } else if (plants.length >= GROW.crowd && rng.chance(GROW.mold)) {
      const f = rng.pick(plants); f.mold = true; hurt(f, GROW.rot);
      sim.say(`Mold has started on a plant at ${name}. Crowded plants need a fan`, 'bad');
    }
  }
  if (pestsAt(sim, lot)) { for (const f of plants) hurt(f, GROW.eaten); sim.say(`Pests are eating the plants at ${name}. Spray the place`, 'bad'); }
}
/** A big farm shows on the meter: the police come to notice, and in time the agents. */
function meter(sim: Sim, lot: number, plants: number) {
  const G = sim.state.x.grow, over = plants - GROW.lamps;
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
  fresh: (): Grow => ({ unlit: [], bright: {}, since: false }),
  ready(sim) {
    const G = sim.state.x.grow; if (G.since) return;
    G.since = true; bringOver(sim);
  },
  day(sim) {
    lights(sim);
    const s = sim.state, rooms = new Map<number, Furn[]>();
    for (const f of s.furn) if (lit(f)) rooms.set(f.lot, [...(rooms.get(f.lot) ?? []), f]);
    for (const lot of Object.keys(s.x.grow.bright).map(Number)) if (!rooms.has(lot)) delete s.x.grow.bright[lot];
    for (const [lot, plants] of rooms) { moldAndPests(sim, lot, plants); meter(sim, lot, plants.length); }
    for (const b of s.biz) if (b.faction === 0 && b.status === 'owned') thieves(sim, b.lot);
  },
} satisfies Feature<Grow>;
