import { fobCabinet, fobFloor } from '../world/fobs';
import { lotFrame, onLot } from '../world/city';
import { levelAt, planOf, type Lock } from '../world/interior';
import { floorOpen, giveFob, hasFob } from '../sim/fobs';
import { isPowerCut } from '../sim/infra';
import { homeOf, wards } from '../sim/politics';
import { startPick } from './pick';
import { picksLeft } from '../sim/picks';
import type { Door } from '../render/doors';
import type { Play } from './features';
import type { Game } from './game';
import { GRADES } from './lockpick';
import { expected } from './sitdown';
import { stashOpen } from './stash';

/** Fob readers in the world: who gets onto a locked floor, and the spare fob in the caretaker's cabinet. */

/** Floors the player was admitted to during their current visit inside a building, so hiring a ped or timing out mid-visit never locks them out of that floor or traps them in the stairwell. */
const visited = new WeakMap<Game, { lot: number; floors: Set<number> }>();

function trackVisit(g: Game, lot: number, n: number, open: boolean): boolean {
  const l = g.city.lots[lot];
  const inside = onLot(l, g.player.x, g.player.z);
  let v = visited.get(g);
  if (!inside) {
    if (v && v.lot === lot) visited.delete(g);
    return open;
  }
  if (!v || v.lot !== lot) { v = { lot, floors: new Set() }; visited.set(g, v); }
  if (open) { v.floors.add(n); return true; }
  return v.floors.has(n);
}

/** `sim/fobs.ts` knows most reasons to be let in. These few are only known out in the street. */
export function admitted(g: Game, lot: number, n: number): boolean {
  const sim = g.sim, d = sim.district(lot), w = wards(sim)[d];
  const open = floorOpen(sim, lot, n) || isPowerCut(sim, lot) || [...planOf(g.city, lot).units.values()].some(u => {
    if (u.level !== n) return false;
    const k: Lock = { id: u.place, kind: 'unit', place: u.place };
    // A rival's papers are in their home, and a sit-down or a pickup is wherever it was arranged.
    return expected(g, k) || stashOpen(g, k) || (!!w && w.back >= 0 && w.field.some(q => homeOf(sim, d, q) === u.place));
  });
  return trackVisit(g, lot, n, open);
}

/** Whether a door with a reader on it is shut to somebody trying it now. It always opens from the floor it guards. */
export function readerLocked(g: Game, door: Door): boolean {
  const n = levelAt(door.y), p = g.player, l = g.city.lots[door.lot];
  if (admitted(g, door.lot, n) || (door.lock && g.unlocked.has(door.lock.id))) return false;
  if (!onLot(l, p.x, p.z) || Math.abs(p.y - door.y) > 1.1) return true;
  // Anybody on the floor side of it gets out. The stairs are on the far side.
  const f = lotFrame(l), [ox, oz] = f.at(0, 0), v = (p.x - ox) * f.nx + (p.z - oz) * f.nz;
  return v > door.o.v + 0.15;
}
export const READER_SAYS = 'The stair door has a fob reader, and it only opens from the other side';

export const fobPlay: Play = {
  targets(g, near, out) {
    const p = g.player, here = g.interiors.at(p.x, p.z); if (!here) return;
    const l = here.plan.lot, c = fobCabinet(here.plan); if (!c || levelAt(p.y) !== c.level.n || hasFob(g.sim, l.id)) return;
    const [x, z] = lotFrame(l).at(c.u, c.v); if (!near(x, z, 2.2)) return;
    out.push({ x, y: c.level.y + 1.35, z, label: `Pick the caretaker's key cabinet · ${picksLeft(g.sim)}`, act: () => {
      if (g.mini) return;
      startPick(g, GRADES.high, "Caretaker's key cabinet", o => {
        if (o === 'lost') { g.hooks.toast('The pick snapped, and it was loud', 'bad'); g.commit(4); }
        if (o !== 'won') return;
        giveFob(g.sim, l.id); g.sfx('latch'); g.hooks.toast('A spare fob is on the hook. The lift and the stair doors are yours', 'good'); g.commit(6); g.hooks.save();
      }, 'The caretaker will sell you a fob for cash');
    } });
  },
};
/** Whether the lift asks for a fob before it stops there. */
export const floorShut = (g: Game, lot: number, n: number) => fobFloor(g.city.lots[lot], n) && !admitted(g, lot, n);
