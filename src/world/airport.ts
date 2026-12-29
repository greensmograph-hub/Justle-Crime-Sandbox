import { dist2 } from '../core/rng';
import { readdress } from './address';
import type { Block, City, Lot, Strip } from './city';

/**
 * The county airfield. It takes the place of the farm field furthest from the shops. The landside, by the road, has the
 * terminal and the freight apron. Behind a fence with one gate is the airside: the hangar, the tower and the runway.
 * Everything is measured from the block, so the world, the drawing and the rules agree.
 */
export interface Airport {
  block: number; airside: Strip;
  /** The terminal's back door, the one way through the fence along its north side. */ gate: Strip;
  /** Where a car is left to be sent abroad. */ freight: Strip;
  terminal: Strip; tower: Strip; hangar: Strip; runway: Strip;
  /** Where each of the people stands. `arrivals` is left empty, for whoever flies in later. */ spots: Record<'clerk' | 'security' | 'handler' | 'freight' | 'pilot' | 'ground' | 'arrivals', { x: number; z: number }>;
}
/**
 * The terminal's floor plan, in metres from its front left corner as somebody facing it from the road sees it: `u` along
 * the front and `v` in from it. The hall runs across the front, with security and baggage claim behind it. The only way
 * airside is in at the front door, through security and out of the back door, which is the gate in the fence.
 */
export const TERMINAL = {
  w: 28, d: 19, /** Where the hall ends, and where security ends and baggage claim begins. */ hall: 8, split: 12,
  /** The front door and the door to the apron. */ front: 14, gate: 6, /** The front windows: where each starts and ends, and their height above the floor. */ panes: [[1.4, 4.4], [5.4, 8.4], [9.4, 12.4], [15.6, 18.6], [19.6, 22.6], [23.6, 26.6]] as const, sill: 1, head: 2.9,
};
/** The same pavement outlines drive the county mesh and its ground-cover exclusions. */
export function airportPaving(a: Airport, b: Block): Strip[] {
  const { terminal: t, hangar: h, airside: s, runway } = a;
  return [
    a.freight, runway,
    { x0: t.x0 - 4, x1: b.x0 + 52, z0: b.z0, z1: t.z0 },
    { x0: t.x0, x1: h.x0 - 4, z0: s.z0, z1: runway.z0 },
    { x0: h.x0 - 4, x1: h.x1 + 2, z0: s.z0, z1: Math.min(h.z1, runway.z0) },
  ];
}

export function layAirport(b: Block): Airport {
  const W = b.x1 - b.x0, H = b.z1 - b.z0, box = (u0: number, v0: number, u1: number, v1: number): Strip => ({ x0: b.x0 + u0, x1: b.x0 + u1, z0: b.z0 + v0, z1: b.z0 + v1 }), at = (u: number, v: number) => ({ x: b.x0 + u, z: b.z0 + v });
  const fence = 34, terminal = box(8, fence - TERMINAL.d, 8 + TERMINAL.w, fence), hangar = box(W - 32, 46, W - 8, 62), inside = (u: number, v: number) => ({ x: terminal.x1 - u, z: terminal.z0 + v }), door = terminal.x1 - TERMINAL.gate;
  return {
    block: b.id, airside: box(4, fence, W - 4, H - 4), gate: { x0: door - 0.55, x1: door + 0.55, z0: terminal.z1 - 0.5, z1: terminal.z1 + 0.5 }, freight: box(W - 36, 8, W - 8, 28), terminal, tower: box(10, 42, 15, 47), hangar, runway: box(8, H - 26, W - 8, H - 10),
    spots: { clerk: inside(22.5, 1.5), security: inside(4.3, 12.6), handler: inside(21, 10.7), freight: at(W - 37.5, 16), pilot: at(W - 20, 44), ground: at(37, 41), arrivals: inside(25, 6) },
  };
}
/** Puts the terminal up as a building with rooms, on the end of the list so that no other building changes its number. */
export function placeTerminal(city: City): Lot | undefined {
  const a = city.country?.airport; if (!a || city.lots.some(l => l.mark === 'terminal')) return;
  const t = a.terminal, x = (t.x0 + t.x1) / 2, z = t.z0, b = city.blocks[a.block];
  const l: Lot = { id: city.lots.length, block: a.block, x0: t.x0, x1: t.x1, z0: t.z0, z1: t.z1, face: 0, floors: 1, style: 0, tint: 0.5, corner: city.corners.reduce((p, q) => (dist2(q.x, q.z, x, z) < dist2(p.x, p.z, x, z) ? q : p)).id, biz: null, name: 'County Airfield Terminal', mark: 'terminal' };
  city.lots.push(l);
  // A few cars left out front by people who are away.
  for (const u of [34, 38.5, 47.5]) city.parked.push({ x: b.x0 + u, z: b.z0 + 9, yaw: 0 });
  readdress(city);
  return l;
}
export const inStrip = (s: Strip, x: number, z: number) => x > s.x0 && x < s.x1 && z > s.z0 && z < s.z1;
