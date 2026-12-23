import type { Box, Colliders } from './physics';

/** Cells from the target to each edge, and cells across. */
const REACH = 64, N = REACH * 2, FIELDS = 6;
type Spot = { x: number; z: number };
/** Streets in one metre cells, rooms in cells fine enough for a doorway, and rooms as if no door were locked. */
export type Ways = 'street' | 'rooms' | 'force';
const CELL: Record<Ways, number> = { street: 1, rooms: 0.3, force: 0.3 };
/** How far a target may move before the way to it is worked out again. */
const DRIFT: Record<Ways, number> = { street: 4, rooms: 1, force: 1 };
/** Wider than a body in the street, so the thinnest fence, 0.2 m, still covers the middle of a cell on one side of it. Any wider and the 1.8 m alleys between buildings can fall between two rows of cells and look shut. */
const WIDE: Record<Ways, number> = { street: 0.402, rooms: 0.29, force: 0.29 };
interface Field { far: Int16Array; ways: Ways; y: number; x0: number; z0: number; goal: Spot; due: number; used: number }

/**
 * The way on foot to a target, around fences and furniture and through doors. It floods outwards from the target over
 * small cells, once for everybody after the same target, so ten chasers cost the same as one. The last few are kept.
 */
export class Paths {
  private fields: Field[] = []; private queue = new Int32Array(N * N); private flooded = -1;
  constructor(private walls: Colliders) {}
  /** Nothing in the way of a body, at the knees or at the eyes. */
  open(a: Spot, b: Spot, y: number) {
    const dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz); if (d < 0.05) return true;
    const px = (-dz / d) * 0.28, pz = (dx / d) * 0.28, w = this.walls;
    for (const s of [1, -1]) for (const h of [-0.9, 0]) if (!w.clear(a.x + px * s, a.z + pz * s, b.x + px * s, b.z + pz * s, y + h, 'gate')) return false;
    return true;
  }
  /** Somewhere in plain reach that is on the way from a to the target, or null if there is no way within range. `doors` lists the doors that 'force' goes through. */
  next(a: Spot, to: Spot, y: number, now: number, ways: Ways = 'street', doors?: () => Set<Box>): Spot | null {
    const S = CELL[ways], reach = (REACH - 2) * S; if (Math.abs(a.x - to.x) > reach || Math.abs(a.z - to.z) > reach) return null;
    const q = this.field(to, y, now, ways, doors); if (!q) return null;
    const { far } = q, ax = Math.floor((a.x - q.x0) / S), az = Math.floor((a.z - q.z0) / S); let at = -1, any = -1;
    // Standing against a wall can leave the cell underfoot blocked, so start from the best one around it.
    for (let j = az - 1; j <= az + 1; j++) for (let i = ax - 1; i <= ax + 1; i++) {
      const c = i + j * N; if (i < 0 || j < 0 || i >= N || j >= N || far[c] <= 0) continue;
      if (any < 0 || far[c] < far[any]) any = c;
      if ((at < 0 || far[c] < far[at]) && this.open(a, this.spot(q, c), y)) at = c;
    }
    if (at < 0) { if (ways === 'street' || any < 0) return null; at = any; }
    let best = this.spot(q, at);
    for (let n = 0; n < 24 && far[at] > 1; n++) {
      const i = at % N, d = far[at] - 1;
      at = i > 0 && far[at - 1] === d ? at - 1 : i < N - 1 && far[at + 1] === d ? at + 1 : at >= N && far[at - N] === d ? at - N : at + N;
      const s = this.spot(q, at); if (!this.open(a, s, y)) break; best = s;
    }
    return best;
  }
  /** How many cells the walk from a to the target takes, or Infinity if there is none in range. For choosing between spots, not every frame. */
  steps(a: Spot, to: Spot, y: number, ways: Ways = 'rooms'): number {
    const S = CELL[ways], q = (this.probe ??= { far: new Int16Array(N * N) } as Field); this.flood(q, to, y, ways);
    const i = Math.floor((a.x - q.x0) / S), j = Math.floor((a.z - q.z0) / S); let best = Infinity;
    for (let v = j - 1; v <= j + 1; v++) for (let u = i - 1; u <= i + 1; u++) if (u >= 0 && v >= 0 && u < N && v < N && q.far[u + v * N] > 0) best = Math.min(best, q.far[u + v * N]);
    return best;
  }
  private probe?: Field;
  private spot(q: Field, i: number): Spot { const S = CELL[q.ways]; return { x: q.x0 + ((i % N) + 0.5) * S, z: q.z0 + (Math.floor(i / N) + 0.5) * S }; }
  private field(to: Spot, y: number, now: number, ways: Ways, doors?: () => Set<Box>): Field | null {
    const off = (f: Field) => Math.hypot(to.x - f.goal.x, to.z - f.goal.z); let q: Field | null = null;
    for (const f of this.fields) if (f.ways === ways && Math.abs(f.y - y) < 0.5 && off(f) < DRIFT[ways] && (!q || off(f) < off(q))) q = f;
    if (q && now < q.due) { q.used = now; return q; }
    // At most one of these a frame. Everybody else waits for the next one, or uses what there is.
    if (now === this.flooded && now > 0) return q;
    this.flooded = now;
    if (!q) { if (this.fields.length < FIELDS) this.fields.push(q = { far: new Int16Array(N * N) } as Field); else q = this.fields.reduce((a, b) => (b.used < a.used ? b : a)); }
    this.flood(q, to, y, ways, doors?.()); q.used = now; q.due = now + 1; return q;
  }
  private flood(q: Field, to: Spot, y: number, ways: Ways, doors?: Set<Box>) {
    const { queue } = this, { far } = q, S = CELL[ways], r = WIDE[ways], x0 = to.x - (REACH + 0.5) * S, z0 = to.z - (REACH + 0.5) * S; let head = 0, tail = 0;
    // The target stands in the middle of a cell, which is therefore free unless it is on top of something.
    q.ways = ways; q.y = y; q.goal = { x: to.x, z: to.z }; q.x0 = x0; q.z0 = z0; far.fill(0);
    // Everything solid is stamped onto the cells first, a body's width larger than it is.
    this.walls.within(x0, z0, x0 + N * S, z0 + N * S, b => {
      if (b.y1 <= y + 0.05 || b.y0 >= y + 1.7 || (ways !== 'street' && b.gate) || doors?.has(b)) return;
      const i0 = Math.max(0, Math.ceil((b.x0 - r - x0) / S - 0.5)), i1 = Math.min(N - 1, Math.floor((b.x1 + r - x0) / S - 0.5)), j0 = Math.max(0, Math.ceil((b.z0 - r - z0) / S - 0.5)), j1 = Math.min(N - 1, Math.floor((b.z1 + r - z0) / S - 0.5));
      for (let j = j0; j <= j1; j++) {
        const z = z0 + (j + 0.5) * S, dz = Math.max(b.z0 - z, 0, z - b.z1);
        for (let i = i0; i <= i1; i++) { const x = x0 + (i + 0.5) * S, dx = Math.max(b.x0 - x, 0, x - b.x1); if (dx * dx + dz * dz < r * r) far[i + j * N] = -1; }
      }
    });
    const start = REACH + REACH * N; let free = far[start] === 0; far[start] = 1; queue[tail++] = start;
    const visit = (i: number, d: number) => {
      // Somebody up on a table is reached from beside it.
      if (far[i] > 0 || (far[i] < 0 && (free || d > 12))) return;
      if (!far[i]) free = true; far[i] = d; queue[tail++] = i;
    };
    while (head < tail) {
      const i = queue[head++], d = far[i] + 1, x = i % N;
      if (x > 0) visit(i - 1, d); if (x < N - 1) visit(i + 1, d); if (i >= N) visit(i - N, d); if (i < N * N - N) visit(i + N, d);
    }
  }
}
