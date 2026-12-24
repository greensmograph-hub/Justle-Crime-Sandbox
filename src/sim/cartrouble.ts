/** What can go wrong with cars, now and then: one the police left out, one that belongs to a gang boss, and somebody who wants the player's own. The street half is src/game/cartrouble.ts. */
import { Rng, dist2 } from '../core/rng';
import { GANGS, type Gang } from './data';
import type { Feature } from './features';
import { spotsFor } from './exporter';
import { fits, nerve } from './flash';
import { crossed, outfitOf, shopsOf } from './rivals';
import { SCHEDULE, within } from './schedule';
import type { Sim } from './sim';
import { lotPoint } from '../world/city';

export interface Planted { x: number; z: number; yaw: number; kind: string; paint: number; /** In `sim.now()` hours. */ until: number }
export interface CarTrouble {
  bait: Planted | null; boss: (Planted & { gang: Gang; /** When the player took it, or 0. */ taken: number }) | null; /** The day each may turn up again. */ next: { bait: number; boss: number };
  /** The last time somebody went for the player's car, and where they left it. */ jumped: number; left: { x: number; z: number } | null;
}
export const TROUBLE = {
  /** Cars the player has sold before the police put one out for them. */ known: 3, /** Days a bait car stands, and until the next. */ bait: [3, 5] as const, /** The same for a boss's car. */ boss: [4, 6] as const,
  /** What taking a boss's car does to them, what bringing it back undoes, and the hours before they come for it. */ anger: 25, ease: 20, come: 8, /** Meters from its place that counts as back, and the damage they put up with. */ near: 18, scratch: 0.15,
  /** `carShow` from which somebody wants it, the odds at each look, what each point adds, and hours of rest after. */ show: 18, odds: 0.012, per: 0.001, rest: 96, /** Damage it takes while they have it. */ rough: 0.05,
};
export const of = (sim: Sim): CarTrouble => sim.state.x.cartrouble;
/** Odds that somebody goes for the player's car right now, stopped in traffic. By how showy it is, which is `carShow`, where it is, and who is along. */
export function jackOdds(sim: Sim, show: number, corner: number): number {
  const x = of(sim), room = fits(sim, sim.city.corners[corner].district), rough = room < 30 ? 1.3 : room >= 45 ? 0.7 : 1; if (show < TROUBLE.show || sim.control(corner) === 0 || sim.now() < x.jumped + TROUBLE.rest) return 0;
  return (TROUBLE.odds + (show - TROUBLE.show) * TROUBLE.per) * (within(sim.state.hour, SCHEDULE.night) ? 1.6 : 0.7) * rough * nerve(sim);
}
/** They have it now. */
export function bossRobbed(sim: Sim) { const b = of(sim).boss; if (!b || b.taken) return; b.taken = sim.now(); const h = sim.state.hostility; h[b.gang] = Math.min(100, h[b.gang] + TROUBLE.anger); }
/** Nobody brought it back, so they come for whoever took it. */
export function bossComes(sim: Sim): Gang | null { const x = of(sim), b = x.boss; if (!b?.taken || sim.now() < b.taken + TROUBLE.come) return null; x.boss = null; x.next.boss = sim.state.day + TROUBLE.boss[0] + TROUBLE.boss[1]; crossed(sim, b.gang, 10); return b.gang; }
/** The player put it back where it was. */
export function bossRepaid(sim: Sim, damage: number): boolean {
  const x = of(sim), b = x.boss; if (!b?.taken) return false; x.boss = null; x.next.boss = sim.state.day + TROUBLE.boss[1]; if (damage > TROUBLE.scratch) return false;
  const h = sim.state.hostility; h[b.gang] = Math.max(0, h[b.gang] - TROUBLE.ease); return true;
}
function plant(sim: Sim, rng: Rng, kinds: string[], days: number, near?: { x: number; z: number }): Planted | null {
  const taken = [...sim.state.x.exporter.list, ...[of(sim).bait, of(sim).boss].filter(q => !!q)], all = spotsFor(sim, 'kerb').filter(q => taken.every(o => dist2(o.x, o.z, q.x, q.z) > 900));
  const list: { x: number; z: number; yaw: number }[] = near ? sim.city.parked.filter(q => !q.kind && taken.every(o => dist2(o.x, o.z, q.x, q.z) > 100)).map(q => ({ ...q, d: dist2(q.x, q.z, near.x, near.z) })).filter(q => q.d < 3600).sort((a, b) => a.d - b.d).slice(0, 3) : all;
  if (!list.length) return null; const q = rng.pick(list); return { x: q.x, z: q.z, yaw: q.yaw, kind: rng.pick(kinds), paint: rng.int(0, 15), until: sim.now() + days * 24 };
}
export function plantBait(sim: Sim, rng: Rng) { const x = of(sim); x.bait = plant(sim, rng, ['coupe', 'offroad'], TROUBLE.bait[0]); x.next.bait = sim.state.day + TROUBLE.bait[0] + TROUBLE.bait[1]; }
export function plantBoss(sim: Sim, rng: Rng, gang: Gang) {
  const x = of(sim), shop = shopsOf(sim, gang)[0]; x.next.boss = sim.state.day + TROUBLE.boss[0] + TROUBLE.boss[1]; if (!shop) return;
  const p = plant(sim, rng, ['limo', 'coupe'], TROUBLE.boss[0], lotPoint(sim.lot(shop), 0)); x.boss = p && { ...p, gang, taken: 0 };
}
export const cartrouble = {
  fresh: (): CarTrouble => ({ bait: null, boss: null, next: { bait: 0, boss: 0 }, jumped: -999, left: null }),
  hour(sim) {
    const x = of(sim), now = sim.now(); if (x.bait && x.bait.until <= now) x.bait = null;
    if (x.boss && !x.boss.taken && x.boss.until <= now) x.boss = null;
  },
  day(sim) {
    const x = of(sim), s = sim.state, rng = new Rng((s.seed ^ Math.imul(s.day + 11, 0x2545f49)) >>> 0); if ((s.stats.cars ?? 0) < TROUBLE.known) return;
    if (!x.bait && s.day >= x.next.bait) plantBait(sim, rng);
    if (!x.boss && s.day >= x.next.boss) { const gangs = GANGS.filter(g => !outfitOf(sim, g).gone && shopsOf(sim, g).length); if (gangs.length) plantBoss(sim, rng, rng.pick(gangs)); }
  },
} satisfies Feature<CarTrouble>;
