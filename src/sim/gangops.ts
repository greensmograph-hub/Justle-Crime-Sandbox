import { Rng } from '../core/rng';
import { GANGS, ITEMS, type Gang, type Item } from './data';
import { bumpGangFed } from './feds';
import type { Feature } from './features';
import {
  PRINCIPLES,
  RACKETS,
  bossPrinciple,
  filesOf,
  known,
  working,
  type Racket,
} from './nemesis';
import { bossOf, outfitOf, person, shopsOf } from './rivals';
import type { Sim } from './sim';

/**
 * Autonomous rival gang production chains and supply lines.
 * Each gang runs real production rackets governed by its Boss's Principle, staffed by its
 * Manager (efficiency), Operator (production), and Runner (distribution to shops/corners).
 * Taking out any of those key roles on the Murder Board directly disrupts the gang's economy.
 */
export type OpsStatus = 'running' | 'halved' | 'no_operator' | 'no_runner' | 'idle';

export interface GangChain {
  rackets: Racket[];
  stock: Partial<Record<Item, number>>;
  producedToday: number;
  soldToday: number;
  earnedToday: number;
  status: OpsStatus;
  knownRacket?: boolean;
}

export interface GangOps {
  byGang: Partial<Record<Gang, GangChain>>;
}

const of = (sim: Sim): GangOps => sim.state.x.gangops;

function freshChain(sim: Sim, g: Gang): GangChain {
  const allowed = PRINCIPLES[bossPrinciple(sim, g)].allows;
  return {
    rackets: [allowed[0]],
    stock: {},
    producedToday: 0,
    soldToday: 0,
    earnedToday: 0,
    status: 'running',
  };
}

/** Returns (and initializes if needed) the autonomous operations record for a gang. */
export function gangOpsOf(sim: Sim, g: Gang): GangChain {
  const x = of(sim);
  x.byGang ??= {};
  return (x.byGang[g] ??= freshChain(sim, g));
}

/** Whether the player has uncovered enough intel to see this gang's active rackets and code. */
export function knowsGangOps(sim: Sim, g: Gang): boolean {
  const o = outfitOf(sim, g);
  const c = gangOpsOf(sim, g);
  if (c.knownRacket || o.found) return true;
  const b = bossOf(o);
  if (b && person(sim, b)?.met) return true;
  const knownJobs = filesOf(sim, g).filter(f => f.job && known(sim, f, 'job')).length;
  return knownJobs >= 2;
}

/** Marks a gang's rackets and code as uncovered on the Murder Board. */
export function revealGangOps(sim: Sim, g: Gang): void {
  gangOpsOf(sim, g).knownRacket = true;
}

/** Human-readable status line for the Murder Board. */
export function opsStatusText(c: GangChain): string {
  switch (c.status) {
    case 'no_operator': return 'Production stalled — Operator down';
    case 'no_runner': return 'Supply choked — Runner down';
    case 'halved': return 'Half output — Manager missing';
    case 'idle': return 'Operations shut down';
    default: return 'Supply chain flowing';
  }
}

/** Returns physical racket goods from a gang's lair stock when the player raids their safehouse. */
export function gangLootItems(sim: Sim, g: Gang, rng: Rng): { item: Item; n: number }[] {
  const c = gangOpsOf(sim, g);
  const out: { item: Item; n: number }[] = [];
  for (const r of c.rackets) {
    const spec = RACKETS[r];
    const have = Math.floor(c.stock[spec.item] ?? 0);
    const take = Math.max(2, Math.min(ITEMS[spec.item].crate, have || Math.round(ITEMS[spec.item].crate * rng.range(0.3, 0.6))));
    c.stock[spec.item] = Math.max(0, have - take);
    out.push({ item: spec.item, n: take });
  }
  return out.slice(0, 2);
}

function alignWithPrinciple(sim: Sim, g: Gang, c: GangChain): void {
  const allowed = PRINCIPLES[bossPrinciple(sim, g)].allows;
  const kept = c.rackets.filter(r => allowed.includes(r));
  if (kept.length !== c.rackets.length) {
    c.rackets = kept.length ? kept : [allowed[0]];
  } else if (!c.rackets.length) {
    c.rackets = [allowed[0]];
  }
}

function stepGang(sim: Sim, g: Gang): void {
  const o = outfitOf(sim, g), c = gangOpsOf(sim, g);
  c.producedToday = 0;
  c.soldToday = 0;
  c.earnedToday = 0;

  if (o.gone) {
    c.status = 'idle';
    return;
  }

  alignWithPrinciple(sim, g, c);

  const hasOp = !!working(sim, g, 'operator');
  const hasRunner = !!working(sim, g, 'runner');
  const hasMgr = !!working(sim, g, 'manager');
  const allowed = PRINCIPLES[bossPrinciple(sim, g)].allows;

  // Autonomous expansion: invest surplus gangCash into additional allowed rackets.
  if ((hasOp || hasMgr) && c.rackets.length < Math.min(3, allowed.length)) {
    const next = allowed.find(r => !c.rackets.includes(r));
    if (next && sim.state.gangCash[g] >= RACKETS[next].setupCost + 450) {
      sim.state.gangCash[g] -= RACKETS[next].setupCost;
      c.rackets.push(next);
    }
  }

  // 1. Production (Operator required; Manager doubles efficiency from 0.5x to 1.0x).
  const mult = hasMgr ? 1 : 0.5;
  if (hasOp) {
    for (const r of c.rackets) {
      const spec = RACKETS[r];
      const made = Math.max(1, Math.round(spec.units * mult));
      c.stock[spec.item] = Math.min(48, (c.stock[spec.item] ?? 0) + made);
      c.producedToday += made;
      if (spec.hard) bumpGangFed(sim, g, 1.2);
    }
  }

  // 2. Distribution & Sales (Runner required to move stock into storefronts & corners).
  const shops = shopsOf(sim, g).filter(b => b.status !== 'shut' && !sim.isClosed(b));
  const corners = sim.corners(g);
  const reach = Math.max(1, shops.length + Math.floor(corners / 2));

  if (hasRunner) {
    for (const r of c.rackets) {
      const spec = RACKETS[r];
      const avail = Math.floor(c.stock[spec.item] ?? 0);
      if (avail <= 0) continue;

      // Physically stock their controlled storefronts so raiding/smashing their backrooms yields real goods.
      if (shops.length) {
        const shop = shops[(sim.state.day + g) % shops.length];
        const drop = Math.min(avail, 2);
        shop.store[spec.item] = Math.min(18, (shop.store[spec.item] ?? 0) + drop);
      }

      const sellQty = Math.min(avail, Math.max(2, Math.round(spec.units * 0.65 * Math.min(2.2, 0.7 + reach * 0.25))));
      c.stock[spec.item] = Math.max(0, avail - sellQty);
      const rev = Math.round(sellQty * spec.value * 0.65);
      sim.state.gangCash[g] += rev;
      c.soldToday += sellQty;
      c.earnedToday += rev;
    }
  }

  // Update operational status for the Murder Board.
  if (!hasOp) c.status = 'no_operator';
  else if (!hasRunner) c.status = 'no_runner';
  else if (!hasMgr) c.status = 'halved';
  else c.status = 'running';
}

export const gangops: Feature<GangOps> = {
  fresh: (): GangOps => ({ byGang: {} }),
  ready(sim) {
    for (const g of GANGS) if (!outfitOf(sim, g).gone) gangOpsOf(sim, g);
  },
  day(sim) {
    for (const g of GANGS) stepGang(sim, g);
  },
};
