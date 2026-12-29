import type { WeaponId } from '../sim/arms';
import type { Held } from '../sim/sim';
import { LOAD_W, flatPack, load } from './goods';
import type { MeshBuilder } from './mesh';
import { Shape } from './shape';

/** Where each gun's barrel ends, up from the grip and ahead of it (ahead is negative z), as drawn below. */
export const MUZZLES: Partial<Record<WeaponId, [number, number, number]>> = { pistol: [0, 0.062, -0.167], snub: [0, 0.061, -0.131], magnum: [0, 0.064, -0.221], shotgun: [0, 0.062, -0.441], smg: [0, 0.064, -0.301], rifle: [0, 0.066, -0.721], carbine: [0, 0.066, -0.541] };
/**
 * What the player holds, as shapes. The hands in hands.ts carry and move them.
 * A weapon is built around the point the right hand grips: x is right, y is up and -z points ahead. The fingers wrap
 * a handle about 4 cm thick running up and down through 0, 0, 0.
 */
export function weaponShape(m: MeshBuilder, weapon: WeaponId | null) {
  const a = new Shape(m, 0, 0, 0, 1, 0, 0, 1, 0, false, false);
  if (weapon === 'bat') { // a baseball bat, taped at the grip
    const ash = a.tex('grain', 0xe0b078, 0.5), tape = a.tex('cloth', 0x3a3430, 0.12);
    a.lathe(0, 0, [[0, -0.145], [0.022, -0.143], [0.028, -0.132], [0.026, -0.12], [0.016, -0.108], [0.0155, 0.02], [0.017, 0.17], [0.0185, 0.172], [0.022, 0.3], [0.03, 0.44], [0.034, 0.56], [0.034, 0.69], [0.028, 0.715], [0.012, 0.725], [0, 0.726]], [ash, ash, ash, ash, tape, tape, tape, ash, ash, ash, ash, ash, ash, ash], 12);
    a.lathe(0, 0, [[0.0347, 0.52], [0.0347, 0.545]], a.flat(0x8a2a24, 0), 12); a.lathe(0, 0, [[0.0347, 0.64], [0.0347, 0.648]], a.flat(0x2a2a2e, 0), 12);
  }
  if (weapon === 'pistol') { // a pistol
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
  const steel = a.flat(0x4a4d54, 0), dark = a.flat(0x24262a, 0), wood = a.tex('grain', 0x8a5428, 0.3), hole = a.flat(0x08080a, 0);
  /** Trigger, its guard, and a grip that leans back. */
  const trigger = (z: number) => { const G = [[0.032, z - 0.028], [0.006, z - 0.026], [-0.004, z - 0.016], [-0.005, z + 0.01], [0.002, z + 0.026]]; for (let i = 1; i < G.length; i++) a.tube(0, G[i - 1][0], G[i - 1][1], 0, G[i][0], G[i][1], 0.0035, dark, 0.0035, 5); a.tube(0, 0.032, z, 0, 0.008, z - 0.004, 0.0038, steel, 0.0025, 5); };
  const barrel = (x: number, y: number, z0: number, z1: number, r: number) => { a.tube(x, y, z0, x, y, z1, r, steel, r, 10); a.tube(x, y, z0 - 0.0006, x, y, z0 + 0.0006, r * 0.7, hole, r * 0.7, 8, true); };
  if (weapon === 'crowbar') {
    const red = a.flat(0x9a2f28, 0), worn = a.flat(0x8a8d92, 0);
    a.tube(0, -0.13, 0, 0, 0.44, 0, 0.0125, red, 0.0125, 6); a.tube(0, -0.13, 0, 0, -0.17, -0.02, 0.0125, worn, 0.006, 6);
    // The claw: over the top and down again.
    const C = [[0.44, 0], [0.485, -0.012], [0.505, -0.045], [0.49, -0.082], [0.46, -0.105]]; for (let i = 1; i < C.length; i++) a.tube(0, C[i - 1][0], C[i - 1][1], 0, C[i][0], C[i][1], 0.0125, i > 2 ? worn : red, i === 4 ? 0.006 : 0.0125, 6);
  }
  if (weapon === 'cutters') { // long red handles and short jaws
    const red = a.flat(0x9a2f28, 0), grip = a.flat(0x24262a, 0);
    for (const s of [-1, 1]) {
      a.tube(s * 0.028, -0.17, 0, 0, 0.26, 0, 0.011, red, 0.011, 6); a.tube(s * 0.029, -0.18, 0, s * 0.02, -0.06, 0, 0.0145, grip, 0.0145, 8);
      a.tube(0, 0.26, 0, -s * 0.022, 0.31, 0, 0.012, steel, 0.012, 6); a.tube(-s * 0.022, 0.31, 0, -s * 0.004, 0.37, 0, 0.012, steel, 0.004, 6);
    }
    a.tube(0, 0.26, -0.016, 0, 0.26, 0.016, 0.014, dark, 0.014, 8, true);
  }
  if (weapon === 'shovel') { // wooden shaft and curved steel spade
    const wood = a.flat(0x9a6b3e, 0);
    a.tube(0, -0.2, 0, 0, 0.34, 0, 0.014, wood, 0.014, 8);
    a.tube(-0.045, -0.21, 0, 0.045, -0.21, 0, 0.012, dark, 0.012, 6, true);
    a.box(-0.055, 0.34, -0.008, 0.055, 0.49, 0.008, steel);
    a.box(-0.036, 0.49, -0.006, 0.036, 0.54, 0.006, steel);
  }
  if (weapon === 'baton') {
    a.tube(0, -0.12, 0, 0, 0.47, 0, 0.016, dark, 0.016, 10); a.tube(0, 0.47, 0, 0, 0.485, 0, 0.016, dark, 0.008, 10); a.tube(0, -0.135, 0, 0, -0.12, 0, 0.012, dark, 0.02, 10);
    for (let i = 0; i < 5; i++) a.tube(0, -0.09 + i * 0.035, 0, 0, -0.084 + i * 0.035, 0, 0.0175, steel, 0.0175, 10);
  }
  if (weapon === 'blade') {
    const handle = a.flat(0x1c1a1e, 0), edge = a.flat(0xc4ccd4, 0.05), spine = a.flat(0x868d96, 0);
    a.block(-0.009, -0.075, -0.013, 0.009, 0.06, 0.013, handle, steel, 0.004); for (const y of [-0.05, 0.035]) a.box(-0.0098, y, -0.004, 0.0098, y + 0.008, 0.004, steel); a.box(-0.012, 0.056, -0.02, 0.012, 0.064, 0.02, steel);
    // A flat blade that narrows to its point.
    for (const s of [-1, 1]) { const x = s * 0.0016, q = (p: number[][], c: typeof edge) => { const v = p.map(([y, z]) => [x, y, z]); if (s < 0) v.reverse(); a.quad(v[0], v[1], v[2], v[3], c); }; q([[0.064, 0.01], [0.064, -0.004], [0.15, -0.004], [0.16, 0.009]], spine); q([[0.064, -0.004], [0.064, -0.012], [0.14, -0.012], [0.15, -0.004]], edge); q([[0.15, -0.004], [0.14, -0.012], [0.19, 0.002], [0.16, 0.009]], edge); }
  }
  if (weapon === 'snub') {
    a.block(-0.015, -0.07, -0.014, 0.015, 0.03, 0.026, wood, undefined, 0.008); a.block(-0.011, 0.026, -0.082, 0.011, 0.074, 0.03, steel, undefined, 0.005);
    a.tube(0, 0.05, -0.066, 0, 0.05, -0.026, 0.0195, dark, 0.0195, 8, true); barrel(0, 0.061, -0.13, -0.075, 0.0095); a.box(-0.002, 0.07, -0.128, 0.002, 0.077, -0.118, dark); a.block(-0.004, 0.06, 0.026, 0.004, 0.086, 0.036, dark, undefined, 0.002); trigger(-0.04);
  }
  if (weapon === 'shotgun') { // two barrels, cut short
    a.block(-0.016, -0.075, -0.012, 0.016, 0.035, 0.03, wood, undefined, 0.009); a.block(-0.02, 0.026, -0.13, 0.02, 0.078, 0.036, steel, undefined, 0.006);
    for (const s of [-1, 1]) { barrel(s * 0.0125, 0.062, -0.44, -0.12, 0.0125); a.block(s * 0.009 - 0.003, 0.07, 0.024, s * 0.009 + 0.003, 0.094, 0.036, dark, undefined, 0.002); }
    a.block(-0.021, 0.022, -0.3, 0.021, 0.056, -0.13, wood, undefined, 0.009); trigger(-0.045);
  }
  if (weapon === 'smg') { // a box with a magazine in front of the grip
    a.block(-0.015, -0.08, -0.016, 0.015, 0.035, 0.024, dark, undefined, 0.006); a.block(-0.02, 0.03, -0.21, 0.02, 0.09, 0.09, dark, steel, 0.006); barrel(0, 0.064, -0.3, -0.2, 0.0095); a.tube(0, 0.064, -0.245, 0, 0.064, -0.2, 0.014, dark, 0.014, 8);
    a.block(-0.0125, -0.13, -0.142, 0.0125, 0.032, -0.108, steel, undefined, 0.003); a.box(0.02, 0.066, -0.12, 0.023, 0.078, -0.03, steel); a.box(-0.003, 0.09, -0.2, 0.003, 0.102, -0.192, steel); a.box(-0.008, 0.09, 0.05, 0.008, 0.1, 0.058, steel);
    for (const s of [-1, 1]) a.tube(s * 0.014, 0.05, 0.09, s * 0.014, 0.04, 0.2, 0.004, steel, 0.004, 5); a.box(-0.018, 0.0, 0.196, 0.018, 0.06, 0.206, dark); trigger(-0.045);
  }
  if (weapon === 'machete') {
    const handle = a.flat(0x281e18, 0), edge = a.flat(0xc8d0d8, 0.05), spine = a.flat(0x6e757e, 0);
    a.block(-0.011, -0.085, -0.015, 0.011, 0.065, 0.015, handle, steel, 0.005); a.box(-0.014, 0.06, -0.022, 0.014, 0.069, 0.022, dark);
    for (const s of [-1, 1]) { const x = s * 0.0022, q = (p: number[][], c: typeof edge) => { const v = p.map(([y, z]) => [x, y, z]); if (s < 0) v.reverse(); a.quad(v[0], v[1], v[2], v[3], c); }; q([[0.069, 0.014], [0.069, -0.006], [0.34, -0.008], [0.37, 0.018]], spine); q([[0.069, -0.006], [0.069, -0.02], [0.33, -0.028], [0.34, -0.008]], edge); q([[0.34, -0.008], [0.33, -0.028], [0.41, -0.004], [0.37, 0.018]], edge); }
  }
  if (weapon === 'magnum') {
    a.block(-0.016, -0.075, -0.014, 0.016, 0.032, 0.028, wood, undefined, 0.009); a.block(-0.012, 0.026, -0.095, 0.012, 0.078, 0.032, steel, undefined, 0.005);
    a.tube(0, 0.052, -0.072, 0, 0.052, -0.024, 0.022, dark, 0.022, 8, true); barrel(0, 0.064, -0.22, -0.085, 0.011); a.box(-0.0025, 0.074, -0.215, 0.0025, 0.084, -0.202, dark); trigger(-0.042);
  }
  if (weapon === 'carbine') {
    a.block(-0.015, -0.08, -0.014, 0.015, 0.035, 0.024, dark, undefined, 0.006); a.block(-0.02, 0.028, -0.28, 0.02, 0.088, 0.07, dark, steel, 0.006);
    a.block(-0.016, -0.045, 0.06, 0.016, 0.052, 0.24, dark, undefined, 0.008); barrel(0, 0.066, -0.54, -0.26, 0.0105);
    a.block(-0.013, -0.14, -0.15, 0.013, 0.03, -0.105, dark, steel, 0.004); a.box(-0.004, 0.088, -0.26, 0.004, 0.11, -0.245, dark); a.box(-0.009, 0.088, 0.03, 0.009, 0.106, 0.045, dark); trigger(-0.045);
  }
  if (weapon === 'rifle') { // bolt action, with a scope
    a.block(-0.016, -0.07, -0.008, 0.016, 0.035, 0.034, wood, undefined, 0.01); a.block(-0.018, 0.02, -0.4, 0.018, 0.056, 0.05, wood, undefined, 0.008); a.block(-0.017, -0.055, 0.03, 0.017, 0.045, 0.26, wood, undefined, 0.01); a.box(-0.018, -0.057, 0.26, 0.018, 0.047, 0.272, dark);
    a.block(-0.0135, 0.05, -0.17, 0.0135, 0.078, 0.04, steel, undefined, 0.005); barrel(0, 0.066, -0.72, -0.16, 0.0085); a.tube(0.013, 0.064, 0.0, 0.042, 0.046, 0.008, 0.004, steel, 0.007, 6);
    a.tube(0, 0.112, -0.14, 0, 0.112, 0.05, 0.012, dark, 0.012, 10); a.tube(0, 0.112, -0.18, 0, 0.112, -0.14, 0.02, dark, 0.013, 10, true); a.tube(0, 0.112, 0.05, 0, 0.112, 0.085, 0.013, dark, 0.017, 10, true); for (const z of [-0.09, 0.0]) a.block(-0.006, 0.076, z, 0.006, 0.104, z + 0.014, dark, undefined, 0.002); trigger(-0.045);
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
