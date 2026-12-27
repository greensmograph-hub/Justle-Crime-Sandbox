import { PLANTS } from '../assets/trees';
import { Rng } from '../core/rng';
import type { Strip } from '../world/city';
import type { Hillside } from '../world/wilds';
import { CityBuilder } from './cityKit';
import { surface } from './hillSurface';
import { Shape } from './shape';
import { tree } from './street';

const pines = PLANTS.filter(p => p.grows === 'pine');
const CHUNK = 80;

/** The land mesh is always submitted. Keep the outer slopes and their trees
 * in local batches instead, using the same visibility and shadow rules as props. */
export class Hills {
  readonly patches: Hillside[] = [];
  readonly chunks = new Map<string, { at: Strip; full: CityBuilder; lite: CityBuilder }>();
  constructor(private seed: number) {}

  add(s: Strip, h: number, inset: number, rng: Rng, count: number, town?: CityBuilder) {
    const key = Math.floor((s.x0+s.x1)/(2*CHUNK)) + ',' + Math.floor((s.z0+s.z1)/(2*CHUNK));
    let chunk = this.chunks.get(key);
    if (!chunk) {
      chunk = {at: {...s}, full: new CityBuilder(), lite: new CityBuilder()};
      this.chunks.set(key,chunk);
    }
    const {at,full,lite} = chunk;
    at.x0 = Math.min(at.x0,s.x0); at.z0 = Math.min(at.z0,s.z0);
    at.x1 = Math.max(at.x1,s.x1); at.z1 = Math.max(at.z1,s.z1);
    // Town blocks already have a culled mesh, including the houses.
    const height = surface(town ?? full,this.seed,s,h,town ? inset : 0,!!town,town ? undefined : lite);
    const seed = this.seed ^ Math.imul(Math.floor(s.x0*71),73856093) ^ Math.imul(Math.floor(s.z0*71),19349663);
    this.patches.push({bounds:s, height, seed, pad:town ? inset : 0});
    const species = new Rng(seed ^ 0xde71);
    for (let n=0; n<count; n++) {
      // Keep the four original draws per tree so the next footprint stays put.
      const side = rng.int(0,3), g = inset*rng.range(.1,.85), along = rng.range(.12,.88), scale = rng.range(.68,1.06);
      const x = side < 2 ? s.x0+(s.x1-s.x0)*along : side===2 ? s.x0+g : s.x1-g;
      const z = side > 1 ? s.z0+(s.z1-s.z0)*along : side===0 ? s.z0+g : s.z1-g;
      if (g < (town ? 4 : 1.4)) continue;
      const y = height(x,z)-.34, pine = species.pick(pines);
      for (const mesh of [full,lite]) tree(new Shape(mesh,x,y,z,1,0,0,1,0,mesh===lite),scale,pine);
    }
  }
}
