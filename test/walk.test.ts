import { expect, it } from 'vitest';
import { STEP } from '../src/game/physics';
import { buildLevel, type Solid } from '../src/interiors/build';
import { WALL, generateCity } from '../src/world/city';
import { planOf, type Level, type Opening } from '../src/world/interior';

/** The player's radius, and how finely the floor is sampled. */
const R = 0.35, CELL = 0.1;

/** Doors on a floor that somebody coming off the stairs, or in from the street where there are none, could not walk to, because something solid is in the way. */
function cutOff(level: Level, solids: Solid[]): Opening[] {
  // Far enough past the back wall to stand outside a back door.
  const u1 = Math.max(...level.rooms.map(r => r.u1)) + 0.5, v1 = Math.max(...level.rooms.map(r => r.v1)) + 1, W = Math.ceil(u1 / CELL), D = Math.ceil(v1 / CELL), shut = new Uint8Array(W * D);
  for (const s of solids) {
    if (s.y1 <= level.y + STEP || s.y0 >= level.y + 1.7) continue;
    for (let j = Math.max(0, Math.floor((s.v0 - R) / CELL)); j <= Math.min(D - 1, Math.ceil((s.v1 + R) / CELL)); j++) for (let i = Math.max(0, Math.floor((s.u0 - R) / CELL)); i <= Math.min(W - 1, Math.ceil((s.u1 + R) / CELL)); i++) {
      const u = i * CELL, v = j * CELL, du = Math.max(s.u0 - u, 0, u - s.u1), dv = Math.max(s.v0 - v, 0, v - s.v1); if (du * du + dv * dv < R * R - 1e-6) shut[j * W + i] = 1;
    }
  }
  const at = (u: number, v: number) => Math.round(v / CELL) * W + Math.round(u / CELL), stairs = level.rooms.find(r => r.kind === 'stairs'), way = level.openings.find(o => o.type === 'street')!, start = stairs ? at((stairs.u0 + stairs.u1) / 2, stairs.v0 - 0.75) : at(way.u, way.v + 0.6), seen = new Uint8Array(W * D), todo = [start]; seen[start] = 1;
  while (todo.length) { const c = todo.pop()!, i = c % W; for (const n of [i > 0 ? c - 1 : -1, i < W - 1 ? c + 1 : -1, c - W, c + W]) if (n >= 0 && n < seen.length && !seen[n] && !shut[n]) { seen[n] = 1; todo.push(n); } }
  // Reached when both sides of the doorway can be stood in. The street side of a front door is not part of the floor.
  // The doors to the stairs are as wide as the open way they took the place of, and the wall between the flights stands behind their middle.
  return level.openings.filter(o => o.type && o.type !== 'stair' && ![-0.5, 0.5].every(s => { if (o.along === 'u' && o.v < WALL && s < 0) return true; for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) { const u = o.u + (o.along === 'v' ? s : 0) + i * CELL, v = o.v + (o.along === 'u' ? s : 0) + j * CELL; if (u > 0 && v > 0 && seen[at(u, v)]) return true; } return false; }));
}

it('leaves a way to every door on a furnished floor', () => {
  const bad: string[] = [];
  for (const seed of [1, 7920, 23758]) {
    const c = generateCity(seed);
    for (const l of c.lots) if (l.id % 3 === 1 || l.mark) for (const v of planOf(c, l.id).levels) {
      if (v.n === l.floors || (v.n > 2 && v.n < l.floors - 1)) continue; // roofs are open, and middle floors repeat the same kinds of room
      for (const o of cutOff(v, buildLevel(c, planOf(c, l.id), v, () => false).solids)) bad.push(`${seed}/${l.id} floor ${v.n}: ${o.type} door at ${o.u.toFixed(1)}, ${o.v.toFixed(1)}`);
    }
  }
  expect(bad.slice(0, 10)).toEqual([]);
});
