/**
 * The garage in a tower: a real room behind the roller door, with the wanted car standing in it. It is cut out of the
 * building while the player is near, lifts its door for a fob, and the car is driven out. Where it goes and what is
 * solid are worked out here, and src/render/exporter.ts draws it.
 */
import { CURB, WALL, entryU, lotFrame, outwardYaw, type Lot } from '../world/city';
import { SPECS, type CarKind } from './carPhysics';
import type { Box, Colliders } from './physics';

/** The roller door at the end of the front that is further from the way in: metres along the front, and its size. */
export function garageDoor(l: Lot) { const w = 3, f = lotFrame(l), u = entryU(l) > f.w / 2 ? 0.5 : f.w - w - 0.5; return { u, w, h: 2.5 }; }
/** How high the ceiling is, over the pavement. */
export const HIGH = 3;

export interface Room { /** Along the front. */ u0: number; u1: number; /** How far it goes back from the front. */ depth: number }
/** The room behind the door: wider than the door where the front allows, and long enough for the car with room to walk round. */
export function garageRoom(l: Lot, kind: CarKind): Room {
  const f = lotFrame(l), d = garageDoor(l), e = entryU(l), left = d.u < e;
  return { u0: Math.max(0.15, d.u - (left ? 1 : Math.max(0, Math.min(1, d.u - e - 0.8)))), u1: Math.min(f.w - 0.15, d.u + d.w + (left ? Math.max(0, Math.min(1, e - 0.8 - d.u - d.w)) : 1)), depth: Math.min(f.d - 0.3, SPECS[kind].len + 2.4) };
}
/** Where the car stands: nose to the door, far enough in that nobody reaches it from the pavement. */
export function garageSpot(l: Lot, kind: CarKind) {
  const d = garageDoor(l), [x, z] = lotFrame(l).at(d.u + d.w / 2, Math.min(garageRoom(l, kind).depth - SPECS[kind].len / 2 - 0.25, 1.1 + SPECS[kind].len / 2));
  return { x, z, yaw: outwardYaw(l) };
}
const rect = (l: Lot, u0: number, v0: number, u1: number, v1: number, y0: number, y1: number): Box => {
  const f = lotFrame(l), [a, b] = f.at(u0, v0), [c, d] = f.at(u1, v1);
  return { x0: Math.min(a, c), z0: Math.min(b, d), x1: Math.max(a, c), z1: Math.max(b, d), y0, y1 };
};
/** What is cut out of the building: the room, and the doorway through the front wall. */
export function garageHoles(l: Lot, r: Room): [Box, Box] {
  const d = garageDoor(l);
  return [rect(l, r.u0, WALL, r.u1, r.depth, -1, CURB + HIGH), rect(l, d.u, -0.3, d.u + d.w, WALL, -1, CURB + d.h)];
}
/** Makes the room solid round its sides, with the door shut. Returns the walls, and the door on its own so that it can be lifted. */
export function garageWalls(walls: Colliders, l: Lot, r: Room): { walls: Box[]; door: Box } {
  const d = garageDoor(l), t = 0.2, put = (u0: number, v0: number, u1: number, v1: number) => { const q = rect(l, u0, v0, u1, v1, 0, CURB + HIGH); return Object.assign(walls.add(q.x0, q.z0, q.x1, q.z1, q.y0, q.y1), { keep: true }); };
  return { walls: [put(r.u0 - t, WALL, r.u0, r.depth), put(r.u1, WALL, r.u1 + t, r.depth), put(r.u0 - t, r.depth, r.u1 + t, r.depth + t), put(r.u0 - t, 0, d.u, WALL), put(d.u + d.w, 0, r.u1 + t, WALL)], door: put(d.u, -0.08, d.u + d.w, 0.12) };
}
