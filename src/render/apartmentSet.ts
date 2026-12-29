import * as THREE from 'three';
import { MeshBuilder } from './mesh';
import { disc, lampShade } from './models';
import { Shape } from './shape';

// Floor-centred, +Z forward. The bed's headboard is at -Z. Dimensions are metres.
const oak = (a: Shape) => a.tex('grain', 0xb57d4d, 0.68);
const brass = 0xd4a457;

export function twinBed(a: Shape) {
  const wood = oak(a), sheet = a.tex('fabric', 0xffefcf, 0.55);
  for (const side of [-1, 1]) {
    const x = side * 0.464;
    a.block(x - 0.04, 0, -1.02, x + 0.04, 0.96, -0.94, wood);
    a.box(x - 0.035, 0, 0.86, x + 0.035, 0.28, 0.94, wood);
  }
  for (let i = -3; i <= 3; i++) a.box(i * 0.12 - 0.032, 0.29, -1, i * 0.12 + 0.032, 0.85, -0.96, wood);
  a.block(-0.44, 0.79, -1.013, 0.44, 0.91, -0.947, wood);
  a.block(-0.502, 0.16, -0.95, 0.502, 0.31, 0.99, wood);
  a.cushion(-0.485, 0.29, -0.94, 0.485, 0.5, 0.96, sheet, 0.055, 0.01);
  a.at(0, 0, -0.67, -0.07).cushion(-0.345, 0.48, -0.21, 0.345, 0.64, 0.21, sheet, 0.07, 0.035);

  // Sew the stripes edge to edge along one folded profile, including the overhang.
  const blue = a.tex('fabric', 0x364e73, 0.55), rust = a.tex('fabric', 0xb85538, 0.55);
  const cross = [[-0.53, 0.225], [-0.518, 0.5], [-0.45, 0.56], [0, 0.574], [0.45, 0.56], [0.518, 0.5], [0.53, 0.225]];
  // Turn each hanging edge back against the mattress at the head of the quilt.
  for (const s of [-1, 1]) {
    const corners = [[0.53 * s, 0.225, -0.36], [0.518 * s, 0.5, -0.36], [0.47 * s, 0.5, -0.36], [0.47 * s, 0.225, -0.36]];
    if (s > 0) corners.reverse();
    a.quad(corners[0], corners[1], corners[2], corners[3], blue);
  }
  let z = -0.36;
  for (const [end, fabric] of [[0.45, blue], [0.51, sheet], [0.65, rust], [0.71, sheet], [0.97, blue]] as const) {
    for (let i = 1; i < cross.length; i++) {
      const [x, y] = cross[i - 1], [u, v] = cross[i];
      a.quad([x, y, z], [x, y, end], [u, v, end], [u, v, z], fabric);
    }
    z = end;
  }
  for (let i = 1; i < cross.length; i++) {
    const [x, y] = cross[i - 1], [u, v] = cross[i];
    a.quad([x, y, z], [x, 0.21, 1.02], [u, 0.21, 1.02], [u, v, z], blue);
  }
  a.cushion(-0.532, 0.47, -0.445, 0.532, 0.602, -0.22, sheet, 0.045, 0.01);
}

export function nightstand(a: Shape) {
  const wood = oak(a);
  for (const x of [-0.25, 0.21]) a.box(x, 0, -0.21, x + 0.04, 0.54, 0.21, wood);
  a.box(-0.21, 0.08, -0.21, 0.21, 0.12, 0.21, wood);
  a.box(-0.21, 0.12, -0.21, 0.21, 0.345, -0.18, a.flat(0x533927));
  a.box(-0.21, 0.34, -0.21, 0.21, 0.54, 0.19, a.flat(0x533927));
  a.block(-0.196, 0.355, 0.18, 0.196, 0.525, 0.224, wood);
  a.tube(0, 0.44, 0.214, 0, 0.44, 0.263, 0.022, a.flat(brass), 0.034, 7, true);
  a.block(-0.27, 0.54, -0.23, 0.27, 0.59, 0.23, wood);
}

// Exposed ash rails, sloping back and loose moss-green cushions.
function railSeat(a: Shape, count: number) {
  const w = count * 0.66 / 2, wood = oak(a), cloth = a.tex('fabric', 0x82946a, 0.46);
  for (const side of [-1, 1]) {
    const x = side * (w + 0.052);
    for (const d of [-1, 1]) {
      const z = d * 0.38;
      a.block(x - 0.041, 0, z - 0.041, x + 0.041, 0.59, z + 0.041, wood, wood, 0.012, d * 0.075);
    }
    a.block(x - 0.063, 0.565, -0.405, x + 0.063, 0.635, 0.415, wood);
  }
  a.block(-w - 0.068, 0.185, -0.41, w + 0.068, 0.28, 0.4, wood);
  a.block(-w, 0.27, -0.39, w, 0.756, -0.31, wood, wood, 0.02, 0.078);
  for (let i = 0; i < count; i++) {
    const x = i * 0.66 - w;
    a.cushion(x + 0.009, 0.27, -0.31, x + 0.651, 0.443, 0.454, cloth, 0.056, 0.019);
    a.cushion(x + 0.009, 0.405, -0.335, x + 0.651, 0.86, -0.095, cloth, 0.073, 0.025, 0.118);
  }
  if (count > 1) {
    const throwPillow = a.at(-w + 0.255, 0.432, 0.02, 0.37);
    throwPillow.cushion(-0.192, 0, -0.07, 0.192, 0.367, 0.07, a.tex('fabric', 0xe4a64e, 0.44), 0.065, 0.018, 0.112);
  }
}
export function railSofa(a: Shape) { railSeat(a, 3); }
export function railChair(a: Shape) { railSeat(a, 1); }

// A scalloped, channel-upholstered back over a low recessed plinth.
function channelSeat(a: Shape, count: number) {
  const w = count * 0.36, plum = a.tex('fabric', 0xa74767, 0.49);
  a.block(-w - 0.14, 0, -0.4, w + 0.14, 0.16, 0.4, a.flat(0x33222c));
  a.cushion(-w - 0.21, 0.12, -0.47, w + 0.21, 0.305, 0.47, a.tex('fabric', 0x602942, 0.48));
  for (const x of [-w - 0.21, w]) a.cushion(x, 0.26, -0.45, x + 0.21, 0.663, 0.455, plum, 0.095);
  for (let i = 0; i < count; i++) {
    const x = -w + i * 0.72;
    a.cushion(x + 0.008, 0.28, -0.265, x + 0.712, 0.445, 0.48, plum, 0.067, 0.018);
  }
  for (let i = -count; i <= count; i++) {
    const x = i * 0.32;
    a.cushion(x - 0.153, 0.294, -0.424, x + 0.153, 0.978 - 0.112 * (i / count) ** 2, -0.133, plum, 0.098, 0.022, 0.085);
    if (!a.lite) disc(a, x, 0.634, -0.2, 0.026, 0, -0.149, a.flat(0xf4b16c), 6);
  }
}
export function channelSofa(a: Shape) { channelSeat(a, 2); }
export function channelChair(a: Shape) { channelSeat(a, 1); }

export function ceramicLamp(a: Shape) {
  const gold = a.flat(brass);
  a.lathe(0, 0, [[0.086, 0], [0.098, 0.028], [0.121, 0.146], [0.106, 0.203], [0.045, 0.26], [0.045, 0.292], [0.017, 0.292], [0.017, 0.391]],
    [gold, a.flat(0x227475), a.flat(0x308886), a.flat(0x227475), gold, gold, gold], 9);
  a.lathe(0, 0, [[0.035, 0.495], [0.035, 0.535], [0, 0.553]], gold, 7);
  lampShade(a, 0, 0.319, 0, 0.197, 0.115, 0.209, 0xffda94);
}
export function treeLamp(a: Shape) {
  const iron = a.flat(0x282a30), gold = a.flat(brass);
  a.lathe(0, 0, [[0.223, 0], [0.223, 0.032], [0.135, 0.076], [0.024, 0.076], [0.024, 1.635], [0, 1.635]], iron, 8);
  for (let i = 0; i < 3; i++) {
    const arm = a.at(0, 1.18 + i * 0.218, 0, 0.84 + i * 2.27);
    arm.tube(0, 0, 0, 0, 0, 0.195, 0.018, gold);
    arm.tube(0, 0, 0.18, 0, 0, 0.263, 0.041, iron, 0.05, 7, true);
    arm.tube(0, 0, 0.246, 0, 0, 0.404, 0.047, arm.flat([0xa03427, 0x226265, 0xd18b33][i]), 0.119, 9);
    arm.tube(0, 0, 0.368, 0, 0, 0.388, 0.106, arm.flat(0xffedbb, 1), 0.109, 9, true);
  }
}

export const APARTMENT = { twinBed, nightstand, railSofa, railChair, channelSofa, channelChair, ceramicLamp, treeLamp };
export type ApartmentKey = keyof typeof APARTMENT;
const shapes = new Map<ApartmentKey, THREE.BufferGeometry>();

export function apartmentPiece(key: ApartmentKey, material: THREE.Material) {
  let geometry = shapes.get(key);
  if (!geometry) {
    const m = new MeshBuilder();
    APARTMENT[key](new Shape(m, 0, 0, 0, 1, 0, 0, 1, 0.82));
    geometry = m.build();
    shapes.set(key, geometry);
  }
  return new THREE.Mesh(geometry, material);
}
