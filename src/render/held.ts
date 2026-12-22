import type { Held } from '../sim/sim';
import { LOAD_W, flatPack, load } from './goods';
import type { MeshBuilder } from './mesh';
import { Shape } from './shape';

/**
 * What the player holds, as shapes. The hands in hands.ts carry and move them.
 * A weapon is built around the point the right hand grips: x is right, y is up and -z points ahead. The fingers wrap
 * a handle about 4 cm thick running up and down through 0, 0, 0.
 */
export function weaponShape(m: MeshBuilder, weapon: number) {
  const a = new Shape(m, 0, 0, 0, 1, 0, 0, 1, 0, false, false);
  if (weapon === 1) { // a baseball bat, taped at the grip
    const ash = a.tex('grain', 0xe0b078, 0.5), tape = a.tex('cloth', 0x3a3430, 0.12);
    a.lathe(0, 0, [[0, -0.145], [0.022, -0.143], [0.028, -0.132], [0.026, -0.12], [0.016, -0.108], [0.0155, 0.02], [0.017, 0.17], [0.0185, 0.172], [0.022, 0.3], [0.03, 0.44], [0.034, 0.56], [0.034, 0.69], [0.028, 0.715], [0.012, 0.725], [0, 0.726]], [ash, ash, ash, ash, tape, tape, tape, ash, ash, ash, ash, ash, ash, ash], 12);
    a.lathe(0, 0, [[0.0347, 0.52], [0.0347, 0.545]], a.flat(0x8a2a24, 0), 12); a.lathe(0, 0, [[0.0347, 0.64], [0.0347, 0.648]], a.flat(0x2a2a2e, 0), 12);
  }
  if (weapon === 2) { // a pistol
    const steel = a.flat(0x3c3f45, 0), dark = a.flat(0x24262a, 0), grip = a.tex('cloth', 0x34302e, 0.08);
    a.block(-0.016, -0.075, -0.022, 0.016, 0.036, 0.026, grip, dark, 0.007); a.block(-0.0175, -0.084, -0.024, 0.0175, -0.073, 0.029, dark, undefined, 0.004);
    a.block(-0.015, 0.03, -0.15, 0.015, 0.046, 0.034, dark, undefined, 0.003); a.block(-0.017, 0.044, -0.156, 0.017, 0.08, 0.044, steel, undefined, 0.006);
    for (const s of [-1, 1]) for (let i = 0; i < 5; i++) a.box(s * 0.0172 - 0.0008, 0.05, 0.012 + i * 0.006, s * 0.0172 + 0.0008, 0.074, 0.0145 + i * 0.006, dark); a.box(0.0168, 0.058, -0.06, 0.0182, 0.075, -0.02, dark);
    a.tube(0, 0.062, -0.166, 0, 0.062, -0.15, 0.0085, steel, 0.0085, 10); a.tube(0, 0.062, -0.1665, 0, 0.062, -0.1655, 0.006, a.flat(0x08080a, 0), 0.006, 8, true); a.tube(0, 0.038, -0.158, 0, 0.038, -0.148, 0.006, dark, 0.006, 8, true);
    a.box(-0.003, 0.08, -0.148, 0.003, 0.0875, -0.14, dark); a.face(-0.0018, 0.082, 0.0018, 0.086, -0.1398, a.flat(0xf0f0e8, 0.4)); for (const x of [-0.011, 0.004]) { a.box(x, 0.08, 0.03, x + 0.007, 0.088, 0.038, dark); a.face(x + 0.002, 0.082, x + 0.005, 0.086, 0.0384, a.flat(0xf0f0e8, 0.4)); }
    // Trigger guard, trigger and hammer.
    const G = [[0.032, -0.074], [0.006, -0.072], [-0.004, -0.062], [-0.005, -0.036], [0.002, -0.02]]; for (let i = 1; i < G.length; i++) a.tube(0, G[i - 1][0], G[i - 1][1], 0, G[i][0], G[i][1], 0.0035, dark, 0.0035, 5);
    a.tube(0, 0.032, -0.046, 0, 0.018, -0.052, 0.004, steel, 0.003, 5); a.tube(0, 0.018, -0.052, 0, 0.006, -0.048, 0.003, steel, 0.0025, 5); a.block(-0.004, 0.05, 0.04, 0.004, 0.076, 0.054, dark, undefined, 0.003);
  }
}
/** A watch around the left wrist. The arm runs along z through 0, with the back of the hand up. */
export function watchShape(m: MeshBuilder, color: number, iced: boolean) {
  const a = new Shape(m, 0, 0, 0, 1, 0, 0, 1, 0, false, false), band = a.flat(color, 0.05), face = a.flat(iced ? 0xf4fbff : 0x101418, iced ? 0.35 : 0.1), N = 14;
  for (let i = 0; i < N; i++) { const t = (i / N) * Math.PI * 2, u = ((i + 1) / N) * Math.PI * 2; a.tube(Math.cos(t) * 0.039, Math.sin(t) * 0.034, 0, Math.cos(u) * 0.039, Math.sin(u) * 0.034, 0, 0.008, band, 0.008, 6); }
  a.block(-0.019, 0.031, -0.019, 0.019, 0.044, 0.019, band, undefined, 0.004); a.block(-0.0145, 0.043, -0.0145, 0.0145, 0.0455, 0.0145, face, undefined, 0.001);
  a.box(-0.001, 0.0455, -0.01, 0.001, 0.0462, 0.001, a.flat(iced ? 0x203040 : 0xf0f0e8, 0.3)); a.box(0, 0.0455, -0.001, 0.008, 0.0462, 0.001, a.flat(iced ? 0x203040 : 0xf0f0e8, 0.3));
}
/** Something carried in both arms: 44 cm wide, standing on y = 0, middle at x = z = 0. */
export function cargoShape(m: MeshBuilder, held: Held) { const h = LOAD_W / 2, a = new Shape(m, -h, 0, -h, 1, 0, 0, 1, 0); if (held.item) load(a, held.item); else flatPack(a); m.resize(0.44 / LOAD_W); }
