export interface Box { x0: number; z0: number; x1: number; z1: number; y0: number; y1: number; /** Glass: stops people, but not bullets or looks. */ clear?: boolean; /** A door that opens when somebody walks up to it. */ gate?: boolean; /** Part of what was built into a hole, so the hole does not cut it. */ keep?: boolean }
const CELL = 8;
const cell = (cx: number, cz: number) => (cx + 500) * 1000 + cz + 500;
/** How high a person can step up without jumping: two stairs, since a body is wider than one. */
export const STEP = 0.45;

/** Static collision: boxes in a coarse grid, moved against as circles and rays. */
export class Colliders {
  /** Furniture: few enough to test one by one, and replaced whenever a room changes. */
  extra: Box[] = [];
  /** Spaces cut out of whatever solid stands there, such as a garage inside a building that is otherwise solid. */
  holes: Box[] = [];
  /** Calls `f` with what is left of a box once the holes are cut out of it. */
  private cut(b: Box, f: (b: Box) => void, from = 0) {
    for (let i = from; !b.keep && i < this.holes.length; i++) {
      const h = this.holes[i]; if (b.x1 <= h.x0 || b.x0 >= h.x1 || b.z1 <= h.z0 || b.z0 >= h.z1 || b.y1 <= h.y0 || b.y0 >= h.y1) continue;
      if (b.x0 < h.x0) this.cut({ ...b, x1: h.x0 }, f, i + 1); if (b.x1 > h.x1) this.cut({ ...b, x0: h.x1 }, f, i + 1);
      const x0 = Math.max(b.x0, h.x0), x1 = Math.min(b.x1, h.x1); if (b.z0 < h.z0) this.cut({ ...b, x0, x1, z1: h.z0 }, f, i + 1); if (b.z1 > h.z1) this.cut({ ...b, x0, x1, z0: h.z1 }, f, i + 1);
      if (b.y1 > h.y1) this.cut({ ...b, x0, x1, z0: Math.max(b.z0, h.z0), z1: Math.min(b.z1, h.z1), y0: h.y1 }, f, i + 1);
      return;
    }
    f(b);
  }
  private grid = new Map<number, Box[]>();
  private cells(b: Box, f: (key: number) => void) {
    for (let cx = Math.floor(b.x0 / CELL); cx <= Math.floor(b.x1 / CELL); cx++) for (let cz = Math.floor(b.z0 / CELL); cz <= Math.floor(b.z1 / CELL); cz++) f(cell(cx, cz));
  }
  add(x0: number, z0: number, x1: number, z1: number, y0 = 0, y1 = 50): Box {
    const b = { x0: Math.min(x0, x1), z0: Math.min(z0, z1), x1: Math.max(x0, x1), z1: Math.max(z0, z1), y0, y1 };
    this.cells(b, k => { const list = this.grid.get(k); if (list) list.push(b); else this.grid.set(k, [b]); });
    return b;
  }
  remove(boxes: Iterable<Box>) {
    const gone = new Set(boxes), keys = new Set<number>();
    for (const b of gone) this.cells(b, k => keys.add(k));
    for (const k of keys) { const list = this.grid.get(k); if (list) this.grid.set(k, list.filter(b => !gone.has(b))); }
  }
  /** Every box near a rectangle of floor. Large ones may come up more than once. */
  within(x0: number, z0: number, x1: number, z1: number, f: (b: Box) => void) {
    for (let cx = Math.floor(x0 / CELL); cx <= Math.floor(x1 / CELL); cx++) for (let cz = Math.floor(z0 / CELL); cz <= Math.floor(z1 / CELL); cz++) this.grid.get(cell(cx, cz))?.forEach(f);
    this.extra.forEach(f);
  }
  /** Push a circle out of every box it touches, ignoring anything low enough to step onto. Returns true if it hit something. */
  resolve(p: { x: number; z: number }, r: number, y = 0, step = 0.05, tall = 1.7): boolean {
    let hit = false;
    const shove = (b: Box) => {
      if (b.y1 <= y + step || b.y0 >= y + tall) return;
      const nx = p.x < b.x0 ? b.x0 : p.x > b.x1 ? b.x1 : p.x, nz = p.z < b.z0 ? b.z0 : p.z > b.z1 ? b.z1 : p.z, dx = p.x - nx, dz = p.z - nz, d2 = dx * dx + dz * dz;
      if (d2 >= r * r) return;
      hit = true;
      if (d2 > 1e-9) { const d = Math.sqrt(d2), k = (r - d) / d; p.x += dx * k; p.z += dz * k; }
      else {
        const l = p.x - b.x0, rr = b.x1 - p.x, t = p.z - b.z0, bb = b.z1 - p.z, m = Math.min(l, rr, t, bb);
        if (m === l) p.x = b.x0 - r; else if (m === rr) p.x = b.x1 + r; else if (m === t) p.z = b.z0 - r; else p.z = b.z1 + r;
      }
    };
    const push = this.holes.length ? (b: Box) => this.cut(b, shove) : shove;
    for (const b of this.extra) push(b);
    for (let cx = Math.floor((p.x - r) / CELL); cx <= Math.floor((p.x + r) / CELL); cx++) for (let cz = Math.floor((p.z - r) / CELL); cz <= Math.floor((p.z + r) / CELL); cz++) {
      const list = this.grid.get(cell(cx, cz));
      if (list) for (const b of list) push(b);
    }
    return hit;
  }
  /** Distance along a ray to the first wall, or max. `skip` leaves out glass (for looks and bullets) or doors that would open (for people on their way). Walks the grid, so its cost follows its length and not the size of the city. */
  ray(ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, max: number, skip?: 'clear' | 'gate'): number {
    let best = max;
    const test = (b: Box) => {
      if (b.y1 <= b.y0 || (skip && b[skip])) return;
      let t0 = 0, t1 = best;
      const slab = (o: number, d: number, lo: number, hi: number) => {
        if (Math.abs(d) < 1e-9) return o >= lo && o <= hi;
        const a = (lo - o) / d, c = (hi - o) / d;
        t0 = Math.max(t0, Math.min(a, c)); t1 = Math.min(t1, Math.max(a, c)); return t0 < t1;
      };
      if (slab(ox, dx, b.x0, b.x1) && slab(oy, dy, b.y0, b.y1) && slab(oz, dz, b.z0, b.z1) && t0 < best) best = t0;
    };
    const see = this.holes.length ? (b: Box) => this.cut(b, test) : test;
    let cx = Math.floor(ox / CELL), cz = Math.floor(oz / CELL);
    const sx = dx > 0 ? 1 : -1, sz = dz > 0 ? 1 : -1, nx = Math.abs(dx) < 1e-9 ? Infinity : CELL / Math.abs(dx), nz = Math.abs(dz) < 1e-9 ? Infinity : CELL / Math.abs(dz);
    let tx = nx === Infinity ? Infinity : ((cx + (dx > 0 ? 1 : 0)) * CELL - ox) / dx, tz = nz === Infinity ? Infinity : ((cz + (dz > 0 ? 1 : 0)) * CELL - oz) / dz;
    for (let t = 0; t <= best;) {
      this.grid.get(cell(cx, cz))?.forEach(see);
      if (tx < tz) { t = tx; tx += nx; cx += sx; } else { t = tz; tz += nz; cz += sz; }
      if (t === Infinity) break;
    }
    return best;
  }
  /** Every solid on the straight line between two points, nearest first. Furniture is left out, because sound goes round it. */
  pierce(ax: number, ay: number, az: number, bx: number, by: number, bz: number): Box[] {
    const dx = bx - ax, dy = by - ay, dz = bz - az, seen: Box[] = [], hit: { b: Box; t: number }[] = [];
    const test = (b: Box) => {
      if (b.y1 <= b.y0 || seen.includes(b)) return;
      let t0 = 0, t1 = 1;
      const slab = (o: number, d: number, lo: number, hi: number) => {
        if (Math.abs(d) < 1e-9) return o >= lo && o <= hi;
        const p = (lo - o) / d, q = (hi - o) / d; t0 = Math.max(t0, Math.min(p, q)); t1 = Math.min(t1, Math.max(p, q)); return t0 < t1;
      };
      if (slab(ax, dx, b.x0, b.x1) && slab(ay, dy, b.y0, b.y1) && slab(az, dz, b.z0, b.z1)) { seen.push(b); hit.push({ b, t: t0 }); }
    };
    // One cell after another along the line, stepping over whichever edge comes first.
    let cx = Math.floor(ax / CELL), cz = Math.floor(az / CELL);
    const ex = Math.floor(bx / CELL), ez = Math.floor(bz / CELL), sx = Math.sign(dx), sz = Math.sign(dz);
    const edge = (o: number, d: number, c: number) => (d ? ((c + (d > 0 ? 1 : 0)) * CELL - o) / d : Infinity);
    for (let n = Math.abs(ex - cx) + Math.abs(ez - cz); n >= 0; n--) {
      this.grid.get(cell(cx, cz))?.forEach(test);
      if (edge(ax, dx, cx) < edge(az, dz, cz)) cx += sx; else cz += sz;
    }
    return hit.sort((p, q) => p.t - q.t).map(h => h.b);
  }
  /** Highest flat surface no more than `reach` above y, for things that stand or fall. */
  top(x: number, z: number, y: number, floor: number, reach = 0.1): number {
    let h = floor;
    const see = (b: Box) => { if (x > b.x0 && x < b.x1 && z > b.z0 && z < b.z1 && b.y1 <= y + reach && b.y1 > h) h = b.y1; };
    this.grid.get(cell(Math.floor(x / CELL), Math.floor(z / CELL)))?.forEach(see); this.extra.forEach(see);
    return h;
  }
  /** Lowest underside above `y` that a body of this radius would hit its head on. */
  ceiling(x: number, z: number, r: number, y: number): number {
    let h = Infinity;
    const see = (b: Box) => { if (b.y1 <= b.y0 || b.y0 < y || b.y0 >= h) return; const dx = Math.max(b.x0 - x, 0, x - b.x1), dz = Math.max(b.z0 - z, 0, z - b.z1); if (dx * dx + dz * dz < r * r) h = b.y0; };
    for (let cx = Math.floor((x - r) / CELL); cx <= Math.floor((x + r) / CELL); cx++) for (let cz = Math.floor((z - r) / CELL); cz <= Math.floor((z + r) / CELL); cz++) this.grid.get(cell(cx, cz))?.forEach(see);
    this.extra.forEach(see);
    return h;
  }
  /** Whether two people at this height could see each other. */
  clear(ax: number, az: number, bx: number, bz: number, y = 0, skip: 'clear' | 'gate' = 'clear') {
    const dx = bx - ax, dz = bz - az, d = Math.hypot(dx, dz);
    return d < 0.01 || this.ray(ax, y + 1.4, az, dx / d, 0, dz / d, d, skip) >= d - 0.01;
  }
}
