import type { Part } from '../render/carData';
import { KIND } from '../render/vehicles';
import type { CarKind } from './carPhysics';

/** One door, lid or tailgate of one car. */
export interface Hinge { /** 0 shut to 1 wide open. */ at: number; want: number; /** Seconds until it is let go and falls shut. */ hold: number }
export interface Doored { kind: CarKind; /** Null while everything is shut. */ hinges: Hinge[] | null }
export const partsOf = (k: CarKind): Part[] => KIND[k].parts;
export const isDoor = (p: Part) => p.kind === 'door' || p.kind === 'slide';
export const hasTrunk = (k: CarKind) => partsOf(k).some(p => !isDoor(p));

/** Opens or shuts the parts that `which` picks. A hold of Infinity leaves them open until somebody shuts them or drives off. */
export function swing(c: Doored, which: (p: Part) => boolean, open: boolean, hold = Infinity, from = 0) {
  const parts = partsOf(c.kind); if (!parts.some(which) || (!open && !c.hinges)) return;
  c.hinges ??= parts.map(() => ({ at: 0, want: 0, hold: 0 }));
  parts.forEach((p, i) => { if (which(p)) { const h = c.hinges![i]; h.want = open ? 1 : 0; h.hold = hold; h.at = Math.max(h.at, from); } });
}
export const isOpen = (c: Doored, which: (p: Part) => boolean) => !!c.hinges && partsOf(c.kind).some((p, i) => which(p) && c.hinges![i].want > 0);
export const trunk = (p: Part) => !isDoor(p);
/** The front door on one side: -1 is the driver's. */
export const frontDoor = (side: number) => (p: Part) => isDoor(p) && p.row === 0 && p.side === side;

/** Moves every hinge on. Runs with the picture rather than the game, so a lid still opens behind a panel. */
export function turnHinges(c: Doored, dt: number, onShut?: () => void) {
  const all = c.hinges; if (!all) return;
  let busy = false;
  for (const h of all) {
    if (h.want && (h.hold -= dt) <= 0) h.want = 0;
    // Pushed open with a little ease, and dropped shut faster at the end.
    const was = h.at; if (h.want) h.at += (1 - h.at) * (1 - Math.exp(-dt * 9)); else h.at = Math.max(0, h.at - dt * (1.6 + 2.2 * (1 - h.at)));
    if (was > 0 && h.at === 0) onShut?.();
    if (h.want || h.at > 0) busy = true;
  }
  if (!busy) c.hinges = null;
}
