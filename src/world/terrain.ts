import { Rng, clamp } from '../core/rng';
import type { Strip } from './city';

/**
 * The shape of the land, borrowed from the kinds of places real cities grew up on. A map is the usual street grid with
 * some blocks given over to water or to hillside. Names are invented, and this table is the only place they live.
 */
export const MAPS = {
  classic: { name: 'Harbor Grid', note: 'A full grid with one quay' },
  coast: { name: 'Port Ashby', note: 'Coastal, with bays and a headland' },
  river: { name: 'Bellmont', note: 'A river through town, few bridges' },
  forks: { name: 'Three Forks', note: 'Two rivers meet inside a ring of hills' },
  islands: { name: 'The Narrows', note: 'Islands joined by bridges' },
  hills: { name: 'Cutler Heights', note: 'Wooded hills close in round the town' },
} as const;
export type MapKind = keyof typeof MAPS;

export type Ground = 'land' | 'water' | 'hill';
/** What the rest of the city has already settled, which the land has to leave room for. */
export interface Plan {
  n: number;
  /** Side the quay is on: north, south, west, east. */
  side: 0 | 1 | 2 | 3;
  /** Blocks the quay covers, and the first of them along that side. */
  span: number; first: number;
  /** Grid line the elevated railway runs along, and the block it stops beside. */
  line: number; stop: number;
  /** Hills stand round the outside of town. Saves from before this still have them among the streets. */
  ring?: boolean;
}
export const quaySpan = (map: MapKind, n: number) => (map !== 'classic' && n < 7 ? 3 : 4);

/**
 * One entry per block, row by row. `u` runs along the quay side and `v` away from it, so every shape below is written
 * once and turns with the quay.
 */
export function terrain(map: MapKind, seed: number, p: Plan): Ground[] {
  const { n, side, span } = p, rng = new Rng(seed ^ 0x2545f491), out: Ground[] = Array(n * n).fill('land');
  if (map === 'classic') return out;
  const at = (u: number, v: number) => { const [i, j] = [[u, v], [u, n - 1 - v], [v, u], [n - 1 - v, u]][side]; return j * n + i; };
  // The quay, the block behind it and the station's block stay dry.
  const [si, sj] = side < 2 ? [p.stop, p.line] : [p.line, p.stop];
  const kept = new Set<number>([sj * n + si]);
  for (let u = p.first; u < p.first + span; u++) kept.add(at(u, 0));
  const set = (u: number, v: number, g: Ground) => { if (u < 0 || v < 0 || u >= n || v >= n) return; const k = at(u, v); if (!kept.has(k) && out[k] === 'land') out[k] = g; };
  /** A river running away from the quay side's ends: one block wide, stepping sideways now and then. `v` is its column. */
  const river = (v: number, from: number, to: number, wander: number, lo = 1, hi = n - 2) => {
    for (let u = from; u <= to; u++) {
      set(u, v, 'water');
      if (u > from && u < to && rng.chance(wander)) { const next = clamp(v + rng.pick([-1, 1]), lo, hi); set(u, next, 'water'); v = next; }
    }
    return v;
  };
  const hills = (count: number, ok: (u: number, v: number) => boolean) => {
    // Never against the railway, which would run straight through them.
    const clear = (u: number, v: number) => { const k = at(u, v), across = side < 2 ? Math.floor(k / n) : k % n; return across !== p.line && across !== p.line - 1; };
    const free = (u: number, v: number) => u >= 0 && v >= 0 && u < n && v < n && out[at(u, v)] === 'land' && !kept.has(at(u, v)) && clear(u, v) && ok(u, v);
    for (let tries = 0; count > 0 && tries < 200; tries++) {
      let u = rng.int(0, n - 1), v = rng.int(0, n - 1);
      for (let k = rng.int(2, 4); k > 0 && count > 0 && free(u, v); k--) {
        set(u, v, 'hill'); count--;
        const [du, dv] = rng.pick([[1, 0], [-1, 0], [0, 1], [0, -1]]); u += du; v += dv;
      }
    }
  };
  /** Wooded hills bite into the outermost blocks on every side but the quay's. The rest of the range stands outside the city. */
  const rim = () => {
    const edge: [number, number][] = [];
    for (let v = 1; v < n; v++) edge.push([0, v], [n - 1, v]);
    for (let u = 1; u < n - 1; u++) edge.push([u, n - 1]);
    // Never against the railway, which would run straight through them.
    const free = rng.shuffle(edge.filter(([u, v]) => { const k = at(u, v), across = side < 2 ? Math.floor(k / n) : k % n; return across !== p.line && across !== p.line - 1 && !kept.has(k) && out[k] === 'land'; }));
    for (const [u, v] of free.slice(0, Math.max(3, Math.round(free.length * 0.4)))) set(u, v, 'hill');
  };
  const big = n >= 9 ? 2 : n >= 7 ? 1 : 0, middle = (u: number, v: number) => Math.abs(u - (n - 1) / 2) <= 0.5 && Math.abs(v - (n - 1) / 2) <= 0.5;

  if (map === 'coast') {
    // The shore bites into the grid on the quay side, leaving the harbour front standing out as a headland.
    const deep = 2 + (big > 1 ? 1 : 0), bay = rng.pick([...Array(n).keys()].filter(u => u < p.first || u >= p.first + span));
    let d = rng.int(1, deep);
    for (let u = 0; u < n; u++) {
      d = clamp(d + rng.pick([-1, 0, 1]), 1, deep);
      for (let v = 0; v < (u === bay ? deep : d); v++) set(u, v, 'water');
    }
    // A smaller cove round one corner.
    const end = rng.pick([0, n - 1]);
    for (let v = n - 1 - big; v < n; v++) set(end, v, 'water');
  } else if (map === 'river') {
    river(rng.int(2, n - 3), 0, n - 1, 0.35);
  } else if (map === 'forks') {
    const mid = Math.floor((n - 1) / 2), join = rng.int(1 + big, n - 2 - big), flip = rng.chance(0.5);
    const put = (u: number, v: number) => set(flip ? n - 1 - u : u, v, 'water');
    for (const from of [1, n - 2]) {
      let v = from;
      for (let u = 0; u <= join; u++) {
        put(u, v);
        const left = join - u, gap = Math.abs(mid - v);
        if (v !== mid && (gap >= left || (u > 0 && rng.chance(0.3)))) { v += Math.sign(mid - v); put(u, v); }
      }
    }
    for (let u = join; u < n; u++) put(u, mid);
    if (p.ring) rim(); else hills([3, 6, 10][big], (u, v) => !middle(u, v) && (v === 0 || v === n - 1 || Math.abs(v - mid) > 1));
  } else if (map === 'islands') {
    // Channels cross the town both ways. The one across stays clear of the quay.
    const col = Math.floor((n - 1) / 2), ends = [1, n - 2].filter(u => u < p.first || u >= p.first + span);
    const rows = big > 1 ? [clamp(col + rng.pick([-1, 0]), 2, n - 3)] : [col];
    for (const v of rows) river(v, 0, n - 1, big ? 0.2 : 0, Math.max(1, v - 1), Math.min(n - 2, v + 1));
    const cross = rng.pick(ends);
    for (let v = 0; v < n; v++) set(cross, v, 'water');
    if (big > 1) { const u = cross < n / 2 ? n - 3 : 2; for (let v = rows[0]; v < n; v++) set(u, v, 'water'); }
    // Rounded-off corners, so the islands don't look cut with a ruler.
    for (const [u, v] of [[0, 0], [0, n - 1], [n - 1, 0], [n - 1, n - 1]]) if (big && rng.chance(0.75)) set(u, v, 'water');
  } else if (p.ring) {
    rim();
  } else {
    hills([5, 11, 20][big], (u, v) => !middle(u, v));
  }
  return out;
}

export interface Land {
  /** Open road edges, as pairs of corner ids. */
  open: Map<string, [number, number]>;
  /** Those of them that cross water. */
  bridges: [number, number][];
  water: Strip[]; high: Strip[];
}

/**
 * Takes the roads out of water and hillside, then puts back the bridges and passes that keep the town in one piece.
 * Water and hillside come back as tiles: whole blocks, and the road and junction squares between them.
 */
export function carve(cells: readonly Ground[], n: number, roadX: number[], roadZ: number[], half: number, map: MapKind, seed: number): Land {
  const rng = new Rng(seed ^ 0x1b873593), cid = (i: number, j: number) => j * (n + 1) + i, key = (a: number, b: number) => `${a}-${b}`;
  const cell = (i: number, j: number): Ground | null => (i < 0 || j < 0 || i >= n || j >= n ? null : cells[j * n + i]);
  interface Edge { a: number; b: number; wet: boolean; both: boolean }
  const open = new Map<string, [number, number]>(), shut: Edge[] = [];
  const road = (a: number, b: number, p: Ground | null, q: Ground | null) => {
    if (p === 'land' || q === 'land' || (p === null && q === null)) open.set(key(a, b), [a, b]);
    else shut.push({ a, b, wet: p === 'water' || q === 'water', both: p !== null && q !== null });
  };
  for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) {
    if (i < n) road(cid(i, j), cid(i + 1, j), cell(i, j - 1), cell(i, j));
    if (j < n) road(cid(i, j), cid(i, j + 1), cell(i - 1, j), cell(i, j));
  }

  // Which corners can be driven between. Corners with no road at all don't count.
  const group = Array.from({ length: (n + 1) ** 2 }, (_, k) => k);
  const find = (k: number): number => (group[k] === k ? k : (group[k] = find(group[k])));
  const join = (a: number, b: number) => { group[find(a)] = find(b); };
  for (const [a, b] of open.values()) join(a, b);
  const roads = () => { const used = new Set<number>(); for (const [a, b] of open.values()) used.add(a).add(b); return used; };
  const bridges: [number, number][] = [];
  const restore = (e: Edge) => { open.set(key(e.a, e.b), [e.a, e.b]); join(e.a, e.b); if (e.wet) bridges.push([e.a, e.b]); };
  rng.shuffle(shut);
  // Join the pieces by the shortest way across.
  for (;;) {
    const used = roads(), first = find(used.values().next().value!);
    if ([...used].every(k => find(k) === first)) break;
    const came = new Map<number, { from: number; e: Edge } | null>(), todo: number[] = [];
    for (const k of used) if (find(k) === first) { came.set(k, null); todo.push(k); }
    let found = -1;
    for (let h = 0; h < todo.length && found < 0; h++) {
      const k = todo[h];
      for (const e of shut) {
        const to = e.a === k ? e.b : e.b === k ? e.a : -1;
        if (to < 0 || came.has(to)) continue;
        came.set(to, { from: k, e }); todo.push(to);
        if (used.has(to)) { found = to; break; }
      }
    }
    if (found < 0) break;
    for (let c = came.get(found); c; c = came.get(c.from)) restore(c.e);
  }
  // A few more crossings, so there is more than one way over.
  const want = ({ classic: 0, coast: 0, hills: 0, river: 3, forks: 5, islands: 7 } as const)[map] + (n >= 9 ? 1 : n < 7 ? -1 : 0);
  const used = roads(), taken = new Set(bridges.flat());
  for (const e of shut) {
    if (bridges.length >= want) break;
    if (!e.wet || !e.both || open.has(key(e.a, e.b)) || !used.has(e.a) || !used.has(e.b) || taken.has(e.a) || taken.has(e.b)) continue;
    restore(e); taken.add(e.a).add(e.b);
  }

  // Tiles: even steps are roads, odd steps are blocks.
  const water: Strip[] = [], high: Strip[] = [], T = 2 * n + 1;
  const span = (at: number[], k: number): [number, number] => { const i = k >> 1; return k % 2 ? [at[i] + half, at[i + 1] - half] : [at[i] - half, at[i] + half]; };
  for (let tz = 0; tz < T; tz++) for (let tx = 0; tx < T; tx++) {
    const i = tx >> 1, j = tz >> 1;
    let kinds: (Ground | null)[];
    if (tx % 2 && tz % 2) kinds = [cell(i, j)];
    else if (tx % 2) { if (open.has(key(cid(i, j), cid(i + 1, j)))) continue; kinds = [cell(i, j - 1), cell(i, j)]; }
    else if (tz % 2) { if (open.has(key(cid(i, j), cid(i, j + 1)))) continue; kinds = [cell(i - 1, j), cell(i, j)]; }
    else { if (used.has(cid(i, j))) continue; kinds = [cell(i - 1, j - 1), cell(i, j - 1), cell(i - 1, j), cell(i, j)]; }
    const into = kinds.includes('water') ? water : kinds.includes('hill') && !kinds.includes('land') ? high : null;
    if (!into) continue;
    const [x0, x1] = span(roadX, tx), [z0, z1] = span(roadZ, tz);
    into.push({ x0, x1, z0, z1 });
  }
  return { open, bridges, water, high };
}
