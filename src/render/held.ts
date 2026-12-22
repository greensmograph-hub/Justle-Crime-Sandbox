import type { Held } from '../sim/sim';
import { ITEMS } from '../sim/data';
import type { MeshBuilder } from './mesh';

/**
 * What the player holds, as shapes. The hands in hands.ts carry and move them.
 * A weapon is built around the point the right hand grips: x is right, y is up and -z points ahead. The fingers wrap
 * a handle about 4 cm thick running up and down through 0, 0, 0.
 */
export function weaponShape(m: MeshBuilder, weapon: number) {
  if (weapon === 1) {
    m.box(-0.018, -0.12, -0.018, 0.018, 0.16, 0.018, { tex: 'cloth', color: 0x3a3430 }); m.box(-0.026, -0.14, -0.026, 0.026, -0.115, 0.026, { tex: 'wood' });
    m.box(-0.024, 0.16, -0.024, 0.024, 0.34, 0.024, { tex: 'wood' }); m.box(-0.034, 0.34, -0.034, 0.034, 0.72, 0.034, { tex: 'wood' });
  }
  if (weapon === 2) {
    const steel = { tex: 'white', color: 0x34373c } as const, dark = { tex: 'white', color: 0x222326 } as const;
    m.box(-0.016, -0.075, -0.024, 0.016, 0.04, 0.026, dark); m.box(-0.017, 0.04, -0.155, 0.017, 0.078, 0.042, steel); m.box(-0.013, 0.02, -0.13, 0.013, 0.04, -0.02, dark);
    m.box(-0.004, 0.078, -0.15, 0.004, 0.086, -0.142, dark); for (const x of [-0.012, 0.005]) m.box(x, 0.078, 0.028, x + 0.007, 0.087, 0.036, dark);
    m.box(-0.004, -0.004, -0.064, 0.004, 0.002, -0.024, dark); m.box(-0.004, 0, -0.066, 0.004, 0.02, -0.06, dark);
  }
}
/** Something carried in both arms: 44 cm wide, standing on y = 0, middle at x = z = 0. */
export function cargoShape(m: MeshBuilder, held: Held) { m.box(-0.22, 0, -0.19, 0.22, 0.3, 0.19, { tex: 'crate', color: held.item ? ITEMS[held.item].color : 0xffffff }); }
