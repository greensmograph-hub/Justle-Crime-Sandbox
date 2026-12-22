/**
 * Power. Every place you own can supply only so much, and the bigger machines draw on it. Nothing already standing is ever
 * switched off: a place that held more than its supply before there was a limit keeps that much.
 */
import { unitOf } from '../world/interior';
import { FURN, POWER, type FurnKind } from './data';
import type { Sim, State } from './sim';

export const drawOf = (k: FurnKind) => FURN[k].draw ?? 0;
export const drawAt = (s: State, lot: number) => s.furn.reduce((n, f) => n + (f.lot === lot ? drawOf(f.kind) : 0), 0);
/** What the building itself supplies. */
export function supplyOf(sim: Sim, lot: number): number {
  const u = unitOf(sim.city, lot); if (u) return POWER.units[u.kind];
  const b = sim.bizAt(lot); return (b && POWER.shops[sim.kind(b)]) || POWER.shop;
}
export const powerCap = (sim: Sim, lot: number) => Math.max(supplyOf(sim, lot), sim.state.x.risks.allow[lot] ?? 0);
export const powerUsed = (sim: Sim, lot: number) => drawAt(sim.state, lot);
export const powerFree = (sim: Sim, lot: number) => Math.max(0, powerCap(sim, lot) - powerUsed(sim, lot));
export const powerShort = (sim: Sim, lot: number, k: FurnKind) => drawOf(k) > 0 && drawOf(k) > powerFree(sim, lot);
export const powerText = (sim: Sim, lot: number) => `${powerUsed(sim, lot)} of ${powerCap(sim, lot)} kW used, ${powerFree(sim, lot)} free`;
