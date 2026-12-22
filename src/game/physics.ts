export interface Box { x0: number; z0: number; x1: number; z1: number; y0: number; y1: number }
const CELL = 8;

/** Static collision: boxes in a coarse grid, moved against as circles and rays. */
export class Colliders {
  readonly boxes: Box[] = [];
  /** Furniture: few enough to test one by one, and replaced whenever a room changes. */
  extra: Box[] = [];
  private grid = new Map<number, Box[]>();
  private key(cx: number, cz: number) { return (cx + 500) * 1000 + cz + 500; }
  add(x0: number, z0: number, x1: number, z1: number, y0 = 0, y1 = 50): Box {
    const b = { x0: Math.min(x0, x1), z0: Math.min(z0, z1), x1: Math.max(x0, x1), z1: Math.max(z0, z1), y0, y1 };
    this.boxes.push(b);
    for (let cx = Math.floor(b.x0 / CELL); cx <= Math.floor(b.x1 / CELL); cx++) for (let cz = Math.floor(b.z0 / CELL); cz <= Math.floor(b.z1 / CELL); cz++) {
      const k = this.key(cx, cz), list = this.grid.get(k);
      if (list) list.push(b); else this.grid.set(k, [b]);
    }
    return b;
  }
  /** Push a circle out of every box it touches. Returns true if it hit something. */
  resolve(p: { x: number; z: number }, r: number, y = 0): boolean {
    let hit = false;
    const push = (b: Box) => {
      if (b.y1 <= y + 0.05 || b.y0 >= y + 1.7) return;
      const nx = p.x < b.x0 ? b.x0 : p.x > b.x1 ? b.x1 : p.x, nz = p.z < b.z0 ? b.z0 : p.z > b.z1 ? b.z1 : p.z, dx = p.x - nx, dz = p.z - nz, d2 = dx * dx + dz * dz;
      if (d2 >= r * r) return;
      hit = true;
      if (d2 > 1e-9) { const d = Math.sqrt(d2), k = (r - d) / d; p.x += dx * k; p.z += dz * k; }
      else {
        const l = p.x - b.x0, rr = b.x1 - p.x, t = p.z - b.z0, bb = b.z1 - p.z, m = Math.min(l, rr, t, bb);
        if (m === l) p.x = b.x0 - r; else if (m === rr) p.x = b.x1 + r; else if (m === t) p.z = b.z0 - r; else p.z = b.z1 + r;
      }
    };
    for (const b of this.extra) push(b);
    for (let cx = Math.floor((p.x - r) / CELL); cx <= Math.floor((p.x + r) / CELL); cx++) for (let cz = Math.floor((p.z - r) / CELL); cz <= Math.floor((p.z + r) / CELL); cz++) {
      const list = this.grid.get(this.key(cx, cz));
      if (!list) continue;
      for (const b of list) push(b);
    }
    return hit;
  }
  /** Distance along a ray to the first wall, or max. */
  ray(ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, max: number): number {
    let best = max;
    for (const b of this.boxes) {
      if (b.y1 <= b.y0) continue;
      let t0 = 0, t1 = best;
      for (const [o, d, lo, hi] of [[ox, dx, b.x0, b.x1], [oy, dy, b.y0, b.y1], [oz, dz, b.z0, b.z1]]) {
        if (Math.abs(d) < 1e-9) { if (o < lo || o > hi) { t0 = 1; t1 = 0; break; } continue; }
        const a = (lo - o) / d, c = (hi - o) / d;
        t0 = Math.max(t0, Math.min(a, c)); t1 = Math.min(t1, Math.max(a, c));
      }
      if (t0 < t1) best = t0;
    }
    return best;
  }
  /** Highest flat surface at or below y, for things that fall. */
  top(x: number, z: number, y: number, floor: number): number {
    let h = floor;
    const see = (b: Box) => { if (x > b.x0 && x < b.x1 && z > b.z0 && z < b.z1 && b.y1 <= y + 0.1 && b.y1 > h) h = b.y1; };
    this.grid.get(this.key(Math.floor(x / CELL), Math.floor(z / CELL)))?.forEach(see); this.extra.forEach(see);
    return h;
  }
  clear(ax: number, az: number, bx: number, bz: number) {
    const dx = bx - ax, dz = bz - az, d = Math.hypot(dx, dz);
    return d < 0.01 || this.ray(ax, 1.4, az, dx / d, 0, dz / d, d) >= d - 0.01;
  }
}
