import { lotOf } from '../world/city';
import { roomsOf } from '../world/interior';
import { FURN, type FurnKind } from './data';
import type { Sim } from './sim';

/** Things that mount on a wall, such as a key fob lock. */
export interface Spot { u: number; v: number; rot: number }

/** How far off the wall's face the back of a piece sits. Just enough to count as clear of it. */
const GAP = 0.03, /** How far along a wall to look past a door or something in the way, and in what steps. */ ALONG = 3, STEP = 0.2;

/** The free spot with its back to a wall that is nearest to `u`, `v` in a place, or null when no wall has room. */
export function wallSpot(sim: Sim, lot: number, kind: FurnKind, u: number, v: number, ignore = -1): Spot | null {
  if (!sim.city.lots[lotOf(lot)]) return null;
  const { w, d } = FURN[kind], deep = d / 2 + GAP, half = w / 2 + GAP, all: (Spot & { far: number })[] = [];
  for (const r of roomsOf(sim.city, lot)) {
    // Each wall as the way a piece faces with its back to it, where its middle then is, and the run it can slide along.
    const walls = [{ rot: 0, at: r.v0 + deep, lo: r.u0 + half, hi: r.u1 - half, flat: true }, { rot: 2, at: r.v1 - deep, lo: r.u0 + half, hi: r.u1 - half, flat: true }, { rot: 1, at: r.u1 - deep, lo: r.v0 + half, hi: r.v1 - half, flat: false }, { rot: 3, at: r.u0 + deep, lo: r.v0 + half, hi: r.v1 - half, flat: false }];
    for (const { rot, at, lo, hi, flat } of walls) {
      if (hi < lo) continue;
      const near = Math.min(hi, Math.max(lo, flat ? u : v));
      for (let k = 0; k <= ALONG / STEP; k++) for (const side of k ? [1, -1] : [1]) {
        const t = near + side * k * STEP; if (t < lo || t > hi) continue;
        const spot = flat ? { u: t, v: at, rot } : { u: at, v: t, rot };
        all.push({ ...spot, far: Math.hypot(spot.u - u, spot.v - v) });
      }
    }
  }
  const found = all.sort((a, b) => a.far - b.far).find(s => sim.fits(lot, kind, s.u, s.v, s.rot, ignore));
  return found ? { u: found.u, v: found.v, rot: found.rot } : null;
}

/** Whether a piece has its back to a wall of its place. */
export function onWall(sim: Sim, lot: number, kind: FurnKind, u: number, v: number, rot: number): boolean {
  const off = FURN[kind].d / 2 + GAP;
  return roomsOf(sim.city, lot).some(r => Math.abs([v - r.v0, r.u1 - u, r.v1 - v, u - r.u0][rot % 4] - off) < 0.02);
}

/** Saves from before wall pieces had to be on a wall: anything left standing in a room moves to the nearest one. */
export function mountOnWalls(sim: Sim) {
  for (const f of sim.state.furn) {
    if (!FURN[f.kind].wall || !sim.city.lots[lotOf(f.lot)] || onWall(sim, f.lot, f.kind, f.u, f.v, f.rot)) continue;
    const to = wallSpot(sim, f.lot, f.kind, f.u, f.v, f.id); if (to) Object.assign(f, to);
  }
}
