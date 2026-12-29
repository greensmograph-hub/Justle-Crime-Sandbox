import * as THREE from 'three';
import { MeshBuilder } from './mesh';
import { mug, papers, phone, sofa, speaker, tubeTv } from './models';
import { Shape } from './shape';

// Local +Z faces the room. The origin is on the floor, centred in plan.
const honey = (a: Shape) => a.tex('grain', 0xc98b55, 0.64);
const chrome = 0xd2d5d4, black = 0x262830, jade = 0x338282, cream = 0xffedc5;

export function denimSofa(a: Shape) {
  sofa(a.at(-1.08, 0, -0.47), 2.16, 0.94, 0x527fba, { seats: 3 });
  a.at(-0.639, 0.448, 0.021, 0.24).cushion(-0.191, 0, -0.072, 0.191, 0.363, 0.072, a.tex('fabric', 0xdeb169, 0.4), 0.061, 0.02, 0.116);
  // A woven runner folds over the right arm. Bands share edges around the bend.
  const fold = [[0.841, 0.446], [0.859, 0.606], [0.92, 0.654], [1.045, 0.654], [1.1, 0.588], [1.114, 0.183]];
  let z = -0.079;
  for (const [width, color] of [[0.042, cream], [0.038, 0xa54932], [0.196, cream], [0.038, 0xa54932], [0.042, cream]]) {
    const p = a.tex('fabric', color, 0.32);
    for (let i = 1; i < fold.length; i++) {
      const [x, y] = fold[i - 1], [u, v] = fold[i];
      a.quad([x, y, z], [x, y, z + width], [u, v, z + width], [u, v, z], p);
    }
    z += width;
  }
}

export function recliner(a: Shape) {
  const suede = a.tex('fabric', 0xb15838, 0.52), dark = a.tex('fabric', 0x86402c, 0.48);
  a.box(-0.391, 0, -0.39, 0.391, 0.155, 0.37, a.flat(black));
  a.block(-0.449, 0.105, -0.44, 0.449, 0.344, 0.414, dark);
  a.cushion(-0.378, 0.223, -0.398, 0.378, 1.036, -0.187, dark, 0.078, 0.023, 0.157);
  a.cushion(-0.339, 0.419, -0.298, 0.339, 0.81, -0.066, suede, 0.08, 0.016, 0.092);
  a.cushion(-0.38, 0.782, -0.39, 0.38, 1.096, -0.168, suede, 0.099, 0.025, 0.069);
  a.cushion(-0.303, 0.315, -0.198, 0.303, 0.464, 0.48, suede);
  a.cushion(-0.301, 0.093, 0.386, 0.301, 0.336, 0.502, dark, 0.047, 0);
  for (const x of [-0.483, 0.295]) {
    a.cushion(x, 0.129, -0.342, x + 0.188, 0.628, 0.446, suede);
    a.cushion(x - 0.015, 0.581, -0.325, x + 0.203, 0.69, 0.412, suede, 0.054);
  }
  const wood = honey(a);
  a.tube(-0.45, 0.261, 0.077, -0.525, 0.261, 0.077, 0.036, a.flat(black), 0.036, 6, true);
  a.tube(-0.512, 0.26, 0.077, -0.512, 0.39, 0.25, 0.018, wood, 0.035, 6, true);
}

export function ovalTable(a: Shape) {
  const wood = honey(a), trim = a.flat(0x69412d);
  for (const side of [-1, 1]) {
    const x = side * 0.364;
    a.block(x - 0.061, 0, -0.233, x + 0.061, 0.054, 0.233, wood);
    a.block(x - 0.042, 0.05, -0.182, x + 0.042, 0.386, 0.182, wood);
  }
  a.box(-0.339, 0.114, -0.041, 0.339, 0.212, 0.041, trim);
  a.lathe(0, 0, [[0, 0.38], [0.94, 0.38], [1, 0.4], [1, 0.434], [0.963, 0.45], [0, 0.45]],
    [trim, trim, wood, wood, wood], 16, 0.65, 0.36);
  papers(a, -0.373, 0.45, -0.17, 0.035, -0.21);
  mug(a, 0.248, 0.45, -0.09, jade);
  const remote = a.at(0.176, 0.45, 0.112, 0.91);
  remote.block(-0.032, 0, -0.097, 0.032, 0.031, 0.097, a.flat(black), undefined, 0.008);
  for (const z of [-0.069, -0.014, 0.022]) remote.box(-0.018, 0.026, z, 0.018, 0.043, z + 0.019, a.flat(z < -0.05 ? 0xe54d39 : chrome));
}

function deck(a: Shape, y: number, display: number) {
  a.block(-0.224, y, -0.158, 0.224, y + 0.114, 0.172, a.flat(black));
  a.face(-0.193, y + 0.039, 0.026, y + 0.078, 0.186, a.flat(0x0c1018));
  a.face(0.047, y + 0.041, 0.113, y + 0.073, 0.186, a.flat(display, 1));
  a.tube(0.165, y + 0.058, 0.156, 0.165, y + 0.058, 0.201, 0.031, a.flat(chrome), 0.028, 7, true);
}

export function videoConsole(a: Shape) {
  const wood = honey(a);
  a.box(-0.47, 0, -0.205, 0.47, 0.084, 0.204, a.flat(black));
  for (const y of [0.077, 0.419]) a.block(-0.554, y, -0.267, 0.554, y + 0.054, 0.267, wood);
  a.box(-0.525, 0.131, -0.25, 0.525, 0.419, -0.215, a.flat(0x563924));
  for (const x of [-0.53, -0.277, 0.237, 0.49]) a.box(x, 0.131, -0.215, x + 0.04, 0.419, 0.238, wood);
  deck(a, 0.131, 0x85d0ac);
  for (const side of [-1, 1]) for (let i = 0; i < 5; i++) {
    const x = side * (0.307 + 0.039 * i);
    a.box(x - 0.017, 0.131, 0.03, x + 0.017, 0.336, 0.187, a.flat([0xb75331, black, 0x537790, black, 0x74654f][i]));
    a.face(x - 0.01, 0.178, x + 0.01, 0.315, 0.2, a.flat(cream));
  }
  tubeTv(a, -0.386, 0.473, -0.241, 0.772, a.flat(0x475661));
}

export function stereoRack(a: Shape) {
  const wood = honey(a);
  for (const x of [-0.524, 0.282]) speaker(a, x, -0.173, 0.242, 0.721, 0.35, 0x50352a);
  for (const x of [-0.261, 0.229]) a.box(x, 0, -0.205, x + 0.032, 0.828, 0.209, wood);
  for (const y of [0.04, 0.333, 0.49, 0.647, 0.804]) a.box(-0.229, y, -0.196, 0.229, y + 0.024, 0.195, wood);
  for (let i = 0; i < 3; i++) deck(a, 0.357 + 0.157 * i, [0xef9f44, 0x5badbc, 0x8bca9a][i]);
  for (let i = 0; i < 10; i++) {
    const x = -0.214 + i * 0.043;
    a.box(x, 0.064, -0.079, x + 0.037, 0.287, 0.164, a.flat([0x405365, cream, 0x984b3d, black][i % 4]));
  }
}

export function breakfastTable(a: Shape) {
  const metal = a.flat(chrome), edge = a.flat(jade);
  a.lathe(0, 0, [[0.317, 0], [0.317, 0.031], [0.112, 0.072], [0.053, 0.114], [0.053, 0.645], [0.18, 0.699]], metal, 10);
  a.lathe(0, 0, [[0, 0.695], [0.485, 0.695], [0.496, 0.708], [0.496, 0.733], [0.484, 0.748], [0, 0.748]],
    [edge, metal, edge, metal, a.flat(cream)], 16);
  mug(a, -0.238, 0.748, 0.089, 0xbb4d34);
  const tray = a.at(0.115, 0.748, -0.148, -0.31);
  tray.box(-0.126, 0, -0.076, 0.126, 0.022, 0.076, edge);
  for (const x of [-0.073, 0.073]) tray.lathe(x, 0, [[0.033, 0.022], [0.031, 0.098], [0.021, 0.121], [0, 0.121]],
    [a.flat(x < 0 ? 0xf2eee4 : 0x524537), metal, metal], 6);
}

export function vinylChair(a: Shape) {
  const metal = a.flat(chrome), vinyl = a.tex('fabric', jade, 0.42);
  for (const x of [-0.191, 0.191]) {
    for (const z of [-0.172, 0.172]) a.tube(x, 0, z, x, 0.415, z, 0.02, metal, 0.02, 7);
    a.tube(x, 0.39, -0.172, x, 0.855, -0.257, 0.018, metal);
  }
  a.block(-0.224, 0.363, -0.21, 0.224, 0.403, 0.21, metal);
  a.cushion(-0.241, 0.396, -0.226, 0.241, 0.46, 0.235, vinyl, 0.043, 0.015);
  a.cushion(-0.246, 0.641, -0.267, 0.246, 0.899, -0.16, vinyl, 0.042, 0.012, 0.053);
  a.tube(-0.219, 0.768, -0.18, 0.219, 0.768, -0.18, 0.013, a.flat(cream));
}

export function uplighter(a: Shape) {
  const dark = a.flat(black), brass = a.flat(0xe1b160), light = a.flat(0xffe5ac, 1);
  a.lathe(0, 0, [[0.195, 0], [0.195, 0.033], [0.077, 0.074], [0.021, 0.074], [0.021, 1.526], [0.064, 1.564], [0.064, 1.618]],
    [dark, dark, brass, dark, dark, brass], 9);
  a.lathe(0, 0, [[0.052, 1.603], [0.175, 1.671], [0.229, 1.765], [0.229, 1.791], [0.205, 1.791], [0, 1.713]],
    [light, light, brass, brass, light], 12);
  a.tube(0, 1.024, 0, -0.232, 1.243, 0, 0.016, brass);
  a.tube(-0.221, 1.233, 0, -0.344, 1.15, 0, 0.042, dark, 0.104, 9, true);
  a.tube(-0.326, 1.163, 0, -0.357, 1.141, 0, 0.074, light, 0.084, 9, true);
}

export function phoneStand(a: Shape) {
  const wood = honey(a);
  for (const x of [-0.264, 0.218]) for (const z of [-0.182, 0.136]) {
    a.box(x, 0, z, x + 0.046, 0.711, z + 0.046, wood);
  }
  a.block(-0.29, 0.7, -0.21, 0.29, 0.746, 0.21, wood);
  a.box(-0.241, 0.167, -0.162, 0.241, 0.206, 0.162, wood);
  a.box(-0.237, 0.537, -0.161, 0.237, 0.7, 0.163, a.flat(0x593927));
  a.block(-0.203, 0.551, 0.157, 0.203, 0.686, 0.194, wood);
  a.tube(0, 0.618, 0.181, 0, 0.618, 0.231, 0.023, a.flat(0xdca245), 0.031, 7, true);
  // A thick phone book below the drawer and a cradle under the receiver.
  const book = a.at(0, 0.206, 0, -0.11);
  book.box(-0.156, 0, -0.117, 0.156, 0.068, 0.117, a.flat(0xf0d585), a.flat(0xe4a630));
  const set = a.at(-0.118, 0.746, 0.008, 0.18);
  set.box(-0.087, 0.021, -0.058, -0.052, 0.082, 0.086, a.flat(cream));
  phone(set, -0.095, 0, -0.1, cream);
  papers(a, 0.036, 0.746, -0.15, 0.023, -0.07);
}

/** The border and diamonds share edges so the pattern survives vertex snapping. */
export function diamondRug(a: Shape) {
  const navy = a.tex('fabric', 0x354a68, 0.5), rust = a.tex('fabric', 0xaf4734, 0.5);
  const sand = a.tex('fabric', 0xf0c685, 0.5), blue = a.tex('fabric', 0x45818b, 0.5);
  const y = 0.024;
  const rect = (x: number, z: number, h = y) => [[-x, h, -z], [-x, h, z], [x, h, z], [x, h, -z]];
  function band(outer: number[][], inner: number[][], p: typeof navy) {
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4;
      a.quad(outer[i], outer[j], inner[j], inner[i], p);
    }
  }
  band(rect(1.23, 0.81, 0), rect(1.23, 0.81), navy);
  band(rect(1.23, 0.81), rect(1.17, 0.75), rust);
  band(rect(1.17, 0.75), rect(1.14, 0.72), sand);
  band(rect(1.14, 0.72), rect(1.035, 0.615), navy);
  band(rect(1.035, 0.615), rect(0.99, 0.57), sand);
  for (const x of [-0.66, 0, 0.66]) {
    const diamond = (r: number) => [[x, y, -r], [x - 0.54 * r, y, 0], [x, y, r], [x + 0.54 * r, y, 0]];
    band(rect(0.33, 0.57).map(([u, v, w]) => [x + u, v, w]), diamond(0.51), rust);
    band(diamond(0.51), diamond(0.42), sand);
    band(diamond(0.42), diamond(0.245), x ? navy : blue);
    band(diamond(0.245), diamond(0.17), sand);
    const [p, q, r, s] = diamond(0.17);
    a.quad(p, q, r, s, x ? blue : navy);
  }
}

export const NEW_YORK = { denimSofa, recliner, ovalTable, videoConsole, stereoRack, breakfastTable, vinylChair, uplighter, phoneStand, diamondRug };
export type NewYorkKey = keyof typeof NEW_YORK;
const shapes = new Map<NewYorkKey, THREE.BufferGeometry>();

/** Use the room's world material. Only the transform belongs to this placement. */
export function newYorkPiece(key: NewYorkKey, material: THREE.Material) {
  let geometry = shapes.get(key);
  if (!geometry) {
    const m = new MeshBuilder(), a = new Shape(m, 0, 0, 0);
    a.glow = 0.82;
    NEW_YORK[key](a);
    geometry = m.build();
    shapes.set(key, geometry);
  }
  return new THREE.Mesh(geometry, material);
}
