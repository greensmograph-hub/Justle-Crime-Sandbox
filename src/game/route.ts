import type { City, Corner } from '../world/city';
import { roadsAt, waysAt } from '../world/country';

type Spot = { x: number; z: number };
/** The nearest point of an open street, and the corners at its two ends. */
interface Snap extends Spot { a: Corner; b: Corner }

const len = (p: Spot, q: Spot) => Math.hypot(q.x - p.x, q.z - p.z);
function snap(city: City, p: Spot): Snap {
  let best: Snap | null = null, near = Infinity;
  for (const a of city.corners) for (const id of roadsAt(a)) {
    if (id < a.id) continue;
    const b = city.corners[id], dx = b.x - a.x, dz = b.z - a.z, t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.z - a.z) * dz) / (dx * dx + dz * dz)));
    const x = a.x + dx * t, z = a.z + dz * t, d = Math.hypot(p.x - x, p.z - z);
    if (d < near) { near = d; best = { x, z, a, b }; }
  }
  return best!;
}

/**
 * The shortest way along the streets from one place to another, so it goes over bridges and never across water or hills.
 * It starts and ends on the street nearest each place. A city has only about a hundred corners, so this is cheap enough
 * to work out again every time the map is drawn.
 */
export function route(city: City, from: Spot, to: Spot): Spot[] {
  const s = snap(city, from), t = snap(city, to), n = city.corners.length;
  const far = new Float64Array(n).fill(Infinity), back = new Int32Array(n).fill(-1), done = new Uint8Array(n);
  far[s.a.id] = len(s, s.a); far[s.b.id] = len(s, s.b);
  for (;;) {
    let at = -1;
    for (let i = 0; i < n; i++) if (!done[i] && far[i] < Infinity && (at < 0 || far[i] < far[at])) at = i;
    if (at < 0) break;
    done[at] = 1;
    for (const id of waysAt(city, city.corners[at])) {
      const d = far[at] + len(city.corners[at], city.corners[id]);
      if (d < far[id]) { far[id] = d; back[id] = at; }
    }
  }
  const viaA = far[t.a.id] + len(t.a, t), viaB = far[t.b.id] + len(t.b, t), end = viaA < viaB ? t.a : t.b;
  const at = (p: Spot) => ({ x: p.x, z: p.z });
  // Both on the same stretch of street: go straight there.
  if (((s.a === t.a && s.b === t.b) && len(s, t) <= Math.min(viaA, viaB)) || Math.min(viaA, viaB) === Infinity) return [at(s), at(t)];
  const path = [at(t)];
  for (let id = end.id; id >= 0; id = back[id]) path.push(at(city.corners[id]));
  path.push(at(s));
  // Standing on a corner would otherwise list it twice.
  return path.reverse().filter((p, i, all) => !i || len(p, all[i - 1]) > 0.01);
}
