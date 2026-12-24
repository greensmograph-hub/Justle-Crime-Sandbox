import { expect, it } from 'vitest';
import { Colliders, STEP } from '../src/game/physics';
import { buildLevel } from '../src/interiors/build';
import { generateCity, lotHeight, skeleton } from '../src/world/city';
import { levelY, planOf } from '../src/world/interior';

/** The player's radius, and the clear height wanted over every step. The view is 1.6 up and the body 1.7 tall. */
const R = 0.35, HEADROOM = 1.95;

it('lets a player walk every staircase to the roof and back with room over their head', () => {
  const bad = new Set<string>(); let walks = 0;
  for (const seed of [1, 7920, 23758, 31677]) {
    const c = generateCity(seed), seen = new Set<string>();
    for (const l of c.lots) {
      if (l.mark && l.mark !== 'clocktower') continue; // one big room, with no stairs
      // Staircases depend only on how many floors there are and whether there is a basement, so one building of each sort will do.
      const k = skeleton(l), c0 = k.u, p = planOf(c, l.id), sort = `${l.floors} floors${p.basement ? ' and a basement' : ''}${l.slant ? `, corner ${c0 ? 'right' : 'left'}` : ''}${l.mark ? ', clock tower' : ''}${p.levels.some(v => v.rooms.some(r => r.deck)) ? ', two-storey club' : ''}`, w = new Colliders(); if (seen.has(sort)) continue; seen.add(sort);
      for (const v of p.levels) for (const s of buildLevel(c, p, v, () => false).solids) w.add(s.u0, s.v0, s.u1, s.v1, s.y0, s.y1);
      for (const v of p.levels) if (v.n < l.floors) for (const lane of [-0.22, 0, 0.2]) for (const up of [true, false]) for (const speed of [2, 4, 7]) {
        const high = v.n + 1 === l.floors ? lotHeight(l) : levelY(v.n + 1), end = k.back - 0.6, flights = [[0.93 + lane, k.s0 + 0.36], [0.93 + lane, end], [2.17 + lane, end], [2.17 + lane, k.s0 + 0.36]], path = (high - v.y > 4 ? [...flights, ...flights] : flights).map(([u, v]) => [c0 + u, v]); if (!up) path.reverse();
        const q = { x: path[0][0], y: up ? v.y : high, z: path[0][1] }, at = `${sort}, ${up ? 'up from' : 'down to'} level ${v.n}`; let i = 1, room = Infinity; walks++;
        for (let t = 0; i < path.length && t < 1200; t++) {
          const du = path[i][0] - q.x, dv = path[i][1] - q.z, d = Math.hypot(du, dv); if (d < 0.13) { i++; continue; }
          q.x += (du / d) * speed / 60; q.z += (dv / d) * speed / 60; w.resolve(q, R, q.y, STEP); q.y = w.top(q.x, q.z, q.y, -9, STEP);
          room = Math.min(room, w.ceiling(q.x, q.z, R - 0.01, q.y + STEP) - q.y);
        }
        if (i < path.length || Math.abs(q.y - (up ? high : v.y)) > 0.25) bad.add(`${at}: stuck`);
        if (room < HEADROOM) bad.add(`${at}: only ${room.toFixed(2)} m of headroom`);
      }
    }
  }
  expect(walks).toBeGreaterThan(500);
  expect([...bad].slice(0, 12)).toEqual([]);
});
