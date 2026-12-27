import { rangeSurface } from './rangeSurface';
import { PLANTS } from '../assets/trees';
import { Rng } from '../core/rng';
import type { Strip } from '../world/city';
import type { Hillside } from '../world/wilds';
import { CityBuilder } from './cityKit';
import { townGrade, roadEnd, type Pad } from './townGrade';
import { Shape } from './shape';
import { tree } from './street';

const pines = PLANTS.filter(p => p.grows === 'pine');
const CHUNK = 120;

/** The land mesh is always submitted. Keep the outer slopes and their trees
 * in local batches instead, using the same visibility and shadow rules as props. */
export class Hills {
  readonly patches: Hillside[] = [];
  readonly chunks = new Map<string, { at: Strip; full: CityBuilder; lite: CityBuilder }>();
  constructor(private seed: number) {}

  readonly tiles: Strip[] = [];
  private pads: Pad[] = [];

  end(x: number, z: number, dx: number, dz: number, width = 8.6, sign = true) {
    const { full, lite } = this.batch({ x0:x-5, x1:x+5, z0:z-5, z1:z+5 });
    for (const mesh of [full, lite]) roadEnd(mesh, x, z, dx, dz, width, sign);
  }

  private footprints: Strip[] = [];
  private trees: { x: number; z: number; scale: number; pine: typeof pines[number] }[] = [];

  private batch(s: Strip) {
    const key = Math.floor((s.x0 + s.x1) / (2 * CHUNK)) + ', ' + Math.floor((s.z0 + s.z1) / (2 * CHUNK));
    let chunk = this.chunks.get(key);
    if (!chunk) {
      chunk = { at: {...s }, full: new CityBuilder(), lite: new CityBuilder() };
      this.chunks.set(key, chunk);
    }
    const { at } = chunk;
    at.x0 = Math.min(at.x0, s.x0); at.z0 = Math.min(at.z0, s.z0);
    at.x1 = Math.max(at.x1, s.x1); at.z1 = Math.max(at.z1, s.z1);
    return chunk;
  }

  private plant(x: number, z: number, scale: number, pine: typeof pines[number], y: number) {
    const { full, lite } = this.batch({ x0: x - 2, x1: x + 2, z0: z - 2, z1: z + 2 });
    for (const mesh of [full, lite]) tree(new Shape(mesh, x, y - .34, z, 1, 0, 0, 1, 0, mesh === lite), scale, pine);
  }

  private patchSeed(s: Strip) {
    return this.seed ^ Math.imul(Math.floor(s.x0 * 71), 73856093) ^ Math.imul(Math.floor(s.z0 * 71), 19349663);
  }

  add(s: Strip, h: number, inset: number, rng: Rng, count: number, town = false) {
    const seed = this.patchSeed(s);
    if (town) this.pads.push({ bounds: s, h, inset });
    else if (!this.tiles.length) this.footprints.push(s);
    const species = new Rng(seed ^ 0xde71);
    const stand = new Rng(seed ^ 0xe4b6);
    let anchor: { x: number; z: number } | undefined;
    const local: { x: number; z: number }[] = [];
    for (let n = 0; n < count; n++) {
      // Keep the four original draws per tree so the next footprint stays put.
      const side = rng.int(0, 3), g = inset * rng.range(.1, .85), along = rng.range(.12, .88), scale = rng.range(.68, 1.06);
      let x = side < 2 ? s.x0 + (s.x1 - s.x0) * along : side === 2 ? s.x0 + g : s.x1 - g;
      let z = side > 1 ? s.z0 + (s.z1 - s.z0) * along : side === 0 ? s.z0 + g : s.z1 - g;
      if (g < (town ? 4 : 1.4)) continue;
      const pine = species.pick(pines);
      if (town) this.trees.push({ x, z, scale, pine });
      else {
        // Move pairs of younger pines around an occasional taller seed tree.
        // Keep the original budget and never stray outside the assigned strip.
        if (!anchor || n % 4 === 0) anchor = { x, z };
        else if (n % 4 !== 3) {
          const angle = stand.range(0, 2 * Math.PI), radius = stand.range(3.3, 8);
          const px = anchor.x + Math.cos(angle) * radius, pz = anchor.z + Math.sin(angle) * radius;
          if (px > s.x0 + 2 && px < s.x1 - 2 && pz > s.z0 + 2 && pz < s.z1 - 2) {
            x = px;
            z = pz;
          }
        }
        if (local.some(t => (t.x - x) ** 2 + (t.z - z) ** 2 < 6.25)) continue;
        local.push({ x, z });
        const size = scale * (n % 4 === 0 ? 1.32 : n % 4 === 1 ? .83 : 1);
        this.trees.push({ x, z, scale: size, pine });
      }
    }
  }

  finish(grass = 0xffffff) {
    if (!this.footprints.length && !this.tiles.length) return;
    const height = this.tiles.length
      ? townGrade(this.seed, this.tiles, this.pads, s => this.batch(s))
      : rangeSurface(this.seed, this.footprints, s => this.batch(s), grass);
    for (const bounds of this.tiles.length ? this.tiles : this.footprints) {
      const pad = this.pads.find(p => p.bounds.x0 === bounds.x0 && p.bounds.z0 === bounds.z0);
      this.patches.push({ bounds, height, seed: this.patchSeed(bounds), pad: pad?.inset ?? 0 });
    }
    this.tiles.length = this.pads.length = 0;
    for (const { x, z, scale, pine } of this.trees) this.plant(x, z, scale, pine, height(x, z));
    this.footprints.length = this.trees.length = 0;
  }
}
