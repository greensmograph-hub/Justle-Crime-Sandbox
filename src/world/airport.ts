import type { Block, Strip } from './city';

/**
 * The county airfield. It takes the place of the farm field furthest from the shops. The landside, by the road, has the
 * terminal and the freight apron. Behind a fence with one gate is the airside: the hangar, the tower and the runway.
 * Everything is measured from the block, so the world, the drawing and the rules agree.
 */
export interface Airport {
  block: number; airside: Strip;
  /** The gap in the fence that security stands at, along its north side. */ gate: Strip;
  /** Where a car is left to be sent abroad. */ freight: Strip;
  terminal: Strip; tower: Strip; hangar: Strip; runway: Strip;
  /** Where each of the people stands. `arrivals` is left empty, for whoever flies in later. */ spots: Record<'clerk' | 'security' | 'handler' | 'freight' | 'pilot' | 'arrivals', { x: number; z: number }>;
}
export function layAirport(b: Block): Airport {
  const W = b.x1 - b.x0, H = b.z1 - b.z0, box = (u0: number, v0: number, u1: number, v1: number): Strip => ({ x0: b.x0 + u0, x1: b.x0 + u1, z0: b.z0 + v0, z1: b.z0 + v1 }), at = (u: number, v: number) => ({ x: b.x0 + u, z: b.z0 + v });
  const fence = 34, terminal = box(8, 15, 36, 25), hangar = box(W - 32, 46, W - 8, 62);
  return {
    block: b.id, airside: box(4, fence, W - 4, H - 4), gate: box(40, fence - 0.5, 45, fence + 0.5), freight: box(W - 36, 8, W - 8, 28), terminal, tower: box(10, 42, 15, 47), hangar, runway: box(8, H - 26, W - 8, H - 10),
    spots: { clerk: at(18, 13.6), security: at(39, fence - 1.6), handler: at(32, fence - 2), freight: at(W - 37.5, 16), pilot: at(W - 20, 44), arrivals: at(30, 13.6) },
  };
}
export const inStrip = (s: Strip, x: number, z: number) => x > s.x0 && x < s.x1 && z > s.z0 && z < s.z1;
