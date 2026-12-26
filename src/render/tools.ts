/**
 * Cleaning tools held in the hand: a string mop, a push broom and a pest sprayer. Drawn like the weapons in held.ts, around
 * the point the right hand grips: x is right, y is up and -z points ahead. Anybody can hold one, so a worker's hands can
 * carry the same model the player's do: build it once with `toolShape` and put the mesh's origin in the hand.
 */
import type { MeshBuilder } from './mesh';
import { Shape } from './shape';

export type ToolKind = 'mop' | 'broom' | 'sprayer';
/** How far the head of a mop or broom is below the grip, and how far the pole sticks up above it, in metres. */
export const POLE = { down: 1.02, up: 0.28, radius: 0.0145 };
/** Where the mist comes out of the sprayer, from the grip. */
export const NOZZLE: readonly [number, number, number] = [0, 0.075, -0.33];

const shape = (m: MeshBuilder, y = 0) => new Shape(m, 0, y, 0, 1, 0, 0, 1, 0.9, false, false);

/** A length of handle standing on y = 0 and one metre tall, so whoever holds it can stretch it to reach. */
export function poleShape(m: MeshBuilder, kind: 'mop' | 'broom') {
  const a = shape(m), wood = a.tex('grain', kind === 'mop' ? 0xc89458 : 0x9a6a3c, 0.4);
  a.tube(0, 0, 0, 0, 1, 0, POLE.radius, wood, POLE.radius, 8);
  const cap = a.flat(kind === 'mop' ? 0x2a6ac8 : 0xc83a2a, 0.6);
  a.tube(0, 0.965, 0, 0, 1.012, 0, POLE.radius * 1.35, cap, POLE.radius * 1.2, 8, true);
}

/**
 * The working end, standing on y = 0 with the handle's socket at the top and the front toward -z.
 * `grime` from 0 to 1 is how dirty the mop's strings have got.
 */
export function headShape(m: MeshBuilder, kind: 'mop' | 'broom', grime = 0) {
  const a = shape(m);
  if (kind === 'broom') {
    const block = a.tex('grain', 0x7a4a26, 0.3), straw = a.flat(0xd0a850, 0.55), dark = a.flat(0x9a7a34, 0.5);
    a.block(-0.19, 0.075, -0.035, 0.19, 0.115, 0.035, block, block, 0.01);
    // Bristles splayed out from under the block.
    for (let i = 0; i < 17; i++) for (let j = 0; j < 3; j++) {
      const x = -0.18 + i * 0.0225, z = -0.024 + j * 0.024, splay = (i - 8) * 0.0035, kick = (j - 1) * 0.012 + ((i * 7 + j * 3) % 5 - 2) * 0.003;
      a.tube(x, 0.077, z, x + splay, 0.004, z + kick, 0.008, (i + j) % 3 ? straw : dark, 0.004, 4);
    }
    a.tube(0, 0.11, 0, 0, 0.145, 0, 0.02, a.flat(0x3a3d42, 0.4), 0.016, 8, true);
    return;
  }
  // A wide clamp over a thick fan of cotton strings lying on the floor.
  const clamp = a.flat(0x2a6ac8, 0.6), metal = a.flat(0xb8bcc4, 0.5);
  a.block(-0.14, 0.072, -0.034, 0.14, 0.11, 0.034, clamp, clamp, 0.012);
  a.tube(0, 0.1, 0, 0, 0.14, 0, 0.022, metal, 0.016, 8, true);
  const mix = (c: number, d: number, k: number) => [16, 8, 0].reduce((out, s) => out | (Math.round(((c >> s) & 255) * (1 - k) + ((d >> s) & 255) * k) << s), 0);
  const tones = [0xeae6da, 0xd6d0c0, 0xc4ccd4].map(c => a.flat(mix(c, 0x6a5436, Math.min(1, grime) * 0.85), 0.55));
  // Two rings of strings, long ones flat on the floor and shorter ones heaped over them.
  for (const [n, out, lift, turn] of [[34, 0.175, 0, 0], [20, 0.11, 0.022, 0.17]] as const) for (let i = 0; i < n; i++) {
    const t = (i / n) * Math.PI * 2 + turn, far = out + ((i * 13) % 7) * 0.008, x = Math.cos(t) * far * 1.45, z = Math.sin(t) * far * 0.85, p = tones[(i + (lift ? 1 : 0)) % 3];
    const rx = Math.cos(t) * 0.11, rz = Math.sin(t) * 0.02, mx = x * 0.65, mz = z * 0.65;
    a.tube(rx, 0.074, rz, mx, 0.036 + lift, mz, 0.017, p, 0.017, 4);
    a.tube(mx, 0.036 + lift, mz, x, 0.012 + lift, z + ((i % 3) - 1) * 0.022, 0.017, p, 0.012, 4, true);
  }
}

/** The pest sprayer: a pistol grip under a can of poison, with a brass wand out to the nozzle. */
export function sprayerShape(m: MeshBuilder) {
  const a = shape(m), can = a.flat(0xd8b41c, 0.55), band = a.flat(0x1c1a1e, 0.3), red = a.flat(0xc8341c, 0.65), brass = a.flat(0xc89a3c, 0.55), grip = a.tex('cloth', 0x2a2a2e, 0.1), steel = a.flat(0x9aa0a8, 0.5);
  a.block(-0.016, -0.085, -0.014, 0.016, 0.03, 0.026, grip, band, 0.008);
  a.tube(0, 0.004, -0.028, 0, -0.04, -0.04, 0.0045, red, 0.004, 6);
  a.block(-0.022, 0.026, -0.075, 0.022, 0.072, 0.035, red, red, 0.01);
  // The can lies along the back of the grip, with a warning band round it and a bug struck out on each side.
  a.tube(0, 0.128, -0.095, 0, 0.128, 0.095, 0.052, can, 0.052, 14, true);
  a.tube(0, 0.128, 0.095, 0, 0.128, 0.115, 0.052, steel, 0.03, 14, true);
  a.tube(0, 0.128, -0.115, 0, 0.128, -0.095, 0.025, steel, 0.052, 14, true);
  for (const z of [-0.062, 0.052]) a.tube(0, 0.128, z, 0, 0.128, z + 0.016, 0.0532, band, 0.0532, 14);
  for (const s of [-1, 1]) {
    a.box(s * 0.052 - 0.002, 0.108, -0.028, s * 0.052 + 0.002, 0.15, 0.022, a.flat(0xf4f0e0, 0.7));
    a.box(s * 0.0545 - 0.001, 0.118, -0.012, s * 0.0545 + 0.001, 0.14, 0.006, band);
    for (const z of [-0.022, 0.014]) a.box(s * 0.0545 - 0.001, 0.127, z - 0.004, s * 0.0545 + 0.001, 0.13, z + 0.004, band);
    a.tube(s * 0.056, 0.112, -0.022, s * 0.056, 0.146, 0.016, 0.0024, red, 0.0024, 4);
  }
  a.tube(0, 0.07, -0.02, 0, 0.08, -0.02, 0.012, steel, 0.012, 8);
  a.tube(0, 0.06, -0.07, 0, 0.075, -0.3, 0.0065, brass, 0.0065, 8);
  a.tube(0, 0.075, -0.3, 0, 0.0755, NOZZLE[2], 0.008, brass, 0.017, 10, true);
}

/** A whole tool around its grip, ready to hang on a hand. */
export function toolShape(m: MeshBuilder, kind: ToolKind, grime = 0) {
  if (kind === 'sprayer') { sprayerShape(m); return; }
  const length = POLE.down + POLE.up;
  // Built at the origin and moved down into place: the head first, then the pole standing in its socket.
  const head = m.verts; headShape(m, kind, grime); m.shift(head, 0, -POLE.down, 0);
  const pole = m.verts; poleShape(m, kind); m.stretch(pole, length - 0.11); m.shift(pole, 0, -POLE.down + 0.11, 0);
}
/**
 * Cleaning tools held in the hand: a string mop, a push broom and a pest sprayer. Drawn like the weapons in held.ts, around
 * the point the right hand grips: x is right, y is up and -z points ahead. Anybody can hold one, so a worker's hands can
 * carry the same model the player's do: build it once with `toolShape` and put the mesh's origin in the hand.
 */
import type { MeshBuilder } from './mesh';
import { Shape } from './shape';

export type ToolKind = 'mop' | 'broom' | 'sprayer';
/** How far the head of a mop or broom is below the grip, and how far the pole sticks up above it, in metres. */
export const POLE = { down: 1.02, up: 0.28, radius: 0.0145 };
/** Where the mist comes out of the sprayer, from the grip. */
export const NOZZLE: readonly [number, number, number] = [0, 0.075, -0.33];

const shape = (m: MeshBuilder, y = 0) => new Shape(m, 0, y, 0, 1, 0, 0, 1, 0.9, false, false);

/** A length of handle standing on y = 0 and one metre tall, so whoever holds it can stretch it to reach. */
export function poleShape(m: MeshBuilder, kind: 'mop' | 'broom') {
  const a = shape(m), wood = a.tex('grain', kind === 'mop' ? 0xc89458 : 0x9a6a3c, 0.4);
  a.tube(0, 0, 0, 0, 1, 0, POLE.radius, wood, POLE.radius, 8);
  const cap = a.flat(kind === 'mop' ? 0x2a6ac8 : 0xc83a2a, 0.6);
  a.tube(0, 0.965, 0, 0, 1.012, 0, POLE.radius * 1.35, cap, POLE.radius * 1.2, 8, true);
}

/**
 * The working end, standing on y = 0 with the handle's socket at the top and the front toward -z.
 * `grime` from 0 to 1 is how dirty the mop's strings have got.
 */
export function headShape(m: MeshBuilder, kind: 'mop' | 'broom', grime = 0) {
  const a = shape(m);
  if (kind === 'broom') {
    const block = a.tex('grain', 0x7a4a26, 0.3), straw = a.flat(0xd0a850, 0.55), dark = a.flat(0x9a7a34, 0.5);
    a.block(-0.19, 0.075, -0.035, 0.19, 0.115, 0.035, block, block, 0.01);
    // Bristles splayed out from under the block.
    for (let i = 0; i < 17; i++) for (let j = 0; j < 3; j++) {
      const x = -0.18 + i * 0.0225, z = -0.024 + j * 0.024, splay = (i - 8) * 0.0035, kick = (j - 1) * 0.012 + ((i * 7 + j * 3) % 5 - 2) * 0.003;
      a.tube(x, 0.077, z, x + splay, 0.004, z + kick, 0.008, (i + j) % 3 ? straw : dark, 0.004, 4);
    }
    a.tube(0, 0.11, 0, 0, 0.145, 0, 0.02, a.flat(0x3a3d42, 0.4), 0.016, 8, true);
    return;
  }
  // A clamp over a fan of cotton strings lying on the floor.
  const clamp = a.flat(0x2a6ac8, 0.6), metal = a.flat(0xb8bcc4, 0.5);
  a.block(-0.085, 0.06, -0.028, 0.085, 0.092, 0.028, clamp, clamp, 0.01);
  a.tube(0, 0.085, 0, 0, 0.14, 0, 0.02, metal, 0.015, 8, true);
  const mix = (c: number, d: number, k: number) => [16, 8, 0].reduce((out, s) => out | (Math.round(((c >> s) & 255) * (1 - k) + ((d >> s) & 255) * k) << s), 0);
  const tones = [0xeae6da, 0xd6d0c0, 0xc4ccd4].map(c => a.flat(mix(c, 0x6a5436, Math.min(1, grime) * 0.85), 0.55));
  for (let i = 0; i < 30; i++) {
    const t = (i / 30) * Math.PI * 2, far = 0.11 + ((i * 13) % 7) * 0.012, x = Math.cos(t) * far * 1.45, z = Math.sin(t) * far * 0.8, p = tones[i % 3];
    a.tube(Math.cos(t) * 0.05, 0.065, Math.sin(t) * 0.014, x * 0.62, 0.028, z * 0.62, 0.0095, p, 0.0095, 5);
    a.tube(x * 0.62, 0.028, z * 0.62, x, 0.008, z + ((i % 3) - 1) * 0.02, 0.0095, p, 0.0075, 5, true);
  }
}

/** The pest sprayer: a pistol grip under a can of poison, with a brass wand out to the nozzle. */
export function sprayerShape(m: MeshBuilder) {
  const a = shape(m), can = a.flat(0xd8b41c, 0.55), band = a.flat(0x1c1a1e, 0.3), red = a.flat(0xc8341c, 0.65), brass = a.flat(0xc89a3c, 0.55), grip = a.tex('cloth', 0x2a2a2e, 0.1), steel = a.flat(0x9aa0a8, 0.5);
  a.block(-0.016, -0.085, -0.014, 0.016, 0.03, 0.026, grip, band, 0.008);
  a.tube(0, 0.004, -0.028, 0, -0.04, -0.04, 0.0045, red, 0.004, 6);
  a.block(-0.022, 0.026, -0.075, 0.022, 0.072, 0.035, red, red, 0.01);
  // The can lies along the back of the grip, with a warning band round it and a bug struck out on each side.
  a.tube(0, 0.128, -0.095, 0, 0.128, 0.095, 0.052, can, 0.052, 14, true);
  a.tube(0, 0.128, 0.095, 0, 0.128, 0.115, 0.052, steel, 0.03, 14, true);
  a.tube(0, 0.128, -0.115, 0, 0.128, -0.095, 0.025, steel, 0.052, 14, true);
  for (const z of [-0.062, 0.052]) a.tube(0, 0.128, z, 0, 0.128, z + 0.016, 0.0532, band, 0.0532, 14);
  for (const s of [-1, 1]) {
    a.box(s * 0.052 - 0.002, 0.108, -0.028, s * 0.052 + 0.002, 0.15, 0.022, a.flat(0xf4f0e0, 0.7));
    a.box(s * 0.0545 - 0.001, 0.118, -0.012, s * 0.0545 + 0.001, 0.14, 0.006, band);
    for (const z of [-0.022, 0.014]) a.box(s * 0.0545 - 0.001, 0.127, z - 0.004, s * 0.0545 + 0.001, 0.13, z + 0.004, band);
    a.tube(s * 0.056, 0.112, -0.022, s * 0.056, 0.146, 0.016, 0.0024, red, 0.0024, 4);
  }
  a.tube(0, 0.07, -0.02, 0, 0.08, -0.02, 0.012, steel, 0.012, 8);
  a.tube(0, 0.06, -0.07, 0, 0.075, -0.3, 0.0065, brass, 0.0065, 8);
  a.tube(0, 0.075, -0.3, 0, 0.0755, NOZZLE[2], 0.008, brass, 0.017, 10, true);
}

/** A whole tool around its grip, ready to hang on a hand. */
export function toolShape(m: MeshBuilder, kind: ToolKind, grime = 0) {
  if (kind === 'sprayer') { sprayerShape(m); return; }
  const length = POLE.down + POLE.up;
  // Built at the origin and moved down into place: the head first, then the pole standing in its socket.
  const head = m.verts; headShape(m, kind, grime); m.shift(head, 0, -POLE.down, 0);
  const pole = m.verts; poleShape(m, kind); m.stretch(pole, length - 0.11); m.shift(pole, 0, -POLE.down + 0.11, 0);
}
