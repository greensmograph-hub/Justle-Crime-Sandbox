import type { Colliders } from './physics';

/** Metres each way from the target, and cells across. */
const REACH = 64, N = REACH * 2;
type Spot = { x: number; z: number };

/**
 * The way on foot to one target outdoors, around fences and into yards. It floods outwards from the target over one
 * metre cells, once for everybody after the same target, so ten chasers cost the same as one.
 */
export class Paths {
  private far = new Int16Array(N * N);
  private queue = new Int32Array(N * N);
  private x0 = 0; private z0 = 0; private goal = { x: Infinity, z: Infinity }; private due = 0;
  constructor(private walls: Colliders) {}
  /** Nothing in the way of a body, at the knees or at the eyes. */
  open(a: Spot, b: Spot, y: number) {
    const dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz); if (d < 0.05) return true;
    const px = (-dz / d) * 0.28, pz = (dx / d) * 0.28, w = this.walls;
    for (const s of [1, -1]) for (const h of [-0.9, 0]) if (!w.clear(a.x + px * s, a.z + pz * s, b.x + px * s, b.z + pz * s, y + h, 'gate')) return false;
    return true;
  }
  /** Somewhere in plain reach that is on the way from a to the target, or null if there is no way within range. */
  next(a: Spot, to: Spot, y: number, now: number): Spot | null {
    if (Math.abs(a.x - to.x) > REACH - 2 || Math.abs(a.z - to.z) > REACH - 2) return null;
    if (now >= this.due || Math.hypot(to.x - this.goal.x, to.z - this.goal.z) > 4) this.flood(to, y, now);
    const { far } = this, ax = Math.floor(a.x - this.x0), az = Math.floor(a.z - this.z0); let at = -1;
    // Standing against a wall can leave the cell underfoot blocked, so start from the best one around it.
    for (let j = az - 1; j <= az + 1; j++) for (let i = ax - 1; i <= ax + 1; i++) if (i >= 0 && j >= 0 && i < N && j < N && far[i + j * N] > 0 && (at < 0 || far[i + j * N] < far[at]) && this.open(a, this.spot(i + j * N), y)) at = i + j * N;
    if (at < 0) return null;
    let best = this.spot(at);
    for (let n = 0; n < 24 && far[at] > 1; n++) {
      const i = at % N, d = far[at] - 1;
      at = i > 0 && far[at - 1] === d ? at - 1 : i < N - 1 && far[at + 1] === d ? at + 1 : at >= N && far[at - N] === d ? at - N : at + N;
      const s = this.spot(at); if (!this.open(a, s, y)) break; best = s;
    }
    return best;
  }
  private spot(i: number): Spot { return { x: this.x0 + (i % N) + 0.5, z: this.z0 + Math.floor(i / N) + 0.5 }; }
  private flood(to: Spot, y: number, now: number) {
    const { far, queue } = this, probe = { x: 0, z: 0 }; let head = 0, tail = 0;
    this.goal = { x: to.x, z: to.z }; this.due = now + 1; this.x0 = Math.floor(to.x) - REACH; this.z0 = Math.floor(to.z) - REACH;
    far.fill(0); const start = REACH + REACH * N; far[start] = 1; queue[tail++] = start;
    // Wider than a body, so the thinnest fence still covers the middle of a cell on one side of it.
    const visit = (i: number, d: number) => {
      if (far[i]) return;
      probe.x = this.x0 + (i % N) + 0.5; probe.z = this.z0 + Math.floor(i / N) + 0.5;
      if (this.walls.resolve(probe, 0.42, y)) far[i] = -1; else { far[i] = d; queue[tail++] = i; }
    };
    while (head < tail) {
      const i = queue[head++], d = far[i] + 1, x = i % N;
      if (x > 0) visit(i - 1, d); if (x < N - 1) visit(i + 1, d); if (i >= N) visit(i - N, d); if (i < N * N - N) visit(i + N, d);
    }
  }
}
