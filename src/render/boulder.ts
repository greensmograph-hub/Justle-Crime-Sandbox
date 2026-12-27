import type { CityBuilder } from './cityKit';
import { Rng } from '../core/rng';

/** Split stone, low and mostly buried, so that on a slope its downhill side does not stand up as a block. */
export function boulder(m: CityBuilder, x: number, y: number, z: number, r: number, seed: number) {
  const rng = new Rng(seed ^ 0x172545), turn = rng.range(0, 6.28);
  const base: number[] = [], top: number[] = [];
  m.pen({ tex: 'panel', color: rng.pick([0xa09887, 0x898780, 0x928977, 0xb3a996]) });
  const peak = m.vert(x+.22*r, y+.42*r, z-.2*r, .5, .5, 1.1);
  for (let n = 0; n < 6; n++) {
    const a = turn + n*Math.PI/3 + rng.range(-.22, .22);
    const dx = Math.cos(a)*rng.range(.7, 1), dz = -Math.sin(a)*rng.range(.76, 1);
    const f = rng.range(.4, .7);
    base.push(m.vert(x+dx*r, Math.max(-.1, y-1.7*r), z+dz*r, dx, dz, .42));
    top.push(m.vert(x+f*dx*r, y+r*(.18+.12*dx+rng.range(-.12, .1)), z+f*dz*r, dx+1, dz+1, .83+.19*dx));
  }
  for (let i = 0; i < 6; i++) {
    const j = (i+1)%6;
    m.tri(base[i], base[j], top[i]);
    m.tri(top[i], base[j], top[j]);
    m.tri(top[i], top[j], peak);
  }
}
