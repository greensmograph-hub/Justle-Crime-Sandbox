import { Rng } from '../core/rng';
import { backDoors, backStep, footing, meets } from './backdoors';
import { SIDEWALK, lotFrame, type Block, type District, type Facing, type Landmark, type Lot, type Prop, type Strip } from './city';
import type { Doings } from './variety';

/**
 * Chain link behind the buildings. Yards are fenced off from their neighbours with a way in left open, and the narrow
 * alleys that lead to them from the street get a gate. Some gates are shut for good, but never so that a back door can't
 * be reached. Like the other fences these draw from random numbers of their own, and none stands on a pavement.
 */
const LONG = 2.68, /** Room left to walk between one yard's fence and whatever is across from it. */ PASS = 1.9;
interface Ground { seed: number; blocks: Block[]; districts: District[]; lots: Lot[]; props: Prop[]; parked: { x: number; z: number }[]; landmarks: Landmark[]; spots: readonly Doings[]; blocked: (x: number, z: number, g: number) => boolean }
const grow = (s: Strip, g: number): Strip => ({ x0: s.x0 - g, x1: s.x1 + g, z0: s.z0 - g, z1: s.z1 + g });
const touches = (s: Strip, p: { x: number; z: number }, g: number) => p.x > s.x0 - g && p.x < s.x1 + g && p.z > s.z0 - g && p.z < s.z1 + g;

/** The narrow alleys between the buildings of a block, which run from the pavement into the yard. */
export function lanes(mine: Lot[]): { gap: Strip; /** Which end is the street. */ out: 1 | -1 }[] {
  const found: { gap: Strip; out: 1 | -1 }[] = [];
  for (const side of mine) if (side.face > 1) for (const row of mine) if (row.face < 2) {
    const x0 = Math.max(side.x0, row.x0), x1 = Math.min(side.x1, row.x1); if (x1 - x0 < 1) continue;
    const [z0, z1] = side.z0 > row.z1 ? [row.z1, side.z0] : [side.z1, row.z0]; if (z1 - z0 < 1.3 || z1 - z0 > 2.6) continue;
    const l = found.find(f => Math.abs(f.gap.z0 - z0) < 0.1 && f.out === (side.face === 2 ? -1 : 1)); if (l) { l.gap.x0 = Math.min(l.gap.x0, x0); l.gap.x1 = Math.max(l.gap.x1, x1); } else found.push({ gap: { x0, x1, z0, z1 }, out: side.face === 2 ? -1 : 1 });
  }
  return found;
}

export function backyards(c: Ground): Prop[] {
  const rng = new Rng(c.seed ^ 0x5bd1e995), doors = backDoors(c), out: Prop[] = [];
  for (const b of c.blocks) {
    const kind = c.districts[b.district].kind; if (b.kind !== 'built' || b.cut || b.yard || kind === 'suburb') continue;
    const mine = c.lots.filter(l => l.block === b.id); if (mine.length < 4) continue;
    const here = c.props.filter(p => touches(b, p, 0) && p.kind !== 'vent' && p.kind !== 'lights'), feet = here.map(p => footing(p)), cars = c.parked.filter(p => touches(b, p, 3)), spots = c.spots.filter(p => touches(b, p, 0)), ways = lanes(mine);
    const steps = mine.flatMap(l => (doors.has(l.id) ? [backStep(l, doors.get(l.id)!)] : [])), mouths = ways.map(w => ({ ...w.gap, x0: w.gap.x0 - (w.out > 0 ? 2.4 : 0), x1: w.gap.x1 + (w.out < 0 ? 2.4 : 0) }));
    const inner = grow(b, -SIDEWALK - 0.3), groups: { props: Prop[]; from: Lot | null }[] = [];

    for (const l of rng.shuffle([...mine])) {
      if (l.slant || l.mark || !rng.chance(doors.has(l.id) ? 0.85 : 0.4)) continue;
      const f = lotFrame(l), beside = mine.filter(o => o !== l && meets(grow(l, 0.3), o)), mates = groups.filter(g => g.from && (beside.includes(g.from) || g.from === l)).flatMap(g => g.props), others = groups.filter(g => g.from && !beside.includes(g.from)).flatMap(g => g.props), made: Prop[] = [];
      const put = (u: number, v: number, alongU: boolean) => {
        const [x, z] = f.at(u, v), alongX = alongU === l.face < 2, face: Facing = alongX ? 1 : 3, s: Strip = alongX ? { x0: x - LONG / 2, x1: x + LONG / 2, z0: z - 0.1, z1: z + 0.1 } : { x0: x - 0.1, x1: x + 0.1, z0: z - LONG / 2, z1: z + LONG / 2 };
        const same = mates.some(p => p.face === face && Math.abs(p.x - x) < (alongX ? LONG * 0.6 : 0.5) && Math.abs(p.z - z) < (alongX ? 0.5 : LONG * 0.6)); if (same) return true;
        const fits = s.x0 > inner.x0 && s.x1 < inner.x1 && s.z0 > inner.z0 && s.z1 < inner.z1 && !c.blocked(x, z, LONG / 2) && !feet.some(q => meets(grow(s, 0.4), q)) && !cars.some(q => touches(s, q, 2.7)) && !spots.some(q => touches(s, q, 2))
          && !steps.some(q => meets(grow(s, 0.05), q)) && !mouths.some(q => meets(s, q)) && !others.some(p => meets(grow(s, PASS), footing(p))) && mine.every(o => o === l || (!alongU && beside.includes(o)) || !meets(grow(s, PASS), o));
        if (fits) made.push({ kind: 'fence', fence: 'chain', x, z, s: 1, face, tint: rng.next() }); return fits;
      };
      // Out from the back wall along both sides, then across, with one panel's width left open to walk through.
      const want = rng.chance(0.65) ? 2 : 1, n = Math.floor(f.w / LONG), open = rng.int(0, n - 1), side = (u: number, most: number) => { let k = 0; while (k < most && put(u, f.d + 0.06 + (k + 0.5) * LONG, false)) k++; return k; };
      const left = side(0, want), right = side(f.w, left || want), deep = Math.max(left, right);
      if (deep) for (let i = 0; i < n; i++) if (i !== open) put((i + 0.5) * LONG, f.d + 0.06 + deep * LONG, true);
      if (made.length) groups.push({ props: made, from: l });
    }
    // Of the two alleys at one end of a block only one is ever shut, so that whoever is after somebody finds a way in.
    const barred: number[] = [];
    // Gates on the alleys. Those that stand open leave the whole way free but for the leaf against the wall.
    for (const w of rng.shuffle([...ways])) {
      const { gap, out: o } = w, x = o > 0 ? gap.x1 - 1.1 : gap.x0 + 1.1, z = (gap.z0 + gap.z1) / 2; if (!rng.chance(0.85)) continue; const shut = rng.chance(0.5) && !barred.some(q => Math.abs(q - z) < 1) && ways.some(q => q !== w && Math.abs(q.gap.z0 - gap.z0) < 1); if (shut) barred.push(z);
      if (!feet.some(q => meets(q, { x0: x - 1.4, x1: x + 1.4, z0: gap.z0, z1: gap.z1 }))) groups.push({ from: null, props: [{ kind: 'fence', fence: shut ? 'shutgate' : 'gate', x, z, s: gap.z1 - gap.z0, face: o > 0 ? 3 : 2, tint: rng.next() }] });
    }
    // Whatever cuts a back door or a piece of the yard off from the street comes down again, the last thing put up first.
    const solid = [...mine, ...feet], before = cutOff(b, solid, [], steps), all = () => groups.flatMap(g => g.props).filter(p => p.fence !== 'gate').map(p => footing(p));
    if (cutOff(b, solid, all(), steps) > before) for (let i = groups.length - 1; i >= 0; i--) { if (groups[i].props[0].fence === 'gate') continue; groups.splice(i, 1); if (cutOff(b, solid, all(), steps) <= before) break; }
    out.push(...groups.flatMap(g => g.props));
  }
  return out;
}

/** How much can't be walked to from the pavement, on a grid of half metres: how many of these places, and one more for every two square metres of open ground. */
export function cutOff(b: Strip, solid: readonly Strip[], more: readonly Strip[], places: readonly Strip[]): number {
  const C = 0.5, R = 0.35, W = Math.ceil((b.x1 - b.x0) / C), D = Math.ceil((b.z1 - b.z0) / C), grid = new Uint8Array(W * D);
  for (const list of [solid, more]) for (const s of list) {
    const i0 = Math.max(0, Math.ceil((s.x0 - R - b.x0) / C - 0.5)), i1 = Math.min(W - 1, Math.floor((s.x1 + R - b.x0) / C - 0.5)), j0 = Math.max(0, Math.ceil((s.z0 - R - b.z0) / C - 0.5)), j1 = Math.min(D - 1, Math.floor((s.z1 + R - b.z0) / C - 0.5));
    for (let j = j0; j <= j1; j++) grid.fill(1, j * W + i0, j * W + i1 + 1);
  }
  const todo: number[] = [], see = (k: number) => { if (!grid[k]) { grid[k] = 2; todo.push(k); } };
  for (let i = 0; i < W; i++) { see(i); see((D - 1) * W + i); } for (let j = 0; j < D; j++) { see(j * W); see(j * W + W - 1); }
  while (todo.length) { const k = todo.pop()!, i = k % W; if (i) see(k - 1); if (i < W - 1) see(k + 1); if (k >= W) see(k - W); if (k < W * (D - 1)) see(k + W); }
  // Ground shut in on every side counts as well: somebody could climb in and nobody could follow. Slivers don't matter.
  let shut = 0; for (const v of grid) if (!v) shut++;
  return Math.floor(shut / 8) + places.filter(p => { const i = Math.floor(((p.x0 + p.x1) / 2 - b.x0) / C), j = Math.floor(((p.z0 + p.z1) / 2 - b.z0) / C); return grid[j * W + i] !== 2; }).length;
}
