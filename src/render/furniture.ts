import * as THREE from 'three';
import type { Carried, Load } from './people';
import { CRAFT, wetness } from '../sim/craft';
import { FURN, type FurnKind } from '../sim/data';
import { isTieredTech } from '../sim/tiers';
import { loom, studioScreen, studioTower, switchBox, tankFittings, rackFrame, stand, storageFrame, workFrame } from './equipmentFrames';
import { onStill, type Crate, type Furn } from '../sim/sim';
import { lotFrame, lotOf, type City } from '../world/city';
import { placeY } from '../world/interior';
import { twinBed, nightstand, railSofa, railChair, channelSofa, channelChair, ceramicLamp, treeLamp } from './apartmentSet';
import { denimSofa, recliner, ovalTable, videoConsole, stereoRack, breakfastTable, vinylChair, uplighter, phoneStand, diamondRug } from './newYorkSet';
import { baked } from './baked';
import { club } from './club';
import { trophies } from './trophies';
import { gaming, houseBar } from './gaming';
import { hangout } from './hangout';
import { LOAD_W, flatPack, load } from './goods';
import { MeshBuilder } from './mesh';
import * as M from './models';
import { RACK } from '../interiors/onShow';
import { Shape, type Baked } from './shape';

/** A steady stand-in for chance, so a machine looks the same every time its room is rebuilt. */
const steady = (seed: number) => () => { seed = (Math.imul(seed, 48271) + 11) >>> 0; return (seed % 65536) / 65536; };

const flatTools = new Map<string, Baked>();
/** The same tool tipped over, so that it rests on a surface. */
function lying(n: 'hammer' | 'crowbar' | 'flashlight'): Baked {
  let t = flatTools.get(n);
  if (!t) { const b = baked(n), v = b.v.slice(); let low = 0; for (let i = 0; i < v.length; i += 8) low = Math.min(low, v[i + 2]); for (let i = 0; i < v.length; i += 8) { const y = v[i + 1], z = v[i + 2], ny = v[i + 6], nz = v[i + 7]; v[i + 1] = z - low; v[i + 2] = -y; v[i + 6] = nz; v[i + 7] = -ny; } flatTools.set(n, (t = { n: b.n, v, i: b.i })); }
  return t;
}

/**
 * Furniture you buy and place. It stands with its back at z = 0 and its front toward you, w by d from FURN.
 * `growing` is how far the current batch has got, and `done` how many finished batches wait to be collected.
 */
export function furniture(a: Shape, kind: FurnKind, state: { growing: number; done: number; dry?: boolean; mold?: boolean; better?: boolean; /** Manufacturer tier for Circuit Shack / SupplyNet hardware (1 Budget, 2 Standard, 3 Pro). */ tier?: 1 | 2 | 3; /** Cartridges in a DTG printer. */ ink?: number; /** A vent hood standing over a still. */ over?: boolean; /** Leave off the parts that move, which are drawn on their own. */ bare?: boolean; /** Planter load state so empty, soiled, seeded, watered, rough, and spent beds read clearly. */ soil?: boolean; seeds?: boolean; water?: boolean; spentSoil?: boolean; roughSoil?: boolean }) {
  const { w, d, h } = FURN[kind], { growing, done } = state, tier = isTieredTech(kind) ? (state.tier ?? 2) : 2, rnd = steady(kind.length * 977 + kind.charCodeAt(0));
  const wood = a.tex('grain', tier === 1 ? 0xb89c72 : tier === 3 ? 0x5c3a22 : 0xc09468, 1);
  const steel = a.tex('steel', tier === 1 ? 0x9c9684 : tier === 3 ? 0x2a323e : 0xa8acb0, 1);
  const dark = a.flat(tier === 3 ? 0x161a22 : 0x26282c);
  const chrome = a.flat(tier === 1 ? 0xa0a29e : tier === 3 ? 0xe2b84a : 0xc4c8cc);
  const on = growing > 0, lamp = a.flat(on ? (tier === 3 ? 0x38f0d8 : tier === 1 ? 0xffa838 : 0x50ff70) : 0x803020, 1), c = w / 2;
  /** Lamps and dials on a panel's face. */
  const panel = (x: number, y: number, z: number, wide = 0.24) => {
    if (tier === 1 && wide >= 0.18) return switchBox(a, x, y, z + 0.012, wide, on, 0.018);
    a.block(x, y, z - 0.01, x + wide, y + 0.12, z + 0.015, dark, dark, 0.006); a.face(x + 0.02, y + 0.03, x + wide * 0.5, y + 0.1, z + 0.018, a.flat(on ? 0x60d0a0 : 0x2c4038, 1)); a.tube(x + wide * 0.68, y + 0.065, z + 0.01, x + wide * 0.68, y + 0.065, z + 0.03, 0.018, chrome, 0.015, 7, true); a.face(x + wide * 0.84, y + 0.05, x + wide * 0.94, y + 0.08, z + 0.018, lamp); };
  /** A hand tool lying on its side. */
  const lay = (n: 'hammer' | 'crowbar' | 'flashlight', x: number, y: number, z: number, turn: number) => a.at(x, y, z, turn).model(lying(n), 0, 0, 0, a.tex('kit'));
  const bench = (y: number, top = wood) => {
    if (tier === 1 && kind !== 'books' && kind !== 'strip') {
      loom(a, 0.15, y - 0.096, d - 0.056, w * (kind === 'computer' ? 0.46 : 0.54), 0.28);
      if (kind !== 'computer' && kind !== 'setter') switchBox(a, w - 0.39, y - 0.186, d - 0.034, 0.246, on);
    }
    if (tier !== 2) return workFrame(a, w, d, y, tier, top, true, kind === 'computer');
    M.table(a, w, d, y, top, a.tex('steel', 0x5c6268, 1), true);
    if (kind !== 'computer') a.box(0.06, 0.2, 0.08, w - 0.06, 0.23, d - 0.08, a.tex('steel', 0x80868c, 1));
  };
  const cabinetCorners = (y: number) => {
    if (tier === 2) return;
    for (const x of [0.016, w - 0.09]) {
      if (tier === 1) a.box(x, 0.01, d - 0.026, x + 0.074, y - 0.041, d + 0.018, steel);
      else a.loft([x, d - 0.152, x + 0.074, d + 0.02], 0, [x, d - 0.06, x + 0.074, d + 0.013], y, chrome);
    }
  };
  // An improved machine has a frame of new pipes behind it, with a gauge on top.
  if (state.better) { const p = a.flat(0xd09050), t = h + 0.16; for (const x of [0.05, w - 0.05]) { a.tube(x, 0, 0.03, x, t, 0.03, 0.022, p, 0.022, 6); for (const y of [h * 0.35, h * 0.8]) a.tube(x, y, 0.03, x, y + 0.05, 0.03, 0.032, chrome, 0.032, 6, true); } a.tube(0.05, t, 0.03, w - 0.05, t, 0.03, 0.022, p, 0.022, 6); M.disc(a, c, t + 0.02, 0.05, 0.07, 0, 0.085, a.flat(0xf0ece0), 9); a.tube(c, t + 0.02, 0.09, c + 0.035, t + 0.055, 0.09, 0.006, a.flat(0xc03020), 0.004, 3); }
  switch (kind) {
    case 'workbench': { // plans, a vice and a hammer on top. What has been brought in lies underneath, and the work takes shape at the back
      const y = h - 0.05; bench(y, a.tex('grain', 0xb8824e, 1)); a.quad([0.5, y + 0.004, d - 0.06], [1.05, y + 0.004, d - 0.1], [1.0, y + 0.004, 0.22], [0.45, y + 0.004, 0.26], a.flat(0x2f62a8)); for (let i = 0; i < 4; i++) a.quad([0.55, y + 0.007, 0.56 - i * 0.075], [0.93 - (i % 2) * 0.16, y + 0.007, 0.55 - i * 0.075], [0.93 - (i % 2) * 0.16, y + 0.007, 0.54 - i * 0.075], [0.55, y + 0.007, 0.55 - i * 0.075], a.flat(0xd8e8f8));
      a.block(0.1, y, d - 0.22, 0.32, y + 0.08, d - 0.02, a.flat(0x3a6a8a), undefined, 0.012); a.block(0.12, y + 0.08, d - 0.1, 0.3, y + 0.15, d - 0.05, chrome, undefined, 0.008); a.block(0.12, y + 0.08, d - 0.18, 0.3, y + 0.15, d - 0.13, chrome, undefined, 0.008); a.tube(0.21, y + 0.05, d - 0.02, 0.21, y + 0.05, d + 0.09, 0.014, chrome, 0.014, 6, true); lay('hammer', 1.2, y, 0.38, 0.5);
      if (done) { for (let i = 0; i < Math.min(done, 3) * 2; i++) a.block(0.12, 0.235 + Math.floor(i / 3) * 0.075, 0.12 + (i % 3) * 0.16, w - 0.12, 0.3 + Math.floor(i / 3) * 0.075, 0.26 + (i % 3) * 0.16, a.tex('grain', i % 2 ? 0xd8b080 : 0xc89c68, 0.6), undefined, 0.006); }
      if (done > 3) { const n = done - 3, m = a.tex('steel', 0xb0b8c0, 1); a.block(0.4, y, 0.04, 1.5, y + 0.05, 0.16, wood, undefined, 0.006); for (let i = 0; i <= n; i++) a.block(0.42 + i * 0.21, y + 0.05, 0.06, 0.47 + i * 0.21, y + 0.42, 0.14, wood, undefined, 0.006); if (n > 2) a.block(0.4, y + 0.42, 0.04, 1.5, y + 0.47, 0.16, wood, undefined, 0.006); if (n > 3) a.block(0.42, y + 0.07, 0.03, 1.0, y + 0.4, 0.05, m, undefined, 0.004); } break;
    }
    case 'corkboard': { // cork in a wooden frame, on two posts with feet. src/render/board.ts pins the photos on
      const z = 0.17, low = 0.82, post = a.tex('grain', 0x7a5234, 1); for (const x of [0.05, w - 0.11]) { a.block(x, 0.05, z - 0.03, x + 0.06, h - 0.04, z + 0.02, post, undefined, 0.006); a.block(x - 0.01, 0, 0, x + 0.07, 0.05, d, post, undefined, 0.01); } a.block(0.08, 0.3, z - 0.02, w - 0.08, 0.35, z + 0.01, post, undefined, 0.006);
      a.block(0.02, low + 0.02, z, w - 0.02, h - 0.02, z + 0.05, a.flat(0xb88956), post, 0.004); a.block(0, low, z - 0.005, w, low + 0.045, z + 0.075, post, undefined, 0.008); a.block(0, h - 0.045, z - 0.005, w, h, z + 0.075, post, undefined, 0.008); for (const x of [0, w - 0.045]) a.block(x, low, z - 0.005, x + 0.045, h, z + 0.075, post, undefined, 0.008);
      break;
    }
    case 'planter': {
      if (tier === 1) {
        loom(a, 0.078, 1.49, 0.453, 0.5, 0.245);
        switchBox(a, w - 0.375, 1.387, 0.457, 0.28, on);
        for (const x of [0.06, w - 0.06]) a.tube(x, 0.98, 0.06, x, 1.47, 0.393, 0.019, steel, 0.019, 4);
      } else if (tier === 3) {
        for (const x of [0.022, w - 0.096]) a.block(x, 0.31, 0.02, x + 0.074, 1.49, 0.154, steel);
        a.loft([0.08, 0.05, w - 0.08, 0.422], 1.51, [0.2, 0.091, w - 0.2, 0.335], 1.608, steel, chrome);
      }
      const plank = tier === 3 ? a.tex('steel', 0x202630, 1) : a.tex('grain', tier === 1 ? 0xc2aa7c : 0xb08458, 0.9);
      for (const y of [0, 0.2]) { a.block(0, y, d - 0.03, w, y + 0.195, d, plank); a.block(0, y, 0, w, y + 0.195, 0.03, plank); a.block(0, y, 0.03, 0.03, y + 0.195, d - 0.03, plank); a.block(w - 0.03, y, 0.03, w, y + 0.195, d - 0.03, plank); }
      for (const x of [0.0, w - 0.06]) a.block(x - 0.008, 0, d - 0.02, x + 0.068, 0.42, d + 0.012, tier === 3 ? chrome : a.tex('grain', 0x906a44, 0.9));
      // Interior bed floor so an empty planter visibly shows its hollow box and drainage tray.
      const tray = tier === 3 ? a.flat(0x161b22) : a.tex('grain', 0x6a4d32, 0.9);
      a.quad([0.03, 0.04, d - 0.03], [w - 0.03, 0.04, d - 0.03], [w - 0.03, 0.04, 0.03], [0.03, 0.04, 0.03], tray);
      const hasFreshSoil = !!(on || done || state.soil);
      const hasSpentSoil = !hasFreshSoil && !!state.spentSoil;
      const damp = on || done ? !state.dry : !!state.water;
      if (hasFreshSoil) {
        const col = state.roughSoil ? (damp ? 0x523c28 : 0x7a6044) : (damp ? 0x2d1f14 : 0x7a5c3e);
        const soil = a.flat(col);
        a.quad([0.03, 0.34, d - 0.03], [w - 0.03, 0.34, d - 0.03], [w - 0.03, 0.34, 0.03], [0.03, 0.34, 0.03], soil);
        for (let i = 0; i < 5; i++) a.blob(0.15 + i * 0.22, 0.33, 0.2 + rnd() * 0.3, 0.1, 0.05, 0.12, soil, i, 0.2, 5, 3);
        if (state.roughSoil) {
          const pebble = a.flat(0x8e8a80);
          for (let i = 0; i < 4; i++) a.blob(0.2 + i * 0.26, 0.35, 0.18 + ((i * 0.19) % 0.32), 0.028, 0.016, 0.024, pebble, i + 7, 0.2, 4, 3);
        }
        if (!on && !done && state.water) {
          // Subtle glistening damp patches when watered and waiting for seeds.
          const sheen = a.flat(0x20303a);
          for (const x of [0.28, 0.62, 0.92]) a.quad([x - 0.09, 0.344, d * 0.56], [x + 0.09, 0.344, d * 0.56], [x + 0.07, 0.344, d * 0.42], [x - 0.07, 0.344, d * 0.42], sheen);
        }
      } else if (hasSpentSoil) {
        // Sunken, pale depleted soil left over after harvest, with trimmed root stubs.
        const spent = a.flat(damp ? 0x5c4a38 : 0x9c866c);
        a.quad([0.03, 0.23, d - 0.03], [w - 0.03, 0.23, d - 0.03], [w - 0.03, 0.23, 0.03], [0.03, 0.23, 0.03], spent);
        for (let i = 0; i < 3; i++) a.blob(0.24 + i * 0.36, 0.225, d / 2, 0.09, 0.03, 0.09, spent, i + 3, 0.2, 5, 3);
        for (const x of [0.24, 0.6, 0.96]) a.tube(x, 0.22, d / 2, x + 0.008, 0.28, d / 2, 0.012, a.flat(0x6b563a), 0.009, 4);
      } else {
        // Empty planter box: visible dark drainage slats on the bottom.
        const slat = a.flat(0x241d16);
        for (let i = 0; i < 4; i++) a.box(0.08 + i * 0.28, 0.042, 0.08, 0.14 + i * 0.28, 0.052, d - 0.08, slat);
        if (state.water) {
          // Shallow water puddle in an unsoiled box.
          a.quad([0.06, 0.056, d - 0.06], [w - 0.06, 0.056, d - 0.06], [w - 0.06, 0.056, 0.06], [0.06, 0.056, 0.06], a.flat(0x3a6482));
        }
      }
      // Visible seeds when loaded before the batch starts growing.
      if (!on && !done && state.seeds) {
        const sy = hasFreshSoil ? 0.352 : hasSpentSoil ? 0.242 : 0.062;
        const seedMat = a.flat(0xd8c27a), podMat = a.flat(0x523c24);
        for (const x of [0.24, 0.6, 0.96]) {
          for (const [dx, dz] of [[-0.03, -0.02], [0.025, 0.015], [0, -0.03], [-0.015, 0.03]]) {
            a.blob(x + dx, sy, d / 2 + dz, 0.018, 0.012, 0.014, seedMat, 1, 0.1, 4, 3);
          }
          if (hasFreshSoil || hasSpentSoil) a.quad([x - 0.05, sy - 0.006, d / 2 + 0.05], [x + 0.05, sy - 0.006, d / 2 + 0.05], [x + 0.05, sy - 0.006, d / 2 - 0.05], [x - 0.05, sy - 0.006, d / 2 - 0.05], podMat);
        }
      }
      // The grow light, on two posts at the back.
      for (const x of [0.04, w - 0.04]) a.tube(x, 0.36, 0.06, x, 1.5, 0.06, 0.012, tier === 3 ? chrome : steel, 0.012, 5);
      a.block(0.04, 1.46, 0.04, w - 0.04, 1.52, d * 0.62, dark, undefined, 0.01); const glow = a.flat(on ? (tier === 3 ? 0x60d8ff : tier === 1 ? 0xff70a8 : 0xff2fa8) : 0x8a8478, on ? 1 : 0); a.quad([0.08, 1.458, 0.08], [w - 0.08, 1.458, 0.08], [w - 0.08, 1.458, d * 0.58], [0.08, 1.458, d * 0.58], glow);
      // Lit strips round the front and sides of the hood, so the pink shows to somebody standing over it.
      a.face(0.07, 1.472, w - 0.07, 1.508, d * 0.62 + 0.003, glow); for (const [x, out] of [[0.04, -0.003], [w - 0.04, 0.003]]) a.box(x + out - 0.002, 1.474, 0.08, x + out + 0.002, 1.506, d * 0.58, glow);
      // Seedlings, then leafy plants, then plants in flower.
      if (on || done) {
        const g = done ? 1 : growing, young = g < 0.34, bud = g >= 0.75, size = young ? 0.3 + g : 0.3 + 0.7 * g;
        for (const x of [0.24, 0.6, 0.96]) {
          const z = d / 2 + (rnd() - 0.5) * 0.12, t = 0.35 + (young ? 0.08 + g * 0.3 : 0.15 + g * 0.8);
          a.tube(x, 0.33, z, x + 0.01, t, z, 0.012, a.flat(0x5a7a34), 0.005, 4);
          for (let i = 0, n = young ? 4 : Math.round(6 + 16 * g); i < n; i++) { const q = i / n, y = (young ? 0.36 : 0.4) + Math.max(0, t - 0.42) * q; a.leaf(x, y, z, i * 2.4, (0.24 - q * 0.13) * size + 0.02, 0.09 * size + 0.01, 0.05 * size, 0.07 * size, a.flat(M.shade(young ? 0x9ac860 : 0x6a9a44, 0.7 + rnd() * 0.5))); }
          if (bud) for (let i = 0; i < 4; i++) a.blob(x + (i % 2 ? 0.05 : -0.04) * (i ? 1 : 0), t - i * 0.12, z + (i % 3 - 1) * 0.04, 0.035, 0.07, 0.035, a.flat(done ? 0xb8c86a : 0x8aa850), i, 0.2, 5, 3);
          if (state.mold) for (let i = 0; i < 5; i++) a.blob(x + (rnd() - 0.5) * 0.2, 0.4 + rnd() * Math.max(0.05, t - 0.4), z + (rnd() - 0.5) * 0.2, 0.04, 0.03, 0.04, a.flat(0xd8dcd0), i, 0.3, 5, 3);
        }
      }
      break;
    }
    case 'printer': case 'laminator': case 'cutter': {
      const t = h * 0.66, col = { printer: 0xc8c4b4, cutter: 0x8a96a0, laminator: 0xb0a4c0 }[kind], p = tier === 2 ? a.flat(col) : steel;
      if (tier === 2) { a.block(0, 0.05, 0, w, t, d, steel, steel, 0.015); a.box(0.04, 0, 0.04, w - 0.04, 0.05, d - 0.06, dark); M.cupboard(a, 0.03, 0.1, c - 0.01, t - 0.05, d, a.tex('steel', 0x989ca0, 1), true); M.cupboard(a, c + 0.01, 0.1, w - 0.03, t - 0.05, d, a.tex('steel', 0x989ca0, 1), true, true);
      } else workFrame(a, w, d, t, tier, steel, true);
      if (tier === 1) loom(a, 0.14, t - 0.105, d - 0.056, w * 0.68, 0.25);
      if (kind === 'cutter') { a.block(0.04, t, 0.06, w - 0.04, t + 0.04, d - 0.04, chrome); for (const x of [0.08, w - 0.14]) a.block(x, t + 0.04, 0.2, x + 0.06, h, 0.3, p, p, 0.01); a.block(0.08, h - 0.1, 0.18, w - 0.08, h, 0.32, p, p, 0.015); const y = t + (on ? 0.045 : 0.12); a.box(0.14, y, 0.235, w - 0.14, h - 0.1, 0.255, chrome); a.tube(w - 0.06, h - 0.05, 0.25, w + 0.02, h + (on ? 0.02 : 0.22), d - 0.1, 0.016, dark, 0.022, 7, true); panel(0.12, h - 0.11, 0.33, 0.2); a.block(0.3, t + 0.04, 0.34, 0.66, t + 0.07, 0.6, a.flat(0xdce4d8), a.flat(0x86b078), 0.004); }
      else { a.block(0.06, t, 0.05, w - 0.06, h - 0.05, d * 0.72, p, p, 0.025); for (const [y, z] of [[t + 0.06, 0.1], [t + 0.15, 0.16]]) a.tube(0.12, y, d * 0.72 + z * 0.4, w - 0.12, y, d * 0.72 + z * 0.4, 0.035, a.flat(kind === 'printer' ? 0x3a7a58 : 0xb8a060), 0.035, 9, true); a.quad([0.14, h - 0.03, 0.3], [w - 0.14, h - 0.03, 0.3], [w - 0.14, h + 0.1, 0.06], [0.14, h + 0.1, 0.06], a.flat(0xf0ece0)); a.box(0.13, h - 0.05, 0.06, w - 0.13, h - 0.02, 0.32, dark); a.quad([0.14, t + 0.03, d * 0.72 + 0.02], [0.14, t + 0.005, d - 0.02], [w - 0.14, t + 0.005, d - 0.02], [w - 0.14, t + 0.03, d * 0.72 + 0.02], chrome); panel(w - 0.36, h - 0.2, d * 0.72, 0.26); }
      for (let i = 0; i < done; i++) a.block(0.2, t + 0.012 + i * 0.05, d - 0.2, w * 0.55, t + 0.055 + i * 0.05, d - 0.03, a.flat(0xe8ecdf), a.flat(kind === 'laminator' ? 0x90b0d8 : 0x86b078), 0.004); break;
    }
    case 'mashbarrel': { // an open barrel on a pallet: foam rising while it works, and a lid on once it is ready
      if (tier === 1) {
        for (const x of [0.06, w - 0.13]) a.box(x, 0.08, 0.52, x + 0.07, 0.76, 0.68, steel);
      } else if (tier === 3) {
        a.lathe(c, c, [[0.562, 0.081], [0.562, 0.305], [0.521, 0.365]], [steel, chrome], 12);
      }
      const wood = tier === 3 ? steel : a.tex('grain', tier === 1 ? 0xc69564 : 0x9a7450, 0.6), hoop = tier === 2 ? a.flat(0x6a6e72) : chrome, x = w / 2, z = d / 2; a.box(x - 0.56, 0, z - 0.56, x + 0.56, 0.09, z + 0.56, a.tex('grain', 0x7a5a38, 0.6));
      a.lathe(x, z, [[0.44, 0.09], [0.54, 0.36], [0.56, 0.66], [0.51, 0.98], [0.47, 1.18], [0.43, 1.18], [0.43, 1.01]], wood, 14); for (const y of [0.26, 0.67, 1.08]) a.lathe(x, z, [[y === 0.67 ? 0.567 : 0.52, y], [y === 0.67 ? 0.567 : 0.5, y + 0.05]], hoop, 14);
      if (done) { a.lathe(x, z, [[0.5, 1.18], [0.5, 1.23], [0, 1.24]], wood, 14); a.box(x - 0.07, 1.23, z - 0.07, x + 0.07, 1.28, z + 0.07, hoop); }
      else { a.lathe(x, z, [[0.435, 1.02], [0, 1.03]], a.flat(on ? 0x9a7a3a : 0x2a2018), 14); if (on) for (let i = 0; i < 16; i++) { const k = i * 2.4, r = 0.05 + Math.sqrt(i) * 0.085; a.lathe(x + Math.cos(k) * r, z + Math.sin(k) * r, [[0.045 + (i % 3) * 0.015, 1.03], [0, 1.06 + (i % 3) * 0.02]], a.flat(0xe0d0a0), 6); } }
      break;
    }
    case 'oakbarrel': { // a barrel on its side in a cradle, with a tap, and filled bottles waiting once it is ready
      if (tier === 1) a.box(0.112, 0.077, 0.168, w - 0.112, 0.152, 0.249, steel);
      if (tier === 3) for (const sign of [-1, 1]) {
        const z = d / 2 + sign * 0.2;
        a.box(0.08, 0, z - 0.061, w - 0.08, 0.172, z + 0.061, steel);
        a.tube(0.113, 0.174, z, w - 0.113, 0.174, z, 0.031, chrome);
      }
      const wood = a.tex('grain', tier === 1 ? 0xb58856 : tier === 3 ? 0x593222 : 0x7a4a24, 0.6), hoop = tier === 2 ? a.flat(0x3a3c40) : chrome, y = 0.6, z = d / 2;
      for (const x of [0.16, w - 0.26]) { a.box(x, 0, 0.1, x + 0.1, 0.3, d - 0.1, a.tex('grain', 0x5a3c22, 0.6)); }
      const rows: [number, number][] = [[0.08, 0.27], [0.28, 0.33], [w / 2, 0.355], [w - 0.28, 0.33], [w - 0.08, 0.27]];
      for (let i = 1; i < rows.length; i++) a.tube(rows[i - 1][0], y, z, rows[i][0], y, z, rows[i - 1][1], wood, rows[i][1], 14);
      M.disc(a.at(0.08, 0, z, -Math.PI / 2), 0, y, 0, 0.27, 0, 0.012, wood, 14); M.disc(a.at(w - 0.08, 0, z, Math.PI / 2), 0, y, 0, 0.27, 0, 0.012, wood, 14);
      for (const [x, r] of [[0.14, 0.295], [0.34, 0.345], [w - 0.34, 0.345], [w - 0.14, 0.295]]) a.tube(x - 0.02, y, z, x + 0.02, y, z, r, hoop, r, 14);
      a.tube(w / 2, 0.42, z + 0.31, w / 2, 0.4, z + 0.42, 0.018, a.flat(0xc89058), 0.018, 6); a.box(w / 2 - 0.02, 0.42, z + 0.38, w / 2 + 0.02, 0.48, z + 0.4, hoop);
      if (on) a.face(w / 2 - 0.09, y - 0.02, w / 2 + 0.09, y + 0.09, z + 0.358, a.flat(0xf0e4c0));
      for (let i = 0; i < done; i++) M.bottle(a, 0.12 + i * 0.14, 0, d - 0.06, 0x9a4a10, 0x2a1c10);
      break;
    }
    case 'still': {
      if (tier === 1) {
        for (const x of [0.144, 0.616]) a.box(x - 0.035, 0, 0.194, x + 0.035, 0.509, 0.288, steel);
      } else if (tier === 3) {
        a.lathe(0.38, 0.4, [[0.341, 0.392], [0.369, 0.446], [0.369, 0.526], [0.319, 0.56]], [chrome, steel, chrome], 12);
      }
      const cu = tier === 2 ? a.tex('steel', 0xe0925c, 0.8) : steel, pipe = tier === 2 ? a.flat(0xc07a48) : chrome, x = 0.38, z = 0.4; a.lathe(x, z, [[0.3, 0], [0.3, 0.04], [0.27, 0.05], [0.27, 0.3], [0.31, 0.32], [0, 0.32]], a.flat(0x34302e), 10); a.face(0.24, 0.08, 0.52, 0.25, 0.672, a.flat(on ? 0xff7a28 : 0x141210, 1));
      a.lathe(x, z, [[0.28, 0.32], [0.33, 0.38], [0.34, 0.82], [0.355, 0.83], [0.355, 0.86], [0.33, 0.87], [0.25, 1.02], [0.12, 1.1], [0.1, 1.28], [0.13, 1.36], [0.09, 1.46], [0, 1.5]], cu, 14); for (let i = 0; i < 8; i++) { const k = i * 0.785; a.tube(x + Math.cos(k) * 0.355, 0.845, z + Math.sin(k) * 0.355, x + Math.cos(k) * 0.37, 0.845, z + Math.sin(k) * 0.37, 0.014, pipe, 0.01, 5, true); }
      M.disc(a, x, 0.62, z + 0.335, 0.06, 0, z + 0.35, a.flat(0xf0ece0), 9); a.tube(x, 0.62, z + 0.352, x + 0.03, 0.65, z + 0.352, 0.005, dark, 0.004, 3); a.tube(x + 0.08, 1.4, z, 0.72, 1.32, z, 0.03, pipe, 0.022, 7); a.tube(0.72, 1.32, z, 0.74, 0.98, z, 0.022, pipe, 0.02, 7); a.lathe(0.74, z, [[0.13, 0.28], [0.13, 1], [0.12, 1.01], [0, 1.0]], a.tex('grain', 0x9a7450, 0.6), 9); for (const y of [0.42, 0.86]) a.lathe(0.74, z, [[0.134, y], [0.134, y + 0.04]], a.flat(0x6a6e72), 9); a.box(0.63, 0, 0.29, 0.85, 0.28, 0.51, a.tex('brick', 0xffffff, 0.8)); a.tube(0.74, 0.34, z + 0.12, 0.74, 0.31, z + 0.21, 0.014, pipe, 0.014, 5);
      for (let i = 0; i < done; i++) a.lathe(0.12 + i * 0.22, 0.8, [[0.075, 0], [0.08, 0.2], [0.03, 0.27], [0.032, 0.31], [0, 0.31]], [a.flat(0xe8e4c8), a.flat(0xe8e4c8), a.flat(0xb89858)], 9); break;
    }
    case 'burner': {
      const shell = a.flat(tier === 1 ? 0xdccaa0 : tier === 3 ? 0x1b2029 : 0xc8c0a8);
      const faceCol = a.flat(tier === 1 ? 0xe5d6b0 : tier === 3 ? 0x2a323e : 0xd8d2bc);
      const ledCol = tier === 3 ? (on ? 0x38e8ff : 0xffc83c) : tier === 1 ? (on ? 0xff7830 : 0xa06820) : (on ? 0xffb030 : 0x40a050);
      const bays = tier === 1 ? 4 : 5;
      if (tier === 1) switchBox(a, 0.08, h - 0.197, d + 0.01, 0.31, on, 0.01);
      if (tier !== 2) {
        for (const x of [0.01, w - 0.057]) a.box(x, 0.042, d - 0.112, x + 0.047, h - 0.044, d + 0.014, tier === 1 ? steel : chrome);
      }
      a.block(0, 0.03, 0, w, h, d, shell, undefined, 0.02); a.box(0.03, 0, 0.03, w - 0.03, 0.03, d - 0.03, dark);
      if (tier === 3) { a.box(0.02, h - 0.04, 0.02, w - 0.02, h - 0.012, d + 0.009, a.flat(0x3a4350)); a.face(0.06, h - 0.034, w - 0.06, h - 0.018, d + 0.02, a.flat(0x38e8ff, 1)); }
      for (let i = 0; i < bays; i++) { const y = 0.3 + i * 0.165; M.front(a, 0.05, y, w - 0.05, y + 0.14, d, 0.012, faceCol); a.face(0.08, y + 0.07, w - 0.08, y + 0.1, d + 0.015, a.flat(tier === 3 ? 0x11151b : 0x3a3832)); a.face(w - 0.17, y + 0.025, w - 0.13, y + 0.042, d + 0.015, a.flat(ledCol, 1)); a.box(w - 0.11, y + 0.02, d + 0.01, w - 0.075, y + 0.045, d + 0.02, tier === 3 ? chrome : a.flat(0x8a8474)); if (on && i % 2 === 0) a.box(0.1, y + 0.07, d, w - 0.1, y + 0.08, d + 0.11, a.flat(0x2a2a2c), a.flat(tier === 3 ? 0x38e8ff : 0xc8b8f0)); }
      a.face(0.06, 0.08, w - 0.06, 0.26, d + 0.003, a.tex('grille', tier === 3 ? 0x222832 : 0x9a9484));
      for (let i = 0; i < done; i++) a.lathe(0.3, 0.3, [[0.07, h + i * 0.07], [0.07, h + 0.06 + i * 0.07], [0, h + 0.062 + i * 0.07]], a.flat(0xb090e0), 9); break;
    }
    case 'vaper': case 'bottler': case 'strip': case 'lab': {
      const y = 0.85; bench(y);
      if (kind === 'vaper') { a.block(0.12, y, 0.1, 0.5, y + 0.1, 0.42, steel, steel, 0.012); a.lathe(0.31, 0.26, [[0.09, y + 0.1], [0.1, y + 0.12], [0.1, y + 0.32], [0, y + 0.35]], [chrome, a.flat(on ? 0xd8b050 : 0x9ac8c0, on ? 1 : a.glow), chrome], 10); panel(0.16, y - 0.01, 0.43, 0.24); for (let i = 0; i < 5; i++) { a.block(0.58 + i * 0.05, y, 0.12, 0.61 + i * 0.05, y + 0.16, 0.16, a.flat([0x60b8b0, 0xd06a90, 0xe0c050][i % 3]), undefined, 0.006); } a.tube(0.31, y + 0.35, 0.26, 0.31, y + 0.42, 0.3, 0.01, dark, 0.006, 5); if (!a.lite) a.at(0.62, 0.24, 0.34, 0.3).model(baked('gasMask'), 0, 0, 0, a.tex('kit')); }
      if (kind === 'bottler') { a.lathe(0.32, 0.36, [[0.2, y + 0.18], [0.21, y + 0.2], [0.21, y + 0.5], [0.17, y + 0.52], [0, y + 0.53]], steel, 12); for (const k of [0.3, 1.9, 3.5, 5.1]) a.tube(0.32 + Math.cos(k) * 0.17, y, 0.36 + Math.sin(k) * 0.17, 0.32 + Math.cos(k) * 0.17, y + 0.2, 0.36 + Math.sin(k) * 0.17, 0.014, dark, 0.014, 5); a.tube(0.32, y + 0.24, 0.55, 0.32, y + 0.22, 0.66, 0.014, chrome, 0.014, 6); M.bottle(a, 0.32, y, 0.67, 0x8a5a24); a.block(0.62, y, 0.1, 0.86, y + 0.2, 0.36, a.flat(0x3a5a48), undefined, 0.015); a.tube(0.74, y + 0.2, 0.23, 0.74, y + 0.36, 0.23, 0.02, chrome, 0.02, 7); a.tube(0.74, y + 0.35, 0.23, 0.74, y + 0.44, 0.45, 0.013, dark, 0.02, 6, true); }
      if (kind === 'strip') { a.block(0.1, y, 0.1, 0.5, y + 0.14, 0.42, a.flat(0x3c3e44), undefined, 0.012); a.face(0.13, y + 0.02, 0.47, y + 0.12, 0.424, a.flat(0x18191c)); for (let i = 0; i < 3; i++) a.tube(0.16 + i * 0.08, y + 0.005, 0.58, 0.2 + i * 0.09, y + 0.01, 0.44, 0.012, a.flat([0xd04030, 0xe0b030, 0x3a70b0][i]), 0.005, 5); a.block(0.56, y, 0.24, 0.84, y + 0.012, 0.52, a.flat(0x3a7a50)); for (let i = 0; i < 5; i++) a.box(0.59 + (i % 3) * 0.08, y + 0.012, 0.28 + (i >> 1) * 0.08, 0.63 + (i % 3) * 0.08, y + 0.03, 0.32 + (i >> 1) * 0.08, dark); M.deskLamp(a, 0.62, y, 0.12, 0xc83a2a); lay('hammer', 0.98, y, 0.2, 1.2);
        // Keep the hammer on the bench. The tools underneath are decoration.
        if (!a.lite) {
          lay('crowbar', 1.0, 0.25, 0.4, 1.4);
          lay('flashlight', 0.3, 0.25, 0.3, 0.6);
        }
      }
      if (kind === 'lab') { M.lcd(a, 0.12, y, 0.14, a.tex('screen', on ? 0xffffff : 0x707070, 0, 1), 0.44); M.keyboard(a, 0.14, y, 0.4); a.block(0.66, y, 0.12, 0.86, y + 0.16, 0.34, a.flat(0x4a5a70), undefined, 0.012); panel(0.67, y + 0.03, 0.345, 0.18); a.tube(0.76, y + 0.05, 0.36, 0.8, y + 0.04, 0.6, 0.006, dark, 0.012, 5); a.block(0.62, y, 0.46, 0.9, y + 0.01, 0.72, a.flat(0x2a6a8a)); }
      const col = { vaper: [0x60b8b0, 0xd06a90], bottler: [0, 0], strip: [0x3a7a50, 0x98a898], lab: [0x303640, 0x50607a] }[kind]; for (let i = 0; i < 2 + done * 2; i++) { const x = w - 0.12 - (i % 3) * 0.12, z = d - 0.14 - Math.floor(i / 3) * 0.17; if (kind === 'bottler') M.bottle(a, x, y, z, 0x7a4a1c, 0xf0e4c0); else a.block(x - 0.045, y, z - 0.06, x + 0.045, y + (kind === 'strip' ? 0.05 : 0.1), z + 0.06, a.flat(col[i % 2]), undefined, 0.006); } break;
    }
    case 'press': { // a direct to garment printer: a flat bed that runs under a print head, with its inks on the side
      const t = 0.72, body = tier === 2 ? a.flat(0xd8d8d4) : steel, x1 = 0.82; bench(t, a.tex('steel', 0x9a9ea2, 1)); a.block(0.04, t, 0.06, x1, t + 0.1, 0.42, body, body, 0.015); for (const x of [0.04, x1 - 0.12]) a.block(x, t + 0.1, 0.1, x + 0.12, h - 0.1, 0.34, body, undefined, 0.012); a.block(0.04, h - 0.22, 0.1, x1, h - 0.06, 0.36, a.flat(0x3a3c42), a.flat(0x55585e), 0.02);
      a.block(on ? 0.46 : 0.18, h - 0.28, 0.14, on ? 0.6 : 0.32, h - 0.22, 0.34, dark, undefined, 0.006); a.block(0.2, t + 0.1, 0.12, 0.66, t + 0.13, d - 0.03, dark); a.block(0.23, t + 0.13, on ? 0.2 : 0.4, 0.63, t + 0.15, on ? 0.54 : 0.76, a.tex('fabric', on ? 0xe05a7a : 0xf0f0ec, 0.4), undefined, 0.006); panel(0.52, h - 0.19, 0.362, 0.22);
      // Four cartridges stand along the top, to be read from either side. Each is lit while it has ink in it, over a strip that turns red when they run low.
      const ink = state.ink ?? 0, y = h - 0.06; a.block(0.12, y, 0.15, 0.76, y + 0.04, 0.31, a.flat(ink > 1 ? 0x50ff70 : 0xff3020, 1), undefined, 0.006);
      for (let i = 0; i < 4; i++) { const x = 0.14 + i * 0.155; a.block(x, y + 0.04, 0.17, x + 0.125, y + 0.24, 0.29, a.flat(i < ink ? [0x30d8ff, 0xff4fa8, 0xffe838, 0xf0f0f0][i] : 0x34363a, i < ink ? 1 : 0), undefined, 0.012); a.block(x + 0.03, y + 0.24, 0.2, x + 0.095, y + 0.27, 0.26, dark, undefined, 0.006); a.block(x1 + 0.01, t + 0.16, 0.1 + i * 0.075, x1 + 0.09, t + 0.3, 0.16 + i * 0.075, a.flat(i < ink ? [0x30b8d0, 0xd04890, 0xe8d040, 0x28282c][i] : 0x6a6e72), undefined, 0.008); }
      for (let i = 0; i < 2 + done * 2; i++) a.block(0.86, t + i * 0.04, 0.45, w - 0.02, t + 0.037 + i * 0.04, d - 0.04, a.tex('fabric', i < 2 ? 0xf0f0ec : [0xe05a7a, 0x3a3a44, 0xe8c040][i % 3], 0.4), undefined, 0.014); break;
    }
    case 'jeanssew': case 'bagsew': { // an industrial sewing machine on its table: the work under the needle, cloth on the left, finished pieces on the right
      const y = 0.8, jeans = kind === 'jeanssew', cloth = a.tex('fabric', jeans ? 0x3a5a90 : 0x7a4a2c, 0.4), body = tier === 2 ? a.flat(jeans ? 0xd8d4c4 : 0x2f3a3a) : steel; bench(y, wood);
      a.block(0.36, y, 0.14, 0.94, y + 0.06, 0.4, body, undefined, 0.012); a.block(0.8, y + 0.06, 0.18, 0.94, y + 0.34, 0.36, body, undefined, 0.02); a.block(0.42, y + 0.26, 0.2, 0.94, y + 0.36, 0.34, body, undefined, 0.025); a.block(0.42, y + 0.14, 0.22, 0.52, y + 0.28, 0.32, body, undefined, 0.015); a.tube(0.47, y + (on ? 0.08 : 0.14), 0.27, 0.47, y + 0.15, 0.27, 0.008, chrome, 0.008, 5);
      M.disc(a, 0.87, y + 0.22, 0.362, 0.07, 0, 0.4, dark, 9); a.tube(0.66, y + 0.36, 0.27, 0.66, y + 0.46, 0.27, 0.03, a.flat(0xe0a030), 0.02, 7, true); if (on) a.block(0.3, y + 0.062, 0.2, 0.66, y + 0.075, d - 0.06, cloth, undefined, 0.004);
      for (let i = 0; i < 3; i++) a.block(0.04, y + i * 0.035, 0.12, 0.28, y + 0.033 + i * 0.035, 0.5, cloth, undefined, 0.01);
      for (let i = 0; i < done; i++) { const x = 0.98, top = y + i * (jeans ? 0.045 : 0.2); if (jeans) a.block(x, top, 0.3, w - 0.02, top + 0.042, d - 0.05, a.tex('fabric', 0x4a70b0, 0.4), undefined, 0.012); else { a.block(x, top, 0.36, w - 0.04, top + 0.14, 0.52, a.flat(0x9a5a34), undefined, 0.02); a.box(x + 0.07, top + 0.14, 0.43, w - 0.11, top + 0.19, 0.45, dark); } } break;
    }
    case 'bikejig': { // a steel table with the frame being welded clamped upright on it
      const y = 0.8, c = a.flat(0xd84a38); bench(y, a.tex('steel', 0x7a7e84, 1)); for (const x of [0.3, 0.95]) a.tube(x, y, 0.35, x, y + 0.32, 0.35, 0.02, dark, 0.02, 6);
      const p = [[0.3, y + 0.12], [0.52, y + 0.42], [0.92, y + 0.38], [0.6, y + 0.1]], rod = (i: number, j: number) => a.tube(p[i][0], p[i][1], 0.35, p[j][0], p[j][1], 0.35, 0.016, on ? a.flat(0xff9a50, 1) : c, 0.016, 6); rod(0, 1); rod(1, 2); if (on || done) { rod(2, 3); rod(3, 0); rod(3, 1); }
      a.block(1.12, y, 0.12, 1.42, y + 0.3, 0.42, a.flat(0x2c62a8), undefined, 0.02); panel(1.2, y + 0.18, 0.425, 0.14); a.tube(1.12, y + 0.1, 0.3, 0.66, y + 0.14, 0.42, 0.012, dark, 0.012, 5);
      for (let i = 0; i < 4; i++) a.tube(0.12, 0.2 + i * 0.05, 0.2 + (i % 2) * 0.1, w - 0.12, 0.2 + i * 0.05, 0.2 + (i % 2) * 0.1, 0.02, steel, 0.02, 6, true); for (let i = 0; i < done; i++) a.tube(0.08 + i * 0.05, y + 0.02, 0.56, 0.4 + i * 0.05, y + 0.02, 0.56, 0.014, c, 0.014, 5); break;
    }
    case 'bikestand': { // a clamp on a post holding a bicycle off the floor, with a tool tray
      a.lathe(w / 2, 0.24, [[0.24, 0], [0.24, 0.03], [0.05, 0.06], [0, 0.06]], dark, 10); a.tube(w / 2, 0.05, 0.24, w / 2, 1.35, 0.24, 0.03, a.flat(0x2c62a8), 0.03, 8); a.tube(w / 2, 1.3, 0.24, w / 2, 1.3, 0.46, 0.028, dark, 0.028, 8, true);
      if (tier !== 2) stand(a, w / 2, 0.24, tier, 0.195);
      a.block(w / 2 - 0.2, 0.92, 0.1, w / 2 + 0.2, 0.96, 0.38, a.flat(0xb03a2c), undefined, 0.01); if (on || done) M.bicycle(a.at(0.05, 0.42, 0.32), on ? 0x9aa0a8 : 0xd84a38); for (let i = 0; i < done; i++) a.block(0.05 + i * 0.36, 0, d - 0.2, 0.37 + i * 0.36, 0.3, d - 0.04, a.tex('carton', 0xf0d8b0), undefined, 0.01); break;
    }
    case 'bikerack': RACK(a, w, d, true); if (tier !== 2) storageFrame(a, kind, w, d, 1.075, tier); break;
    case 'wheelstand': if (tier !== 2) stand(a, c, c, tier, 0.172); a.lathe(c, c, [[0.2, 0], [0.2, 0.04], [0.04, 0.07], [0, 0.07]], dark, 10); a.tube(c, 0.05, c, c, 0.72, c, 0.022, chrome, 0.022, 8); for (const s of [-0.05, 0.05]) a.tube(c, 0.72, c, c + s, 1, c, 0.012, a.flat(0x2c62a8), 0.012, 6); { const W = a.at(c, 1, c, Math.PI / 2); M.disc(W, 0, 0, 0.012, 0.31, 0.27, 0.012, a.flat(0x24262a), 18); M.disc(W, 0, 0, -0.012, 0.31, 0.27, -0.012, a.flat(0x24262a), 18); for (let i = 0; i < 12; i++) { const k = i * 0.5236; W.tube(0, 0, 0, Math.cos(k) * 0.28, Math.sin(k) * 0.28, 0, 0.004, chrome, 0.004, 3); } } break;
    case 'stitchlamp': if (tier !== 2) stand(a, c, c, tier, 0.172); a.lathe(c, c, [[0.2, 0], [0.2, 0.04], [0.05, 0.07], [0, 0.07]], dark, 10); a.tube(c, 0.05, c, c, 1.15, c, 0.022, chrome, 0.022, 8); a.tube(c, 1.14, c, c + 0.08, h - 0.03, c + 0.18, 0.018, chrome, 0.018, 6, true); a.lathe(c + 0.08, c + 0.2, [[0.13, h - 0.09], [0.14, h - 0.06], [0.09, h - 0.02], [0, h]], a.flat(0x2f6a50), 12); a.lathe(c + 0.08, c + 0.2, [[0, h - 0.095], [0.12, h - 0.09]], a.flat(0xfff4c8, 1), 12); break;
    case 'crucible': {
      cabinetCorners(0.55);
      const b = a.tex('brick', 0xe0b8a0, 0.9); a.block(0, 0, 0, w, 0.55, d, b, a.tex('paving', 0xb0a8a0, 1), 0.012); a.face(0.14, 0.12, w - 0.14, 0.4, d + 0.004, dark); a.face(0.17, 0.14, w - 0.17, 0.38, d + 0.01, a.flat(on ? 0xff7020 : 0x1a1614, 1)); for (let i = 0; i < 4; i++) a.tube(0.24 + i * 0.105, 0.12, d + 0.014, 0.24 + i * 0.105, 0.4, d + 0.014, 0.01, dark, 0.01, 4);
      a.lathe(c, 0.38, [[0.16, 0.55], [0.23, 0.62], [0.26, 0.86], [0.28, 0.88], [0.25, 0.89], [0.23, 0.84], [0, 0.84]], [a.flat(0x5a5450), a.flat(0x5a5450), a.flat(0x6a625c), a.flat(0x6a625c), a.flat(0x4a4440), a.flat(on ? 0xffb030 : 0x2a2624, 1)], 12); a.block(c - 0.2, h * 0.82, 0.0, c + 0.2, h, 0.12, a.flat(0x3a3634), undefined, 0.02); a.tube(c + 0.24, 0.8, 0.44, c + 0.36, 0.98, 0.72, 0.012, chrome, 0.016, 6, true);
      for (let i = 0; i < done; i++) a.loft([0.06 + i * 0.25, d - 0.13, 0.24 + i * 0.25, d - 0.03], 0.55, [0.08 + i * 0.25, d - 0.115, 0.22 + i * 0.25, d - 0.045], 0.61, a.flat(0xf0c040, 1)); break;
    }
    case 'setter': {
      const y = 0.82; bench(y); a.block(0.05, 0.42, 0.06, 0.4, y - 0.05, d - 0.03, wood, undefined, 0.01); for (let i = 0; i < 3; i++) { M.front(a, 0.07, 0.44 + i * 0.105, 0.38, 0.535 + i * 0.105, d - 0.03, 0.014, a.tex('grain', 0xd0a478, 0.8)); a.tube(0.225, 0.49 + i * 0.105, d - 0.02, 0.225, 0.49 + i * 0.105, d + 0.01, 0.012, chrome, 0.014, 6, true); }
      M.deskLamp(a, 0.16, y, 0.14, 0x2f6a50); a.tube(0.66, y, 0.12, 0.66, y + 0.32, 0.18, 0.014, dark, 0.014, 6); a.tube(0.66, y + 0.32, 0.18, 0.66, y + 0.26, 0.4, 0.012, dark, 0.012, 6); a.lathe(0.66, 0.42, [[0.075, y + 0.23], [0.08, y + 0.25], [0.075, y + 0.27], [0, y + 0.27]], [dark, dark, a.flat(0xc8e0e8)], 10); a.block(0.5, y, 0.3, 0.84, y + 0.02, 0.6, a.tex('fabric', 0x2c3a5a, 0.4)); a.lathe(0.98, 0.22, [[0.05, y], [0.05, y + 0.12], [0.02, y + 0.13], [0.018, y + 0.17], [0, y + 0.17]], [a.flat(0x3a68a8), chrome], 8); if (on) a.lathe(0.98, 0.22, [[0.014, y + 0.17], [0.018, y + 0.2], [0, y + 0.26]], a.flat(0x70b0ff, 1), 5);
      for (let i = 0; i < 3 + done * 3; i++) { const x = 0.56 + (i % 4) * 0.075, z = 0.36 + Math.floor(i / 4) * 0.075; a.lathe(x, z, [[0.02, y + 0.02], [0.022, y + 0.03], [0.008, y + 0.03]], a.flat(0xffd860, 0.9), 6); a.lathe(x, z, [[0.012, y + 0.03], [0, y + 0.045]], a.flat(0xc8f0ff, 1), 4); } break;
    }
    case 'fan': {
      if (tier === 1) {
        switchBox(a, c - 0.1, 0.639, c + 0.051, 0.2, on);
        loom(a, c - 0.085, 0.672, c + 0.084, 0.17, 0.244);
      }
      if (tier !== 2) stand(a, c, c, tier, 0.172); a.lathe(c, c, [[0.22, 0], [0.2, 0.04], [0.035, 0.06]], dark, 10); a.tube(c, 0.04, c, c, h - 0.3, c, 0.022, steel, 0.02, 7); a.tube(c, h - 0.26, c - 0.06, c, h - 0.26, c + 0.06, 0.07, dark, 0.07, 10, true); M.disc(a, c, h - 0.26, c + 0.07, 0.26, 0.225, c + 0.1, chrome, 14); if (!state.bare) fanBlades(a, c, h - 0.26, c + 0.09); break; }
    case 'filter':
      if (tier !== 2) tankFittings(a, 'filter', c, tier);
      a.lathe(c, c, [[0.24, 0], [0.26, 0.06], [0.26, 0.86], [0.2, 0.92], [0, 0.93]], a.tex('steel', 0x8a9298, 1), 14); a.lathe(c, c, [[0.265, 0.12], [0.265, 0.78]], a.tex('grille', 0x5a5e62), 14); a.lathe(c, c, [[0.09, 0.92], [0.09, h], [0, h]], chrome, 10); a.face(c - 0.04, 0.82, c + 0.04, 0.87, c + 0.262, a.flat(0x50ff70, 1)); break;
    case 'vent':
      if (tier !== 2) {
        const x = state.over ? 0.33 : c, z = state.over ? 0.2 : 0.15;
        const y = state.over ? 1.718 : 1.502;
        if (tier === 1) a.box(x - 0.127, y - 0.038, z - 0.115, x + 0.127, y + 0.059, z + 0.115, dark);
        else a.lathe(x, z, [[0.15, y - 0.076], [0.15, y + 0.046], [0.112, y + 0.096]], [steel, chrome], 8);
      }
      if (state.over) { // the hood alone, clamped over the head of the still (whose middle is at 0.33, 0.2 here)
      a.loft([0.01, -0.12, 0.65, 0.52], 1.4, [0.22, 0.09, 0.44, 0.31], 1.72, chrome, steel); a.block(0.25, 1.72, 0.12, 0.41, 2.3, 0.28, steel, undefined, 0.01); M.disc(a, 0.33, 1.95, 0.285, 0.05, 0, 0.3, a.flat(0xf0ece0), 9); break; }
      for (const x of [0.04, w - 0.09]) a.box(x, 0, 0.04, x + 0.05, 1.2, 0.09, steel); a.loft([0, 0, w, d], 1.2, [c - 0.14, 0.04, c + 0.14, 0.26], 1.5, chrome, steel); a.block(c - 0.1, 1.5, 0.07, c + 0.1, h, 0.23, steel, undefined, 0.01); M.fan(a, c, 1.3, d - 0.02, 0.12, 0x33363c); break;
    case 'extinguisher':
      if (tier !== 2) tankFittings(a, 'extinguisher', c, tier);
      a.lathe(c, c, [[0.1, 0], [0.11, 0.03], [0.11, 0.6], [0.07, 0.7], [0.03, 0.72], [0, 0.72]], a.flat(0xc83028), 12); a.block(c - 0.03, 0.72, c - 0.03, c + 0.03, 0.8, c + 0.03, dark); a.box(c - 0.1, 0.8, c - 0.015, c + 0.05, 0.83, c + 0.015, dark); a.tube(c + 0.03, 0.76, c, c + 0.14, 0.45, c + 0.06, 0.012, dark, 0.02, 5, true); a.face(c - 0.05, 0.3, c + 0.05, 0.45, c + 0.112, a.flat(0xf0ece0)); break;
    case 'uvcheck': case 'simcheck': { bench(0.75, a.tex('steel', tier === 3 ? 0x222832 : tier === 1 ? 0xb8ad92 : 0x9a9ea2, 1)); const uv = kind === 'uvcheck'; a.block(0.1, 0.75, 0.08, w - 0.1, h, 0.3, a.flat(tier === 3 ? 0x161c26 : tier === 1 ? 0x9e9278 : uv ? 0x3a3550 : 0x2f5a58), undefined, 0.015); a.face(0.16, 0.82, w - 0.16, h - 0.06, 0.304, a.flat(tier === 3 ? 0x38e8ff : uv ? 0x9060ff : 0x60d0a0, 1)); a.block(0.14, 0.75, 0.34, w - 0.14, 0.8, d - 0.05, dark, undefined, 0.008); a.face(0.2, 0.803, w - 0.2, 0.805, d - 0.1, a.flat(0x808890)); break; }
    case 'duplicator':
      if (tier === 1) switchBox(a, 0.126, 0.475, d + 0.007, 0.32, on, 0.008);
      if (tier !== 2) {
        a.box(0.046, 0, 0.046, w - 0.046, 0.043, d - 0.046, dark);
        for (const x of [0.01, w - 0.057]) a.box(x, 0.042, d - 0.112, x + 0.047, 0.62, d + 0.014, tier === 1 ? steel : chrome);
      }
      a.block(0, 0.03, 0, w, 0.62, d, a.flat(tier === 1 ? 0xe0d0a2 : tier === 3 ? 0x1a2029 : 0xd8d2bc), undefined, 0.02); for (let i = 0; i < (tier === 1 ? 3 : 4); i++) { const y = 0.1 + i * 0.12; M.front(a, 0.05, y, w - 0.05, y + 0.1, d, 0.012, a.flat(tier === 3 ? 0x2a323e : 0xc0baa4)); a.face(w - 0.14, y + 0.03, w - 0.09, y + 0.06, d + 0.015, a.flat(tier === 3 ? 0x38e8ff : tier === 1 ? 0xffa030 : 0x40ff80, 1)); } a.lathe(c, c, [[0.08, 0.62], [0.08, 0.66], [0, 0.665]], a.flat(tier === 3 ? 0x38e8ff : 0xc8b8f0), 12); if (tier === 2) a.box(0.04, h - 0.34, 0.04, 0.08, 0.62, 0.08, dark);
      else if (tier === 3) {
        a.box(0.25, 0.62, 0.036, 0.35, 0.914, 0.11, steel);
        a.block(0.241, 0.843, 0.066, 0.359, 0.939, 0.337, steel);
        a.tube(c, 0.65, c, c, 0.86, c, 0.021, chrome);
      } break;
    case 'tester': { bench(0.75, a.tex('steel', 0x9a9ea2, 1)); a.block(0.08, 0.75, 0.1, 0.34, 0.95, 0.3, a.flat(0x3a2050), undefined, 0.015); a.face(0.12, 0.8, 0.3, 0.9, 0.304, a.flat(0xff80e8, 1)); for (let i = 0; i < 4; i++) { const x = 0.42 + i * 0.06; a.tube(x, 0.75, 0.32, x, 0.92, 0.32, 0.018, a.flat([0xc0a0ff, 0x80e0d0, 0xff80e8, 0xe8f0ff][i], 0.4), 0.018, 6); } break; }
    case 'blackout': { for (const x of [0.03, w - 0.03]) a.tube(x, 0, c * 0 + d / 2, x, h, d / 2, 0.022, steel, 0.022, 6); a.tube(0.03, h - 0.02, d / 2, w - 0.03, h - 0.02, d / 2, 0.018, steel, 0.018, 6); const n = tier === 1 ? 6 : tier === 3 ? 14 : 10, s = (w - 0.1) / n; for (let i = 0; i < n; i++) { const x = 0.05 + i * s, z = i % 2 ? 0.04 : 0; a.block(x, 0.04, d / 2 - 0.05 + z, x + s, h - 0.04, d / 2 + 0.01 + z, a.flat(tier === 1 ? (i % 2 ? 0x504535 : 0x695746) : tier === 3 ? (i % 2 ? 0x2c414b : 0x24313e) : i % 2 ? 0x17151c : 0x221f2a), undefined, 0.01); } break; }
    case 'scope': { bench(0.8, wood); a.block(c - 0.12, 0.8, 0.16, c + 0.12, 0.85, 0.44, dark, undefined, 0.01); a.tube(c, 0.85, 0.18, c, 1.08, 0.2, 0.025, chrome, 0.025, 8); a.tube(c, 1.06, 0.2, c, h, 0.38, 0.045, dark, 0.035, 10, true); a.tube(c, 1.04, 0.3, c, 0.94, 0.31, 0.03, chrome, 0.02, 8, true); a.face(c - 0.05, 0.852, c + 0.05, 0.858, 0.36, a.flat(0xfff0c0, 1)); break; }
    case 'scanner': if (tier !== 2) stand(a, c, c, tier, 0.172); a.block(0.06, 0, 0.06, w - 0.06, 0.08, d - 0.06, dark); a.tube(c, 0.08, c, c, 0.95, c, 0.03, steel, 0.03, 8); a.block(0.08, 0.95, 0.14, w - 0.08, 1.24, 0.42, a.flat(tier === 1 ? 0xd4c290 : tier === 3 ? 0x1a2029 : 0xd0a424), undefined, 0.02); a.face(0.13, 1.02, w - 0.13, 1.19, 0.424, a.flat(tier === 3 ? 0x38e8ff : tier === 1 ? 0xffa030 : 0x40e0a0, 1)); for (const x of tier === 1 ? [c] : tier === 3 ? [0.12, c, w - 0.12] : [0.14, w - 0.14]) a.tube(x, 1.24, 0.22, x, h, 0.2, 0.008, chrome, 0.006, 4); break;
    case 'books': { bench(0.76, wood); a.block(0.1, 0.76, 0.14, 0.42, 0.8, 0.52, a.flat(0x3a6a4a), a.flat(0xe8e4d0), 0.006); for (let i = 0; i < 4; i++) a.block(0.5 + i * 0.08, 0.76, 0.1, 0.56 + i * 0.08, 1.0, 0.34, a.flat([0x8a3a30, 0x30506a, 0x6a5a30, 0x3a3a44][i]), undefined, 0.006); M.deskLamp(a, 1.1, 0.76, 0.14, 0x2f6a50); a.block(0.55, 0.76, 0.48, 0.85, 0.82, 0.72, a.flat(0x34363a), undefined, 0.008); break; }
    case 'lift': { // two posts, four arms, and a car while there is one to strip
      if (tier === 3) {
        a.block(0.053, h - 0.104, d / 2 - 0.062, w - 0.053, h, d / 2 + 0.062, steel);
      } else if (tier === 1) {
        switchBox(a, w - 0.23, 1.08, d / 2 + 0.19, 0.25, on);
        loom(a, w - 0.206, 1.12, d / 2 + 0.24, 0.182, 0.48);
        for (const x of [0.09, w - 0.09]) a.tube(x, 0.03, d / 2 - 0.506, x, 0.71, d / 2, 0.048, steel, 0.048, 4);
      }
      const post = tier === 2 ? a.flat(0xd0a424) : steel, y = 0.5, m = d / 2; for (const x of [0, w - 0.18]) { a.block(x - 0.06, 0, m - 0.28, x + 0.24, 0.03, m + 0.28, dark); a.block(x, 0.03, m - 0.14, x + 0.18, h, m + 0.14, post, undefined, 0.02); a.block(x + (x ? -0.05 : 0.17), y - 0.18, m - 0.16, x + (x ? 0.01 : 0.23), y + 0.2, m + 0.16, dark); for (const z of [-0.7, 0.7]) { const X = x ? x - 0.02 : 0.2, T = x ? X - 0.36 : X + 0.36; a.tube(X, y - 0.05, m, T, y - 0.05, m + z, 0.045, a.flat(0x9a7a20), 0.035, 4, true); a.lathe(T, m + z, [[0.06, y - 0.05], [0.07, y + 0.01], [0, y + 0.01]], dark, 7); } } a.block(0.05, h - 0.06, m - 0.05, w - 0.05, h, m + 0.05, post); a.block(-0.02, 1.1, m + 0.14, 0.14, 1.3, m + 0.2, dark); a.face(0.02, 1.2, 0.06, 1.24, m + 0.204, lamp);
      // The car on it is one of the game's own, drawn with the other cars (render/indoorCars.ts).
      for (let i = 0; i < done; i++) M.tyre(a, 0.5 + (i % 3) * 0.5, Math.floor(i / 3) * 0.2, d - 0.32); break;
    }
    case 'phonewall': {
      const body = a.tex('steel', tier === 1 ? 0xb8aa88 : tier === 3 ? 0x181d25 : 0x3a3c42, 1);
      const base = a.tex('steel', tier === 1 ? 0x8e8268 : tier === 3 ? 0x12161d : 0x2a2c32, 1);
      const rail = tier === 3 ? a.flat(0x38e8ff, 0.9) : tier === 1 ? a.flat(0x9a9278) : chrome;
      a.block(0, 0, 0, w, h, d * 0.55, body, undefined, 0.015); a.block(0, 0, d * 0.5, w, 0.16, d, base, undefined, 0.012);
      if (tier === 1) {
        for (const x of [0.026, w - 0.026]) a.tube(x, 0.14, d * 0.89, x, h - 0.097, d * 0.53, 0.022, rail, 0.022, 5);
      } else if (tier === 3) {
        for (const x of [0.01, w - 0.062]) a.block(x, 0.144, d * 0.49, x + 0.052, h, d * 0.89, body, rail, 0.016, 0.133);
      }
      if (tier === 3) a.box(0.04, h - 0.03, 0.02, w - 0.04, h + 0.02, d * 0.56, a.flat(0xffc83c));
      a.quad([0.05, 0.2, d * 0.75], [w - 0.05, 0.2, d * 0.75], [w - 0.05, h - 0.06, d * 0.57], [0.05, h - 0.06, d * 0.57], a.tex('phoneGrid', on ? (tier === 3 ? 0xc8f6ff : 0xffffff) : 0x505860, 0, 1));
      for (let i = 0; i < 5; i++) { const q = i / 5, y = 0.19 + (h - 0.25) * q, z = d * (0.75 - 0.18 * q); a.box(0.03, y - 0.012, z, w - 0.03, y + 0.006, z + 0.05, rail); }
      for (let i = 0; i < 6; i++) a.tube(0.12 + i * 0.23, 0.16, d * 0.9, 0.14 + i * 0.22, 0.24, d * 0.74, 0.007, a.flat(tier === 3 ? [0x38e8ff, 0xffc83c, 0x3a4350][i % 3] : [0xd0d0d4, 0x3a70b0, 0xd04030][i % 3]), 0.007, 4);
      if (tier === 1) loom(a, 0.072, 1.695, d * 0.63, 0.69, 0.45);
      panel(w - 0.34, 0.02, d + 0.001, 0.28); break;
    }
    case 'rig': {
      const bar = a.tex('steel', tier === 1 ? 0xc4b898 : tier === 3 ? 0x1d232c : 0xc8ccd0, 1);
      const pcb = a.flat(tier === 1 ? 0x4a5e32 : tier === 3 ? 0x162634 : 0x24503a);
      const cards = tier === 1 ? 4 : 6;
      for (const x of [0.018, w - 0.018]) for (const z of [0.018, d - 0.018]) a.tube(x, 0, z, x, h, z, 0.018, bar, 0.018, 4);
      for (const y of [0.05, 0.64]) {
        a.box(0.02, y, 0.02, w - 0.02, y + 0.03, d - 0.02, bar);
        a.block(0.05, y + 0.03, 0.05, w - 0.05, y + 0.07, d - 0.05, pcb);
        for (let i = 0; i < cards; i++) {
          const x = tier === 1 ? 0.12 + i * 0.18 : 0.09 + i * 0.125;
          const cardCol = tier === 1 ? 0x5c5848 : tier === 3 ? 0x14181f : 0x2a2c32;
          const glow = tier === 1 ? [0xffa030, 0xd87020][i % 2] : tier === 3 ? [0x38e8ff, 0xffc83c, 0x40ffb0][i % 3] : [0x40e0a0, 0x50a0ff, 0xd060ff][i % 3];
          a.block(x, y + (tier === 2 ? 0.12 : 0.07), 0.08, x + 0.05, y + 0.42, d - 0.06, a.flat(cardCol), undefined, 0.008);
          a.face(x + 0.008, y + 0.15, x + 0.042, y + 0.39, d - 0.056, a.flat(glow, 1));
          a.tube(x + 0.025, y + 0.42, 0.2, x + 0.03, y + 0.5, 0.1, 0.007, dark, 0.007, 4);
        }
      }
      for (const y of [h - 0.02]) { a.tube(0, y, d - 0.018, w, y, d - 0.018, 0.018, bar, 0.018, 4); a.tube(0, y, 0.018, w, y, 0.018, 0.018, bar, 0.018, 4); }
      if (tier === 1) {
        loom(a, 0.067, 0.665, d - 0.043, 0.568, 0.364);
        loom(a, 0.203, h - 0.02, d - 0.048, 0.59, 0.39);
        a.box(0.14, h - 0.076, d - 0.109, w - 0.05, h - 0.031, d - 0.036, wood);
        switchBox(a, w - 0.337, 0.575, d - 0.041, 0.28, on);
        for (const x of [0.024, w - 0.024]) a.tube(x, 0.06, 0.02, x, 1.26, d - 0.022, 0.02, bar, 0.02, 4);
      } else if (tier === 3) {
        for (const y of [0.075, 0.665]) a.box(0.02, y, d - 0.08, w - 0.02, y + 0.101, d - 0.015, bar);
      }
      if (tier === 3) { a.box(0.02, h - 0.01, 0.02, w - 0.02, h + 0.03, d - 0.02, a.flat(0x283240)); a.face(0.06, h - 0.005, w - 0.06, h + 0.02, d - 0.016, a.flat(0x38e8ff, 1)); }
      const fanXs = tier === 3 ? [0.2, 0.45, 0.7] : [0.24, 0.66];
      for (const x of fanXs) M.fan(a, x, h - 0.14, 0.02, 0.12, tier === 3 ? 0x1a2634 : 0x33363c); break;
    }
    case 'computer': {
      bench(0.74, wood);
      const body = a.flat(tier === 1 ? 0xdfd0a4 : tier === 3 ? 0xe1e5e8 : 0xd8d0b8);
      if (tier === 3) {
        studioScreen(a, 0.046, 0.74, 0.075, 0.53, a.tex('screen', 0x78eaff, 0, 1));
        studioScreen(a.at(0.585, 0, 0.08, -0.23), 0, 0.74, 0, 0.444, a.tex('screen', 0x99deda, 0, 1));
      } else if (tier === 2) {
        M.lcd(a, 0.238, 0.74, 0.159, a.tex('screen', 0x70e0a0, 0, 1), 0.62);
      } else {
        M.tubeTv(a, w * 0.26, 0.74, 0.04, 0.52, a.tex('screen', 0xd8c860, 0, 1), 0xd4c496);
        a.block(0.079, 0.74, 0.106, 0.229, 0.966, 0.318, body);
        switchBox(a, 0.08, 0.813, 0.334, 0.198, on);
      }
      a.block(w * 0.2, 0.74, d - 0.28, w * 0.72, 0.775, d - 0.08, body, undefined, 0.008);
      for (let i = 0; i < 3; i++) a.box(w * 0.22, 0.775, d - 0.26 + i * 0.055, w * 0.7, 0.782, d - 0.23 + i * 0.055, tier === 3 ? a.flat(0x3a4350) : dark);
      a.block(w * 0.77, 0.74, d - 0.24, w * 0.85, 0.77, d - 0.12, body, undefined, 0.012);
      if (tier === 3) {
        studioTower(a, 0.629, 0, 0.134, 0.272, 0.614, 0.493);
      } else {
        a.block(w - 0.345, 0, 0.1, w - 0.114, tier === 1 ? 0.48 : 0.56, d - 0.14, body, undefined, 0.02);
        for (const y of tier === 1 ? [0.38] : [0.42, 0.48]) a.face(w - 0.31, y, w - 0.13, y + 0.025, d - 0.137, dark);
        a.face(w - 0.18, 0.3, w - 0.14, 0.34, d - 0.137, a.flat(tier === 1 ? 0xff9830 : 0x50ff70, 1));
      }
      break;
    }
    case 'drives': { // shelves of removable drives, each with a lamp
      const frame = a.tex('steel', tier === 1 ? 0xa89c7c : tier === 3 ? 0x1b2029 : 0x5c6268, 1);
      const cradle = a.flat(tier === 1 ? 0x565044 : tier === 3 ? 0x14181f : 0x2a2c32);
      const labelCol = a.flat(tier === 1 ? 0xe0d2a8 : tier === 3 ? 0x3a4554 : 0xd8d4c8);
      for (const x of [0.02, w - 0.06]) a.box(x, 0, 0.02, x + 0.04, h, d - 0.02, frame);
      const rows = tier === 1 ? 3 : 4;
      if (tier === 1) {
        loom(a, 0.092, h - 0.023, d - 0.046, 0.59, 0.263);
        switchBox(a, 0.414, h - 0.126, d - 0.04, 0.29, on);
      }
      for (let j = 0; j < rows; j++) { const y = 0.12 + j * 0.3; a.box(0.02, y - 0.03, 0.02, w - 0.02, y, d - 0.02, frame); for (let i = 0; i < 5; i++) { const x = 0.085 + i * 0.128; a.block(x, y, 0.08, x + 0.11, y + 0.21, d - 0.04, cradle, undefined, 0.008); a.face(x + 0.015, y + 0.13, x + 0.095, y + 0.18, d - 0.036, labelCol); a.face(x + 0.045, y + 0.035, x + 0.065, y + 0.055, d - 0.036, a.flat(tier === 3 ? ((i + j) % 3 ? 0x38e8ff : 0xffc83c) : tier === 1 ? 0xff9030 : ((i + j) % 4 ? 0x50ff80 : 0xffb030), 1)); } }
      a.box(0.02, h - 0.04, 0.02, w - 0.02, h, d - 0.02, frame);
      if (tier !== 2) storageFrame(a, kind, w, d, h, tier);
      if (tier === 3) a.face(0.06, h - 0.03, w - 0.06, h - 0.005, d - 0.016, a.flat(0x38e8ff, 1)); break;
    }
    case 'netrack': {
      const col = tier === 1 ? 0x8e846c : tier === 3 ? 0x161c24 : 0x2c3a48;
      if (tier === 2) M.serverRack(a, 0, w, d, h, rnd, col);
      else rackFrame(a, w, d, h, tier, col, false);
      a.box(0.05, h - 0.1, d, w - 0.05, h - 0.06, d + 0.006, a.flat(tier === 1 ? 0xffa030 : tier === 3 ? 0x38e8ff : 0x40d0ff, 1));
      if (tier === 3) a.box(0.04, h - 0.04, d, w - 0.04, h - 0.02, d + 0.006, a.flat(0xffc83c, 1));
      for (let i = 0; i < 4; i++) a.tube(0.1 + i * 0.15, h, d * 0.4, 0.14 + i * 0.13, h + 0.06, d * 0.2, 0.012, a.flat(tier === 3 ? [0x38e8ff, 0xffc83c, 0x38e8ff, 0x60ffb8][i] : [0xd04030, 0x3a70b0, 0xd0a030, 0x40a060][i]), 0.012, 4); break;
    }
    case 'node': case 'server': {
      const col = kind === 'node' ? (tier === 1 ? 0x8f8470 : tier === 3 ? 0x181c28 : 0x5a4c6c) : (tier === 1 ? 0x908874 : tier === 3 ? 0x151a22 : 0x383c42);
      if (tier === 2) M.serverRack(a, 0, w, d, h, rnd, col);
      else rackFrame(a, w, d, h, tier, col, kind === 'node');
      if (tier === 3) { a.box(0.02, 0.06, d - 0.01, 0.045, h - 0.06, d + 0.006, a.flat(0x38e8ff, 1)); a.box(w - 0.045, 0.06, d - 0.01, w - 0.02, h - 0.06, d + 0.006, a.flat(0xffc83c, 1)); }
      if (kind === 'node') { a.box(0.05, h - 0.14, d, w - 0.05, h - 0.1, d + 0.006, a.flat(tier === 1 ? 0xffa030 : tier === 3 ? 0x38e8ff : 0xb070ff, 1)); for (const y of [0.55, 1.05]) M.fan(a, w * 0.74, y, d - 0.01, 0.09, tier === 3 ? 0x1a2634 : 0x3a3048); }
      else { a.block(0.09, 1.18, d - (tier === 2 ? 0.02 : 0.085), w - 0.09, 1.52, d + 0.03, dark, undefined, 0.01); a.face(0.11, 1.2, w - 0.11, 1.5, d + 0.034, a.tex('screen', tier === 1 ? 0xffd070 : tier === 3 ? 0x38e8ff : 0xb0ffd0, 0, 1)); } break;
    }
    case 'cooler': {
      const p = a.flat(tier === 1 ? 0xdccfa6 : tier === 3 ? 0x1e2530 : 0xdce0e0);
      const slat = a.flat(tier === 1 ? 0xc2b68e : tier === 3 ? 0x8ea0b4 : 0xc4caca);
      a.block(0, 0.04, 0, w, h, d, p, undefined, 0.03); a.box(0.04, 0, 0.04, w - 0.04, 0.05, d - 0.04, dark);
      if (tier === 1) {
        loom(a, 0.116, 0.933, d, 0.531, 0.248, true);
        for (const x of [0.037, w - 0.09]) a.box(x, 0, 0.053, x + 0.053, 0.119, d + 0.017, steel);
      } else if (tier === 3) {
        for (const x of [0.03, w - 0.066]) a.block(x, 0.066, d - 0.061, x + 0.036, h - 0.062, d + 0.026, chrome);
      }
      if (tier === 3) { a.block(0.05, h, 0.05, w - 0.05, h + 0.06, d - 0.04, a.flat(0x2e3846), undefined, 0.015); a.face(0.1, h + 0.01, w - 0.1, h + 0.04, d - 0.036, a.flat(0x38e8ff, 1)); }
      a.face(0.08, 1.22, w - 0.08, h - 0.14, d + 0.003, a.flat(tier === 3 ? 0x10151c : 0x3a4044));
      for (let i = 0; i < (tier === 1 ? 4 : 6); i++) { const y = 1.25 + i * (tier === 1 ? 0.13 : 0.085); a.quad([0.09, y, d + 0.03], [w - 0.09, y, d + 0.03], [w - 0.09, y + 0.055, d + 0.005], [0.09, y + 0.055, d + 0.005], slat); }
      a.face(0.08, 0.14, w - 0.08, 0.62, d + 0.003, a.tex('grille', tier === 3 ? 0x262e3a : 0xb0b8b8)); panel(w - 0.36, 0.94, d, 0.28);
      a.face(0.1, 0.97, 0.34, 1.02, d + 0.003, a.flat(tier === 1 ? 0xc07028 : tier === 3 ? 0x38e8ff : 0x3a70a0, tier === 3 ? 1 : 0)); break;
    }
    case 'oven':
      if (tier !== 2) {
        const top = tier === 3 ? 1.125 : 1.009;
        a.block(0.025, 0.88, 0.021, w - 0.025, top, 0.152, steel);
        if (tier === 1) switchBox(a, 0.25, 0.882, 0.17, 0.3, on);
        if (tier === 3) panel(0.24, 0.958, 0.152, 0.32);
        else for (const x of [0.14, w - 0.14]) a.tube(x, 0.958, 0.136, x, 0.958, 0.179, 0.038, dark, 0.032, 6, true);
      }
      a.at(0, 0, 0.1).box(0, 0, -0.1, w, 0.9, 0, a.tex('steel', 0xd8d4c8, 1.2)); M.stove(a.at(0, 0, d - 0.62), w, tier === 1 ? 0xe6cd94 : tier === 3 ? 0x343b44 : 0xe4e0d4, on); if (done) { a.block(0.14, 0.92, 0.3, w - 0.14, 0.935, 0.72, a.flat(0x6a6e72)); for (let i = 0; i < 12; i++) a.block(0.17 + (i % 4) * 0.12, 0.935, 0.33 + Math.floor(i / 4) * 0.12, 0.27 + (i % 4) * 0.12, 0.985, 0.43 + Math.floor(i / 4) * 0.12, a.flat(0x7a4826), undefined, 0.012); } else M.pot(a, w * 0.27, 0.92, 0.35, 0xb0b4b8); break;
    case 'dryer': { // two posts, three rails with bunches hanging head down, and jars on the board below
      if (tier === 1) {
        for (const x of [0.03, w - 0.03]) a.tube(x, 0.04, 0.06, x, 0.72, d / 2, 0.021, wood, 0.021, 4);
      } else if (tier === 3) {
        a.block(0.01, h - 0.075, 0.04, w - 0.01, h, d - 0.04, steel);
        for (const x of [0.05, w - 0.228]) a.box(x, h - 0.101, 0.11, x + 0.178, h - 0.06, d - 0.11, chrome);
      }
      for (const x of [0.03, w - 0.03]) { a.block(x - 0.03, 0, 0.02, x + 0.03, 0.05, d - 0.02, wood, wood, 0.01); a.block(x - 0.025, 0.05, d / 2 - 0.025, x + 0.025, h, d / 2 + 0.025, wood, wood, 0.008); }
      a.block(0.06, 0.26, 0.06, w - 0.06, 0.29, d - 0.06, wood, wood, 0.008); const leaf = a.tex('leaves', growing > 0.5 ? 0xc8c890 : 0xdcecb8, 0.25);
      for (const y of [h - 0.04, 1.14]) { a.tube(0.04, y, d / 2, w - 0.04, y, d / 2, 0.012, chrome, 0.012, 5); if (on) for (let i = 0; i < 6; i++) { const x = 0.16 + i * 0.176, s = 0.05 - growing * 0.012; a.tube(x, y, d / 2, x, y - 0.08, d / 2, 0.005, dark, 0.005, 3); const low = y - 0.36 + rnd() * 0.05; a.lathe(x, d / 2, [[0, low], [s, low + 0.07], [s * 0.7, low + 0.17], [0.012, y - 0.07]], leaf, 7); for (let k = 0; k < 4; k++) a.leaf(x, low + 0.07 + k * 0.05, d / 2, k * 2.4 + i, 0.1 - growing * 0.03, 0.05, -0.02, 0.06, leaf); } }
      for (let i = 0; i < Math.min(8, done * 4); i++) { const x = 0.17 + (i % 4) * 0.28, z = 0.2 + Math.floor(i / 4) * 0.2; a.lathe(x, z, [[0.06, 0.29], [0.062, 0.42], [0.05, 0.44], [0.054, 0.44], [0.054, 0.47], [0, 0.472]], [a.flat(0x6f9a48), a.flat(0xc0d0b8), chrome, chrome, chrome], 8); } break;
    }
    case 'bagger': { // a steel table: buds in a tray, a heat sealer, and filled bags lining up
      if (tier === 1) {
        switchBox(a, 0.116, h - 0.33, d - 0.041, 0.26, on);
        loom(a, 0.292, h - 0.243, d - 0.058, 0.673, 0.34);
      }
      const y = h - 0.1, legs = a.tex('steel', 0x5c6268, 1); if (tier === 2) M.table(a, w, d, y - 0.04, legs, legs, true); else workFrame(a, w, d, y - 0.04, tier, wood, false); a.block(0.02, y - 0.04, 0.02, w - 0.02, y, d - 0.02, legs, legs, 0.01);
      a.block(0.08, y, 0.12, 0.44, y + 0.04, 0.5, a.flat(0x2a2c30), undefined, 0.01); if (on) a.cushion(0.11, y + 0.03, 0.15, 0.41, y + 0.13 - growing * 0.06, 0.47, a.tex('leaves', 0xdcecb8, 0.25), 0.06, 0.03);
      a.block(0.54, y, 0.16, 0.86, y + 0.06, 0.32, a.flat(0xc04838), undefined, 0.012); a.block(0.56, y + 0.07, 0.18, 0.84, y + 0.1, 0.24, chrome, undefined, 0.006); // the sealer
      for (let i = 0; i < Math.min(12, done * 4 + (on ? Math.floor(growing * 4) : 0)); i++) { const x = 0.52 + (i % 4) * 0.15, z = d - 0.2 - Math.floor(i / 4) * 0.11; a.block(x, y, z - 0.04, x + 0.11, y + 0.035, z + 0.04, a.tex('leaves', 0xdcecb8, 0.25), undefined, 0.012); a.box(x + 0.085, y, z - 0.042, x + 0.1, y + 0.038, z + 0.042, a.flat(0x50d070)); } break;
    }
    case 'cutting': { // a butcher's block on steel legs: Brick waiting on the left, a cleaver in the middle, a tray of chips on the right
      const y = h - 0.1, block = a.tex('grain', 0xd0a878, 0.7), brick = a.flat(0xe8402a, 0.35), steelDark = a.tex('steel', 0x5c6268, 1);
      if (tier === 2) M.table(a, w, d, y - 0.06, steelDark, steelDark, true); else workFrame(a, w, d, y - 0.06, tier, wood, false); a.block(0.02, y - 0.06, 0.02, w - 0.02, y + 0.02, d - 0.02, block, block, 0.012); const top = y + 0.02;
      if (on) for (let i = 0; i < 3; i++) a.block(0.08, top + i * 0.065, 0.1 + i * 0.02, 0.32, top + 0.06 + i * 0.065, 0.42 + i * 0.02, brick, undefined, 0.01);
      // The Brick under the blade comes apart as the batch goes on.
      if (on) for (let i = 0; i < 5; i++) { const x = 0.44 + i * (0.052 + 0.012 * growing); a.block(x, top, d - 0.38, x + 0.05, top + 0.05, d - 0.14, brick, undefined, 0.006); }
      a.quad([0.44, top + 0.004, d - 0.1], [0.78, top + 0.004, d - 0.1], [0.78, top + 0.004, 0.2], [0.44, top + 0.004, 0.2], a.flat(0x8a6a48));
      a.block(0.5, top + 0.004, 0.08, 0.76, top + 0.018, 0.17, chrome, undefined, 0.004); a.block(0.76, top, 0.11, 0.92, top + 0.034, 0.15, dark, undefined, 0.008); // the cleaver, lying flat
      const tray = a.tex('steel', 0xb0b8c0, 1); a.block(w - 0.36, top, d - 0.46, w - 0.06, top + 0.015, d - 0.08, tray); for (const z of [d - 0.46, d - 0.095]) a.block(w - 0.36, top, z, w - 0.06, top + 0.05, z + 0.015, tray);
      for (let i = 0; i < Math.min(24, done * 12); i++) { const x = w - 0.33 + (i % 4) * 0.062 + rnd() * 0.012, z = d - 0.43 + (Math.floor(i / 4) % 3) * 0.1 + rnd() * 0.02; a.block(x, top + 0.015 + Math.floor(i / 12) * 0.03, z, x + 0.04, top + 0.045 + Math.floor(i / 12) * 0.03, z + 0.045, a.flat(i % 3 ? 0xe8402a : 0xff6a48, 0.35), undefined, 0.005); }
      if (on) for (let i = 0; i < 6; i++) { const x = 0.38 + rnd() * 0.4, z = 0.3 + rnd() * 0.3; a.block(x, top, z, x + 0.014, top + 0.008, z + 0.014, brick); }
      break;
    }
    case 'trap': { // a chilled glass tank on a steel stand, crystals growing down strings from rods across it
      if (tier === 1) loom(a, 0.448, 0.53, d, 0.399, 0.326, true);
      cabinetCorners(0.62);
      a.block(0, 0, 0, w, 0.62, d, tier === 2 ? a.tex('steel', 0x4a4c60, 1) : steel, steel, 0.015); panel(0.1, 0.34, d, 0.3);
      const rim = a.flat(0x9aa4b0, 0.3), brine = a.flat(on ? 0x58c0e0 : 0x3a6878, on ? 0.45 : 0.15); a.box(0.05, 0.62, 0.05, w - 0.05, 0.86, d - 0.05, brine);
      for (const x of [0.04, w - 0.04]) for (const z of [0.04, d - 0.04]) a.tube(x, 0.62, z, x, 1.28, z, 0.016, chrome, 0.016, 5); for (const z of [0.04, d - 0.04]) { a.tube(0.04, 1.28, z, w - 0.04, 1.28, z, 0.014, rim, 0.014, 5); a.tube(0.04, 0.98, z, w - 0.04, 0.98, z, 0.006, brine, 0.006, 4); }
      const f = Math.max(growing, done ? 1 : 0); for (let i = 0; i < 5; i++) { const x = 0.16 + i * 0.17; a.tube(x, 1.3, 0.04, x, 1.3, d - 0.04, 0.01, wood, 0.01, 5); a.tube(x, 1.3, d / 2, x, 0.94, d / 2, 0.003, dark, 0.003, 3); if (!f) continue; const r = (0.018 + f * 0.045) * (1 - (i % 3) * 0.14), p = a.flat([0xff80e8, 0xd860d8, 0xffa8f0][i % 3], done ? 0.8 : 0.35); a.lathe(x, d / 2, [[0, 0.98 - r * 2], [r, 0.98 - r * 0.6], [r * 0.7, 0.98 + r * 0.5], [0, 0.98 + r]], p, 6); a.lathe(x + r * 0.6, d / 2 + r * 0.5, [[0, 0.98 - r * 1.2], [r * 0.5, 0.98 - r * 0.3], [0, 0.98 + r * 0.4]], p, 5); }
      a.tube(w - 0.1, 0.62, 0.02, w - 0.1, h, 0.02, 0.022, dark, 0.022, 6, true); a.box(w - 0.22, h - 0.12, 0, w - 0.02, h, 0.14, a.flat(0xd8d8dc)); a.face(w - 0.19, h - 0.08, w - 0.05, h - 0.04, 0.142, a.flat(on ? 0x60c8ff : 0x284060, 1)); break;
    }
    case 'dome': { // a bench press that mills crystal into cartridges, with inhalers standing beside it
      if (tier === 1) loom(a, 0.4, 0.59, d, 0.361, 0.454, true);
      cabinetCorners(0.74);
      a.block(0, 0, 0, w, 0.74, d, tier === 2 ? a.tex('steel', 0x6a5a90, 1) : steel, steel, 0.015); panel(0.08, 0.4, d, 0.3);
      for (const x of [0.1, 0.44]) a.tube(x, 0.74, 0.22, x, h - 0.12, 0.22, 0.025, chrome, 0.025, 7); a.block(0.06, h - 0.16, 0.12, 0.48, h, 0.34, a.flat(0x9a4a78), undefined, 0.02);
      const low = on ? 0.98 : 1.14; a.tube(0.27, low, 0.24, 0.27, h - 0.16, 0.24, 0.035, chrome, 0.035, 8); a.lathe(0.27, 0.24, [[0.07, low - 0.07], [0.07, low], [0, low + 0.01]], dark, 10); a.lathe(0.27, 0.24, [[0.12, 0.74], [0.12, 0.79], [0.09, 0.8], [0, 0.8]], steel, 12);
      a.lathe(0.69, 0.25, [[0.07, 0.74], [0.12, 0.98], [0.125, 1], [0, 1]], a.flat(0xb8c8e0, 0.35), 10); if (on) for (let i = 0; i < 4; i++) a.blob(0.64 + (i % 2) * 0.09, 1.02, 0.21 + (i >> 1) * 0.07, 0.04, 0.035, 0.04, a.flat(0xff80e8, 0.7), i, 0.3, 5, 3);
      for (let i = 0; i < Math.min(8, done * 4); i++) { const x = 0.12 + (i % 4) * 0.2, z = 0.52 + (i >> 2) * 0.2; a.block(x, 0.74, z, x + 0.055, 0.9, z + 0.06, a.flat(0xc8ccd4), undefined, 0.012); a.box(x + 0.008, 0.78, z + 0.06, x + 0.047, 0.86, z + 0.064, a.flat(0xff80e8, 0.6)); a.block(x, 0.74, z + 0.02, x + 0.055, 0.785, z + 0.12, a.flat(0x8c98a8), undefined, 0.01); } break;
    }
    case 'pump':
      if (tier === 1) switchBox(a, c - 0.116, 0.737, c + 0.136, 0.232, on);
      if (tier !== 2) tankFittings(a, 'pump', c, tier);
      { const t = tier === 2 ? a.flat(0x2f6ea0) : steel; a.lathe(c, c, [[0.24, 0], [0.25, 0.03], [0.25, 0.34], [0.262, 0.35], [0.262, 0.38], [0.25, 0.39], [0.25, 0.68], [0.22, 0.72], [0, 0.72]], t, 12); a.block(c - 0.12, 0.72, c - 0.1, c + 0.12, 0.88, c + 0.1, dark, dark, 0.02); a.tube(c - 0.06, 0.88, c, c - 0.06, h, c, 0.02, chrome, 0.02, 6, true); a.face(c + 0.02, 0.78, c + 0.09, 0.83, c + 0.104, a.flat(0x50ff70, 1)); a.tube(c + 0.1, 0.8, c, w, 0.62, c + 0.1, 0.018, dark, 0.018, 5); a.tube(w, 0.62, c + 0.1, w - 0.02, 0.02, d, 0.018, dark, 0.018, 5); break; }
    case 'shelf': {
      M.shelving(a, w, d, h, 4, tier === 1 ? 0x9c8e72 : tier === 3 ? 0x202630 : 0x7a8088);
      if (tier !== 2) storageFrame(a, kind, w, d, h, tier);
      const slot = (i: number) => [0.08 + (i % 3) * 0.5, [0.7, 1.27, 0.12][Math.floor(i / 3)]] as const;
      for (let i = 0; i < Math.min(9, done); i++) { const [x, y] = slot(i), q = i % 4; if (q === 3) { a.block(x, y, 0.1, x + 0.4, y + 0.26, 0.5, a.flat(0x3a5a88), a.flat(0x2a4468), 0.02); a.box(x - 0.01, y + 0.26, 0.09, x + 0.41, y + 0.29, 0.51, a.flat(0xc8ccd0)); } else M.carton(a, x, y, 0.08, x + 0.36 + q * 0.03, y + 0.26 + q * 0.04, 0.5, [0xffffff, 0xf0dcc0, 0xe8d0b0][q], q === 1); }
      break;
    }
    case 'bed': M.bed(a, w, d, a.tex('grain', 0x9a6c48, 1), 0xf0ece0, 0x5a6a88, 0.95); break;
    case 'twinbed': twinBed(a.at(w / 2, 0, d / 2)); break;
    case 'nightstand': nightstand(a.at(w / 2, 0, d / 2)); break;
    case 'table': M.table(a, w, d, h, a.tex('grain', 0xc89468, 1.1)); break;
    case 'sofa': M.sofa(a, w, d, 0x8a4a3a, { throws: [0xd8a050] }); break;
    case 'railsofa': railSofa(a.at(w / 2, 0, d / 2)); break;
    case 'railchair': railChair(a.at(w / 2, 0, d / 2)); break;
    case 'chsofa': channelSofa(a.at(w / 2, 0, d / 2)); break;
    case 'chchair': channelChair(a.at(w / 2, 0, d / 2)); break;
    case 'lamp': { const s = a.flat(0xb8bcc4), r = 0.15; a.lathe(r, r, [[0.13, 0], [0.13, 0.02], [0.06, 0.16], [0.11, 0.36]], s, 12); a.lathe(r, r, [[0.11, 0.36], [0.115, 0.5], [0.065, 1.04]], a.flat(0x7a2ab0, 1), 12); a.lathe(r, r, [[0.065, 1.04], [0.045, h], [0, h]], s, 12); for (const [y, q, e] of [[0.46, 0.121, 0], [0.62, 0.1, 1], [0.78, 0.09, 0], [0.9, 0.072, 1]]) a.blob(r + (e ? 0.018 : -0.014), y, r + 0.012, q * 0.88, q * (e ? 0.7 : 0.95), q * 0.96, a.flat(e ? 0xff9a50 : 0xff5a6a, 1), y * 9, 0.08, 8, 5); break; }
    case 'cerlamp': ceramicLamp(a.at(w / 2, 0, d / 2)); break;
    case 'treelamp': treeLamp(a.at(w / 2, 0, d / 2)); break;
    case 'denimsofa': denimSofa(a.at(w / 2, 0, d / 2)); break;
    case 'recliner': recliner(a.at(w / 2, 0, d / 2)); break;
    case 'ovaltable': ovalTable(a.at(w / 2, 0, d / 2)); break;
    case 'vidconsole': videoConsole(a.at(w / 2, 0, d / 2)); break;
    case 'stereorack': stereoRack(a.at(w / 2, 0, d / 2)); break;
    case 'bftable': breakfastTable(a.at(w / 2, 0, d / 2)); break;
    case 'vinylchair': vinylChair(a.at(w / 2, 0, d / 2)); break;
    case 'uplighter': uplighter(a.at(w / 2, 0, d / 2)); break;
    case 'phonestand': phoneStand(a.at(w / 2, 0, d / 2)); break;
    case 'diamondrug': diamondRug(a.at(w / 2, 0, d / 2)); break;
    case 'safe': {
      if (tier === 1) {
        for (const y of [0.311, 0.797]) a.box(0.023, y, d - 0.036, 0.218, y + 0.053, d + 0.027, dark);
      } else if (tier === 3) {
        a.box(0.186, 0.234, d - 0.018, w - 0.186, 0.432, d + 0.019, dark);
        for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) {
          const x = 0.217 + i * 0.056, y = 0.275 + j * 0.065;
          a.face(x, y, x + 0.034, y + 0.038, d + 0.032, chrome);
        }
        a.face(0.411, 0.302, 0.564, 0.371, d + 0.032, a.flat(0x36c6d8, 1));
      }
      const body = a.tex('steel', tier === 1 ? 0x8e8878 : tier === 3 ? 0x181e26 : 0x4a5058, 1), trim = a.flat(tier === 3 ? 0xe2b84a : 0x2a2e34); for (const x of [0.06, w - 0.14]) for (const z of [0.06, d - 0.14]) a.box(x, 0, z, x + 0.08, 0.06, z + 0.08, trim); a.block(0, 0.06, 0, w, h, d, body, undefined, 0.03); a.face(0.07, 0.14, w - 0.07, h - 0.08, d + 0.003, a.tex('steel', tier === 1 ? 0xa49e8e : tier === 3 ? 0x242c38 : 0x6a727c, 1)); M.disc(a, w * 0.42, h * 0.58, d + 0.012, 0.11, 0.03, d + 0.02, chrome, 14); M.disc(a, w * 0.42, h * 0.58, d + 0.022, 0.03, 0, d + 0.03, dark, 10); a.box(w * 0.66, h * 0.52, d, w * 0.72, h * 0.66, d + 0.05, chrome); for (const y of [0.24, h - 0.2]) a.box(0.08, y, d, 0.12, y + 0.09, d + 0.02, trim); if (tier === 3) a.face(w - 0.22, h - 0.16, w - 0.12, h - 0.12, d + 0.006, a.flat(0x38e8ff, 1)); break; }
    case 'tv': a.block(0, 0.05, 0.06, w, 0.4, d, a.tex('grain', 0x7a5438, 1), undefined, 0.012); for (const x of [0.05, w - 0.05]) for (const z of [0.12, d - 0.06]) a.tube(x, 0, z, x, 0.06, z, 0.018, dark, 0.022, 6); a.face(0.05, 0.1, w - 0.05, 0.34, d + 0.003, dark); a.block(0.1, 0.12, d - 0.12, 0.48, 0.2, d + 0.012, a.flat(0x34363a), undefined, 0.008); a.face(0.32, 0.145, 0.42, 0.17, d + 0.016, a.flat(0x50e0c0, 1)); M.tubeTv(a, 0.08, 0.4, 0.1, 0.74, a.tex('screen', 0x9ad0f0, 0, 1)); for (const s of [-1, 1]) a.tube(c, 0.96, 0.3, c + s * 0.2, 1.3, 0.24, 0.006, chrome, 0.004, 4); break;
    // A reader flat on the wall behind it, with its wire run up from the floor.
    case 'fobdoor': { const x = w / 2;
      if (tier === 1) a.box(x - 0.103, h - 0.296, 0.02, x + 0.103, h - 0.236, 0.107, steel);
      if (tier === 3) for (const side of [-1, 1]) a.block(x + side * 0.11 - 0.023, h - 0.273, 0.024, x + side * 0.11 + 0.023, h - 0.031, 0.094, chrome);
      a.box(x - 0.012, 0, 0, x + 0.012, h - 0.3, 0.018, steel); a.block(x - 0.12, h - 0.3, 0, x + 0.12, h, 0.055, a.flat(tier === 1 ? 0xc8b88c : tier === 3 ? 0x141820 : 0x2a2e34), undefined, 0.012); a.face(x - 0.075, h - 0.2, x + 0.075, h - 0.08, 0.057, a.flat(tier === 3 ? 0x243040 : 0x565c66)); a.face(x - 0.022, h - 0.055, x + 0.022, h - 0.03, 0.058, a.flat(tier === 3 ? 0x38e8ff : tier === 1 ? 0xffa030 : 0x50e080, 1)); break; }
    case 'camera': { if (tier !== 2) stand(a, 0.15, 0.15, tier, 0.104); const k = 0.15, s = a.flat(tier === 1 ? 0xdccca0 : tier === 3 ? 0x1a2029 : 0xd8d8dc); a.lathe(k, k, [[0.14, 0], [0.13, 0.025], [0.025, 0.04]], dark, 10); a.tube(k, 0.03, k, k, h - 0.24, k, 0.022, steel, 0.018, 7); a.lathe(k, k, [[0.045, h - 0.25], [0.05, h - 0.2], [0, h - 0.19]], dark, 8); a.block(k - 0.06, h - 0.19, 0, k + 0.06, h - 0.06, 0.3, s, undefined, 0.02); if (tier === 3) a.loft([0.042, 0.012, 0.258, 0.332], h - 0.07, [0.087, 0.04, 0.213, 0.25], h - 0.013, s); else a.box(k - 0.07, h - 0.06, 0, k + 0.07, h - 0.045, 0.34, s); M.disc(a, k, h - 0.125, 0.302, 0.05, 0.036, 0.315, dark, 10); M.disc(a, k, h - 0.125, 0.306, 0.036, 0, 0.314, a.flat(tier === 3 ? 0x38e8ff : 0x284060, tier === 3 ? 0.8 : 0), 10); a.face(k + 0.03, h - 0.085, k + 0.045, h - 0.07, 0.306, a.flat(tier === 3 ? 0x38e8ff : 0xff3030, 1)); break; }
    case 'cardtable': case 'slots': case 'blackjack': case 'roulette': case 'dicetable': case 'bookdesk': gaming(a, kind, tier); break;
    case 'housebar': houseBar(a, tier); break;
    case 'pooltable': case 'punchbag': case 'arcade': case 'gamedesk': hangout(a, kind, tier); break;
    case 'clubbar': case 'booth': case 'dancefloor': case 'jukebox': case 'decks': case 'stage': club(a, kind, done, tier); break;
    case 'armchair': case 'hatstand': case 'chess': case 'goldphone': case 'photos': case 'framedbat': case 'guncase': case 'rug': case 'modelship': case 'engine': case 'strongdoor': case 'neonsign': case 'bigwheel': case 'citykey': case 'beertap': case 'bust': case 'fishtank': case 'grandclock': case 'statue': trophies(a, kind); break;
  }
}

/** The turning part of a circulation fan, round a hub at this point. */
function fanBlades(a: Shape, x: number, y: number, z: number) {
  const blade = a.flat(0x6a8aa0), hub = a.flat(0x34363a);
  for (let i = 0; i < 3; i++) { const k = i * 2.094 + 0.4; a.tube(x, y, z - 0.01, x + Math.cos(k) * 0.2, y + Math.sin(k) * 0.2, z, 0.03, blade, 0.07, 5, true); }
  M.disc(a, x, y, z + 0.015, 0.05, 0, z + 0.02, hub, 9);
}
/** Radians a second: quick, but slow enough for the eye to follow three blades. */
const FAN_SPIN = 11;

/** Placed furniture as one mesh, rebuilt only when a room changes. Parts that move are meshes of their own inside it. */
export class RoomView {
  readonly mesh: THREE.Mesh; private key = '';
  private fans: { mesh: THREE.Mesh; lot: number; base: THREE.Matrix4 }[] = []; private turn = 0; private R = new THREE.Matrix4();
  constructor(private mat: THREE.Material) { this.mesh = new THREE.Mesh(new THREE.BufferGeometry(), mat); this.mesh.frustumCulled = false; }
  update(city: City, list: Furn[], stored: (lot: number) => number, built: (lot: number) => number = () => 0, /** A piece drawn on its own that is over a still. */ over?: Furn) {
    // A batch is redrawn in tenths, which is often enough to see a plant grow.
    const grown = (f: Furn) => (f.left ? Math.max(0.05, Math.floor((1 - f.left / FURN[f.kind].recipe!.hours) * 10) / 10) : 0), kept = (f: Furn) => (f.kind === 'workbench' ? built(f.lot) : FURN[f.kind].stores ? Math.ceil(stored(f.lot) / 7) : f.done);
    const dry = (f: Furn) => f.kind === 'planter' && wetness(f) < CRAFT.thirsty;
    const pLoad = (f: Furn) => (f.kind === 'planter' ? `${f.load.soil ? 1 : 0}${f.load.seeds ? 1 : 0}${f.load.water ? 1 : 0}${f.spentSoil ? 1 : 0}${f.roughSoil ? 1 : 0}` : '');
    const key = list.map(f => `${f.id},${f.u.toFixed(2)},${f.v.toFixed(2)},${f.rot},${grown(f)},${kept(f)},${dry(f)},${!!f.mold},${!!f.better},${f.tier ?? 2},${f.load.dtgink ?? 0},${onStill(list, f) || over?.id === f.id},${pLoad(f)}`).join('|');
    if (key === this.key) return;
    this.key = key;
    const m = new MeshBuilder();
    for (const fan of this.fans) { fan.mesh.geometry.dispose(); this.mesh.remove(fan.mesh); }
    this.fans = [];
    for (const f of list) {
      const fr = lotFrame(city.lots[lotOf(f.lot)]), y = placeY(city, f.lot) + 0.02, { w, d } = FURN[f.kind];
      // Pieces are drawn from their back left corner, and face away from the back of the room until they are turned.
      const at = (u: number, v: number) => { for (let i = 0; i < f.rot; i++) [u, v] = [-v, u]; return fr.at(f.u + u, f.v + v); }, [ox, oz] = at(-w / 2, d / 2), [xx, xz] = at(1 - w / 2, d / 2), [zx, zz] = at(-w / 2, d / 2 - 1);
      furniture(new Shape(m, ox, y, oz, xx - ox, xz - oz, zx - ox, zz - oz, 0.95, list.length > 60), f.kind, { growing: grown(f), done: kept(f), dry: dry(f), mold: f.mold, better: f.better, tier: f.tier, ink: f.load.dtgink, over: onStill(list, f) || over?.id === f.id, bare: f.kind === 'fan', soil: (f.load.soil ?? 0) > 0, seeds: (f.load.seeds ?? 0) > 0, water: (f.load.water ?? 0) > 0, spentSoil: !!f.spentSoil, roughSoil: !!f.roughSoil });
      if (f.kind === 'fan') this.addFan(f.lot, ox, y, oz, xx - ox, xz - oz, zx - ox, zz - oz);
    }
    this.mesh.geometry.dispose(); this.mesh.geometry = m.build();
  }
  private addFan(lot: number, ox: number, y: number, oz: number, xx: number, xz: number, zx: number, zz: number) {
    const m = new MeshBuilder(); fanBlades(new Shape(m, 0, 0, 0, 1, 0, 0, 1, 0.95), 0, 0, 0);
    const { w, h } = FURN.fan, u = w / 2, v = w / 2 + 0.09, mesh = new THREE.Mesh(m.build(), this.mat);
    const base = new THREE.Matrix4().makeBasis(new THREE.Vector3(xx, 0, xz), new THREE.Vector3(0, 1, 0), new THREE.Vector3(zx, 0, zz)).setPosition(ox + u * xx + v * zx, y + h - 0.26, oz + u * xz + v * zz);
    mesh.matrixAutoUpdate = false; mesh.matrix.copy(base); mesh.frustumCulled = false; this.mesh.add(mesh); this.fans.push({ mesh, lot, base });
  }
  /** Turns whatever is turning. `off` says where the power is cut. */
  spin(dt: number, off: (lot: number) => boolean = () => false) {
    if (!this.fans.length) return;
    this.turn = (this.turn + dt * FAN_SPIN) % (Math.PI * 2); this.R.makeRotationZ(this.turn);
    for (const f of this.fans) if (!off(f.lot)) { f.mesh.matrix.multiplyMatrices(f.base, this.R); f.mesh.matrixWorldNeedsUpdate = true; }
  }
}
export const CRATE_HALF = LOAD_W / 2;
const MOST = 90;
/** Loose loads. Each kind of goods is one instanced draw, built the first time it is seen. */
export class CrateView {
  readonly mesh = new THREE.Group(); private kinds = new Map<Load | 'furn', THREE.InstancedMesh>(); private M = new THREE.Matrix4(); private size = new THREE.Vector3();
  constructor(private mat: THREE.Material) {}
  private kind(k: Load | 'furn') {
    let i = this.kinds.get(k);
    if (!i) {
      const m = new MeshBuilder(), a = new Shape(m, -CRATE_HALF, 0, -CRATE_HALF, 1, 0, 0, 1, 0.3); if (k === 'furn') flatPack(a); else if (k === 'carton') M.carton(a, 0, 0, 0, LOAD_W, 0.44, LOAD_W); else load(a, k);
      i = new THREE.InstancedMesh(m.build(), this.mat, MOST); i.frustumCulled = false; i.count = 0; this.kinds.set(k, i); this.mesh.add(i);
    }
    return i;
  }
  /** The crates lying about, and then those in people's arms, which turn with whoever holds them. */
  update(list: Crate[], carried: Carried[] = [], /** Crates on hand trucks, placed by dolly.ts. */ wheeled: { kind: Load | 'furn'; at: THREE.Matrix4 }[] = []) {
    for (const i of this.kinds.values()) i.count = 0;
    for (let k = 0, n = Math.min(list.length, MOST); k < n; k++) { const c = list[k]; if (c.on !== undefined) continue; const i = this.kind(c.furn ? 'furn' : c.covered ? 'carton' : c.item!), s = c.furn ? 1.35 : 1; i.setMatrixAt(i.count++, this.M.makeScale(s, s, s).setPosition(c.x, c.y, c.z)); }
    for (const c of carried) { const i = this.kind(c.item); if (i.count < MOST) i.setMatrixAt(i.count++, this.M.makeRotationY(c.yaw).scale(this.size.setScalar(c.size)).setPosition(c.x, c.y, c.z)); }
    for (const c of wheeled) { const i = this.kind(c.kind); if (i.count < MOST) i.setMatrixAt(i.count++, c.at); }
    for (const i of this.kinds.values()) { i.visible = i.count > 0; if (i.visible) i.instanceMatrix.needsUpdate = true; }
  }
}
