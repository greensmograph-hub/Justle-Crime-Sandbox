import * as THREE from 'three';
import { Rng } from '../core/rng';
import { dressed, lookedAt } from '../game/blockScene';
import type { Game } from '../game/game';
import { CURB, groundHeight, lotFrame, shopSpan, type Prop } from '../world/city';
import { beside, type Extra, type ExtraKind } from '../world/blockScene';
import { wallsAt } from './corners';
import { hideProp } from './cityMesh';
import { flavorProp } from './flavor';
import type { FumesView } from './fumes';
import { MeshBuilder } from './mesh';
import * as M from './models';
import { Shape } from './shape';
import { Panels, Sheet, sheetMaterial, type Pen } from './signkit';
import { addFoodTruckPanels, buildFoodTruckAtlas } from './foodTrucks';
import { sceneOf } from '../sim/scenes';

/**
 * The extras of a block's look, one instanced mesh for each kind of thing, and what moves over them: the thump of a
 * boombox, clouds of vapor and incense, notes, litter on the wind. Graffiti is one mesh on a sheet painted once.
 */
type Draw = (a: Shape, rnd: () => number) => void;
const TAU = Math.PI * 2, FAR = 85;
const prop = (kind: 'tent' | 'firebarrel', tint: number): Draw => (a, rnd) => flavorProp(a, { kind, x: 0, z: 0, s: 1, tint } as Prop, () => {}, rnd);
/** Each thing stands with its middle at the origin and its front toward +z. */
const MODELS: Partial<Record<ExtraKind | `${ExtraKind}${number}` | 'barrier' | 'gate' | 'padlock', Draw>> = {
  tent: prop('tent', 0.05), tent1: prop('tent', 0.3), tent2: prop('tent', 0.8), barrel: prop('firebarrel', 0.4),
  // A blue tarp on two sticks against the wall, with what somebody owns under it.
  tarp: (a, rnd) => { const t = a.tex('cloth', 0x2f5f9a, 0.8); a.quad([-0.85, 0.75, 0.36], [0.85, 0.7, 0.36], [0.85, 1.25, -0.36], [-0.85, 1.3, -0.36], t); a.quad([0.85, 0.7, 0.36], [-0.85, 0.75, 0.36], [-0.85, 1.3, -0.36], [0.85, 1.25, -0.36], t, 0.7); for (const x of [-0.82, 0.82]) a.tube(x, 0, 0.34, x, 0.76, 0.34, 0.018, a.flat(0x6a5238), 0.018, 4); a.block(-0.75, 0, -0.3, 0.45, 0.12, 0.25, a.tex('fabric', 0x7a6a58, 0.5)); M.bag(a, 0.6, -0.05, 0.2, 0.36, rnd() * 9); M.carton(a, -0.8, 0.12, -0.3, -0.45, 0.36, 0, 0xc8b090, true); for (const x of [0.1, 0.25]) M.bottle(a, x, 0, 0.3, 0x4a6a38, 0xd8d0c0, 0.24); },
  trash: (a, rnd) => { for (const [x, z, s] of [[-0.4, -0.08, 0.5], [-0.05, 0.05, 0.42], [0.3, -0.1, 0.48]]) M.bag(a, x, z, s * 0.6, s, rnd() * 9); M.carton(a, 0.25, 0, 0.05, 0.62, 0.22, 0.32, 0xb89870, true); for (let i = 0; i < 5; i++) a.can(-0.55 + rnd() * 1.1, 0.2 + rnd() * 0.12, 0.033, 0, 0.11, a.flat([0xb8bcc0, 0xc83828, 0x2a6a48][i % 3]), undefined, 6); },
  boombox: a => { const body = a.flat(0x2a2c32), chrome = a.flat(0xc0c4c8); a.block(-0.36, 0.02, -0.12, 0.36, 0.34, 0.1, body, undefined, 0.02); for (const x of [-0.23, 0.23]) { M.disc(a, x, 0.17, 0.105, 0.11, 0.09, 0.11, chrome, 12); M.disc(a, x, 0.17, 0.11, 0.09, 0.02, 0.115, a.flat(0x101012), 12); } a.face(-0.09, 0.22, 0.09, 0.3, 0.105, a.flat(0x40ff90, 1)); for (let i = 0; i < 4; i++) a.face(-0.09 + i * 0.05, 0.08, -0.06 + i * 0.05, 0.16, 0.106, a.flat(i % 2 ? 0xff4060 : 0xffc040, 1)); a.tube(-0.3, 0.34, 0, -0.26, 0.43, 0, 0.012, chrome, 0.012, 4); a.tube(0.3, 0.34, 0, 0.26, 0.43, 0, 0.012, chrome, 0.012, 4); a.tube(-0.26, 0.43, 0, 0.26, 0.43, 0, 0.016, chrome, 0.016, 5); a.tube(0.32, 0.34, -0.05, 0.62, 0.78, -0.08, 0.004, chrome, 0.004, 3); },
  // Flattened cardboard to dance on, taped together.
  mat: a => { for (const [x0, z0, x1, z1, c] of [[-1.3, -1.3, 0.1, 0.2, 0xb89868], [0.05, -1.2, 1.3, 0.1, 0xa8885c], [-1.2, 0.15, 0.2, 1.3, 0xc0a070], [0.1, 0.05, 1.25, 1.25, 0xb09064]]) a.quad([x0, 0.012, z1], [x1, 0.012, z1], [x1, 0.012, z0], [x0, 0.012, z0], a.flat(c)); for (const z of [-0.5, 0.6]) a.quad([-1.2, 0.015, z + 0.05], [1.2, 0.015, z + 0.05], [1.2, 0.015, z - 0.05], [-1.2, 0.015, z - 0.05], a.flat(0x8a8f94)); },
  rack: (a, rnd) => { const steel = a.flat(0xb8bcc0); for (const x of [-0.8, 0.8]) { a.tube(x, 0, -0.22, x, 0.06, 0, 0.018, steel, 0.018, 4); a.tube(x, 0, 0.22, x, 0.06, 0, 0.018, steel, 0.018, 4); a.tube(x, 0.04, 0, x, 1.55, 0, 0.018, steel, 0.018, 5); } a.tube(-0.82, 1.55, 0, 0.82, 1.55, 0, 0.018, steel, 0.018, 5); const cols = [0xc83a48, 0x2f5a98, 0xe0b030, 0x3a7a58, 0xe8e4dc, 0x26262c, 0x8a3a8a, 0xd86a30]; for (let i = 0; i < 13; i++) { const x = -0.72 + i * 0.115, c = cols[Math.floor(rnd() * cols.length)], low = 0.55 + rnd() * 0.3; a.box(x, low, -0.21, x + 0.075, 1.44, 0.21, a.tex('cloth', c, 0.6)); a.box(x + 0.02, 1.44, -0.02, x + 0.05, 1.55, 0.02, steel); } },
  cds: (a, rnd) => { const wood = a.tex('grain', 0xa8794a, 1); for (const x of [-0.68, 0.68]) for (const z of [-0.26, 0.26]) a.tube(x, 0, z, x, 0.74, z, 0.022, a.flat(0x2a2c2e), 0.022, 4); a.box(-0.74, 0.74, -0.32, 0.74, 0.79, 0.32, wood); a.box(-0.72, 0.18, 0.3, 0.72, 0.72, 0.33, a.tex('cloth', 0x4a2a5a, 0.8)); for (let row = 0; row < 3; row++) for (let i = 0; i < 9; i++) { const x = -0.7 + i * 0.158, z = -0.27 + row * 0.19; a.box(x, 0.79, z, x + 0.13, 0.8 + rnd() * 0.02, z + 0.13, a.flat(0xd8dce0), a.tex('covers', 0xffffff, 0.3)); } for (let i = 0; i < 4; i++) a.quad([-0.6 + i * 0.34, 0.83, -0.33], [-0.34 + i * 0.34, 0.83, -0.33], [-0.34 + i * 0.34, 1.07, -0.37], [-0.6 + i * 0.34, 1.07, -0.37], a.tex('covers', 0xffffff, 0.4)); },
  oils: (a, rnd) => { const cloth = a.tex('cloth', 0x8a2030, 0.8); a.box(-0.62, 0.02, -0.3, 0.62, 0.8, 0.3, cloth); a.box(-0.66, 0.8, -0.34, 0.66, 0.82, 0.34, a.tex('cloth', 0xd8b050, 0.5)); for (let row = 0; row < 2; row++) for (let i = 0; i < 10; i++) M.bottle(a, -0.54 + i * 0.12, 0.82 + row * 0.1, 0.12 - row * 0.2, [0xd8a040, 0x8a4a20, 0x60a0c0, 0xc86080, 0x80b060][Math.floor(rnd() * 5)], 0xf4ecd8, 0.12 + rnd() * 0.07); a.box(-0.56, 0.82, -0.14, 0.56, 0.92, 0.0, cloth); a.tube(0.56, 0.82, 0.24, 0.56, 1.05, 0.24, 0.006, a.flat(0xc8a060), 0.006, 3); },
  // Structural frame for a food truck on the step van: hatch surround, steel counter lip, awning struts + string bulbs, roof sign box and A-frame legs. Painted art, menus and lit hatch interior come from foodTrucks.ts on one shared texture.
  truck: a => {
    const side = -0.97, steel = a.flat(0x9aa0a6), dark = a.flat(0x221c18);
    // Hatch surround frame
    a.box(side - 0.03, 1.12, -0.98, side + 0.02, 1.15, 0.78, dark);
    a.box(side - 0.03, 1.95, -0.98, side + 0.02, 2.00, 0.78, dark);
    a.box(side - 0.03, 1.12, -0.98, side + 0.02, 2.00, -0.92, dark);
    a.box(side - 0.03, 1.12, 0.72, side + 0.02, 2.00, 0.78, dark);
    // Worn steel counter shelf base (textured top sits at y=1.145)
    a.box(side - 0.34, 1.07, -1.0, side, 1.14, 0.8, steel);
    // Awning frame struts & warm glowing string bulbs underneath valance
    for (const z of [-1.02, 0.8]) a.tube(side, 2.13, z, side - 0.78, 1.96, z, 0.016, steel, 0.016, 4);
    for (let i = 0; i < 8; i++) { const z0 = -1.05 + i * 0.235; a.blob(side - 0.77, 1.83, z0 + 0.11, 0.032, 0.032, 0.032, a.flat([0xffe080, 0xffd070, 0xfff0b0][i % 3], 1), i, 0, 5, 3); }
    // Roof sign box housing
    a.box(-0.55, 2.34, -0.9, 0.55, 2.72, 0.5, dark);
    // A-frame menu board stand frame on the pavement
    a.quad([side - 0.75, 0, 1.55], [side - 0.75, 0, 1.0], [side - 0.55, 0.95, 1.0], [side - 0.55, 0.95, 1.55], dark);
    a.quad([side - 0.55, 0.95, 1.55], [side - 0.55, 0.95, 1.0], [side - 0.35, 0, 1.0], [side - 0.35, 0, 1.55], dark);
  },
  // The DJ's end of a party: a clothed table, two turntables and a mixer, speakers on stands and a bar of colored lamps.
  dj: a => {
    const black = a.flat(0x17171b), chrome = a.flat(0xc0c4c8);
    a.box(-0.85, 0, -0.32, 0.85, 0.9, 0.32, a.tex('cloth', 0x2a1c48, 0.8)); a.box(-0.88, 0.9, -0.36, 0.88, 0.93, 0.36, black);
    for (const x of [-0.45, 0.45]) { a.box(x - 0.27, 0.93, -0.24, x + 0.27, 0.99, 0.24, a.flat(0x8a9098)); a.can(x - 0.04, 0, 0.19, 0.99, 1.01, black, a.flat(0x222228), 14); a.can(x - 0.04, 0, 0.055, 1.01, 1.014, a.flat(x < 0 ? 0xe04870 : 0x40c0f0, 1), undefined, 8); a.tube(x + 0.2, 1.02, -0.16, x + 0.06, 1.025, 0.05, 0.01, chrome, 0.01, 4); }
    a.box(-0.16, 0.93, -0.2, 0.16, 1.02, 0.2, black); for (let i = 0; i < 6; i++) a.box(-0.12 + (i % 3) * 0.1, 1.02, -0.12 + Math.floor(i / 3) * 0.16, -0.08 + (i % 3) * 0.1, 1.04, -0.08 + Math.floor(i / 3) * 0.16, a.flat(i % 2 ? 0x40ff90 : 0xffc040, 1));
    for (const x of [-1.3, 1.3]) { for (const [dx, dz] of [[-0.22, -0.2], [0.22, -0.2], [0, 0.24]]) a.tube(x + dx, 0, dz, x, 0.5, 0, 0.018, chrome, 0.018, 4); a.tube(x, 0.45, 0, x, 1.05, 0, 0.025, chrome, 0.025, 5); a.block(x - 0.24, 1.05, -0.18, x + 0.24, 1.85, 0.18, black, undefined, 0.02); M.disc(a, x, 1.3, 0.185, 0.17, 0.13, 0.19, chrome, 12); M.disc(a, x, 1.3, 0.19, 0.13, 0, 0.195, a.flat(0x0c0c0e), 12); M.disc(a, x, 1.67, 0.185, 0.08, 0, 0.195, a.flat(0x34343a), 10); }
    for (const x of [-1.5, 1.5]) a.tube(x, 0, -0.45, x, 2.55, -0.45, 0.022, chrome, 0.022, 4);
    a.tube(-1.5, 2.55, -0.45, 1.5, 2.55, -0.45, 0.022, chrome, 0.022, 4); for (let i = 0; i < 7; i++) a.blob(-1.26 + i * 0.42, 2.42, -0.42, 0.1, 0.12, 0.1, a.flat([0xff40a0, 0x40d0ff, 0xb060ff, 0x80ff40][i % 4], 1), i, 0, 6, 4);
  },
  // A card table with the hand in play and what they are drinking.
  table: (a, rnd) => { const steel = a.flat(0x8a9096); for (const x of [-0.32, 0.32]) for (const z of [-0.32, 0.32]) a.tube(x, 0, z, x * 0.8, 0.7, z * 0.8, 0.018, steel, 0.018, 4); a.box(-0.4, 0.7, -0.4, 0.4, 0.74, 0.4, a.flat(0x2a6a48)); for (let i = 0; i < 12; i++) { const x = -0.28 + rnd() * 0.5, z = -0.28 + rnd() * 0.5; a.box(x, 0.74 + i * 0.001, z, x + 0.07, 0.743 + i * 0.001, z + 0.1, a.flat(i % 4 ? 0xf4f0e8 : 0xc83838)); } for (const [x, z] of [[-0.3, 0.22], [0.27, -0.26], [0.3, 0.2]]) M.bottle(a, x, 0.74, z, 0x4a6a38, 0xd8d0c0, 0.2); for (let i = 0; i < 4; i++) a.can(-0.05 + rnd() * 0.12, -0.05 + rnd() * 0.12, 0.018, 0.74, 0.75 + i * 0.008, a.flat(0xd8b050), undefined, 6); },
  // An upturned milk crate, and one in a second color.
  crate: a => { const c = a.flat(0xd06828), dark = a.flat(0x3a1c10); for (const x of [-0.17, 0.14]) for (const z of [-0.17, 0.14]) a.box(x, 0, z, x + 0.03, 0.36, z + 0.03, c); for (const y of [0, 0.15, 0.31]) { a.box(-0.17, y, -0.17, 0.17, y + 0.045, -0.145, c); a.box(-0.17, y, 0.145, 0.17, y + 0.045, 0.17, c); a.box(-0.17, y, -0.145, -0.145, y + 0.045, 0.145, c); a.box(0.145, y, -0.145, 0.17, y + 0.045, 0.145, c); } a.box(-0.15, 0.03, -0.15, 0.15, 0.3, 0.15, dark); a.box(-0.17, 0.33, -0.17, 0.17, 0.36, 0.17, c); },
  // A folding chair with its back away from the front.
  chair: a => { const s = a.flat(0x8a9096), pad = a.flat(0x6a4a38); for (const x of [-0.2, 0.2]) { a.tube(x, 0, 0.2, x, 0.44, -0.14, 0.014, s, 0.014, 4); a.tube(x, 0, -0.22, x, 0.88, -0.2, 0.014, s, 0.014, 4); } a.box(-0.22, 0.43, -0.2, 0.22, 0.46, 0.2, pad); a.box(-0.2, 0.66, -0.225, 0.2, 0.84, -0.195, pad); },
  // A roll-down gate a metre wide, stretched to the shop: slats, the box it rolls into, side runners and a padlock.
  gate: (a, rnd) => { for (let i = 0; i < 26; i++) { const y = 0.02 + i * 0.1, c = [0x7a8088, 0x8a9096, 0x747a80][Math.floor(rnd() * 3)]; a.box(-0.5, y, -0.03, 0.5, y + 0.078, 0.03, a.flat(c)); a.box(-0.5, y + 0.078, -0.03, 0.5, y + 0.1, 0.006, a.flat(0x3a3e44)); } a.box(-0.51, 2.62, -0.1, 0.51, 2.95, 0.09, a.flat(0x4a5058)); for (const x of [-0.5, 0.485]) a.box(x, 0, -0.04, x + 0.015, 2.62, 0.055, a.flat(0x3a3e44)); for (let i = 0; i < 9; i++) { const x = -0.45 + rnd() * 0.85, y = 0.05 + rnd() * rnd() * 1.9; a.box(x, y, 0.03, x + 0.02 + rnd() * 0.07, y + 0.05 + rnd() * 0.2, 0.033, a.flat(0x7a4a2c)); } },
  padlock: a => { a.box(-0.09, 0.1, 0.03, 0.09, 0.26, 0.09, a.flat(0xc8a040)); for (const x of [-0.05, 0.05]) a.tube(x, 0.26, 0.06, x, 0.36, 0.06, 0.015, a.flat(0xc0c4c8), 0.015, 5); a.tube(-0.05, 0.36, 0.06, 0.05, 0.36, 0.06, 0.015, a.flat(0xc0c4c8), 0.015, 5); },
  barrier: a => { const c = a.tex('panel', 0xb8b4a8, 1.2); a.loft([-0.95, -0.3, 0.95, 0.3], 0, [-0.95, -0.2, 0.95, 0.2], 0.22, c); a.loft([-0.95, -0.2, 0.95, 0.2], 0.22, [-0.93, -0.09, 0.93, 0.09], 0.82, c, c); for (const x of [-0.6, 0.1, 0.55]) a.face(x, 0.4, x + 0.18, 0.62, 0.17, a.flat(x > 0.3 ? 0x2a2a30 : 0xd8a020)); },
};
/** Pieces of made-up graffiti: a word, its two colours and what goes round it. */
const TAGS: [string, string, string, string][] = [['ZEPHYR', '#ff3f98', '#ffd040', '#2b1050'], ['KOLT 9', '#30d8ff', '#e8f8ff', '#102850'], ['RUZE', '#7cff50', '#ffe030', '#10381c'], ['MELLO', '#ff7a20', '#ffe8a0', '#501808'], ['VOLTA', '#b060ff', '#ff90e0', '#1c0838'], ['NIGHTSHIFT', '#ffffff', '#60b0ff', '#101018'], ['UPTOWN!', '#ff4040', '#ffd8d0', '#300808'], ['BOOM', '#ffe830', '#ff6030', '#181008']];
function paintTag(g: Pen, w: number, h: number, [word, one, two, edge]: (typeof TAGS)[number], seed: number) {
  const r = new Rng(seed); g.clearRect(-4, -4, w + 8, h + 8);
  // A cloud of color behind, then fat leaning letters with a drop shadow, a fade, a keyline, sparks and drips.
  g.fillStyle = two; g.globalAlpha = 1; for (let i = 0; i < 9; i++) { g.beginPath(); g.arc(w * (0.14 + 0.09 * i) + r.range(-8, 8), h * 0.5 + r.range(-10, 10), h * r.range(0.2, 0.34), 0, TAU); g.fill(); }
  g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
  const size = Math.min(h * 0.64, (w * 1.45) / word.length); g.font = `900 ${Math.round(size)}px Impact, "Arial Black", sans-serif`;
  const step = (w * 0.86) / word.length;
  for (let i = 0; i < word.length; i++) {
    const x = w * 0.07 + step * (i + 0.5), y = h * 0.5 + r.range(-6, 6); g.save(); g.translate(x, y); g.rotate(r.range(-0.16, 0.16)); g.transform(1, 0, -0.18, 1, 0, 0);
    g.fillStyle = edge; g.fillText(word[i], 7, 8); g.strokeStyle = edge; g.lineWidth = 12; g.strokeText(word[i], 0, 0); g.strokeStyle = '#f8f8f0'; g.lineWidth = 5; g.strokeText(word[i], 0, 0);
    const f = g.createLinearGradient(0, -size / 2, 0, size / 2); f.addColorStop(0, two); f.addColorStop(0.55, one); g.fillStyle = f; g.fillText(word[i], 0, 0); g.restore();
  }
  g.fillStyle = one; for (let i = 0; i < 6; i++) { const x = r.range(w * 0.1, w * 0.9), len = r.range(8, h * 0.22); g.fillRect(x, h * 0.76, 3, len); g.beginPath(); g.arc(x + 1.5, h * 0.76 + len, 3, 0, TAU); g.fill(); }
  g.strokeStyle = '#ffffff'; g.lineWidth = 3; for (let i = 0; i < 5; i++) { const x = r.range(12, w - 12), y = r.range(10, h * 0.35), s = r.range(5, 11); g.beginPath(); g.moveTo(x - s, y); g.lineTo(x + s, y); g.moveTo(x, y - s); g.lineTo(x, y + s); g.stroke(); }
}
/** A soft round or ringed or note-shaped picture for particles, painted here. */
function dot(kind: 'puff' | 'ring' | 'note' | 'scrap') {
  const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d')!;
  if (kind === 'puff') { const f = g.createRadialGradient(32, 32, 2, 32, 32, 31); f.addColorStop(0, 'rgba(255,255,255,0.9)'); f.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = f; g.fillRect(0, 0, 64, 64); }
  else if (kind === 'ring') { g.strokeStyle = '#fff'; g.lineWidth = 3; g.beginPath(); g.arc(32, 32, 29, 0, TAU); g.stroke(); }
  else if (kind === 'note') { g.fillStyle = '#fff'; g.beginPath(); g.ellipse(22, 48, 11, 8, -0.4, 0, TAU); g.fill(); g.fillRect(29, 10, 5, 38); g.beginPath(); g.moveTo(34, 10); g.quadraticCurveTo(54, 18, 46, 34); g.quadraticCurveTo(48, 22, 34, 22); g.fill(); }
  else { g.fillStyle = '#e8e4d8'; g.fillRect(12, 18, 40, 28); g.fillStyle = '#8a867c'; for (let y = 24; y < 42; y += 5) g.fillRect(16, y, 32, 2); }
  return new THREE.CanvasTexture(c);
}
/** A pool of particles of one picture, rewritten each frame. */
class Puffs {
  readonly points: THREE.Points; private n = 0; private pos: Float32Array; private col: Float32Array; private size: Float32Array;
  constructor(map: THREE.Texture, readonly most: number, glow: boolean) {
    const g = new THREE.BufferGeometry(); this.pos = new Float32Array(most * 3); this.col = new Float32Array(most * 4); this.size = new Float32Array(most);
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3)); g.setAttribute('aColor', new THREE.BufferAttribute(this.col, 4)); g.setAttribute('aSize', new THREE.BufferAttribute(this.size, 1));
    this.points = new THREE.Points(g, new THREE.ShaderMaterial({ uniforms: { uMap: { value: map }, uTall: { value: 600 } }, transparent: true, depthWrite: false, blending: glow ? THREE.AdditiveBlending : THREE.NormalBlending,
      vertexShader: 'attribute vec4 aColor; attribute float aSize; uniform float uTall; varying vec4 vColor; void main() { vec4 mv = modelViewMatrix * vec4(position, 1.0); vColor = aColor; gl_Position = projectionMatrix * mv; gl_PointSize = min(96.0, aSize * uTall * projectionMatrix[1][1] * 0.5 / max(0.5, -mv.z)); }',
      fragmentShader: 'uniform sampler2D uMap; varying vec4 vColor; void main() { vec4 t = texture2D(uMap, gl_PointCoord); gl_FragColor = vec4(t.rgb * vColor.rgb, t.a * vColor.a); if (gl_FragColor.a < 0.02) discard; }' }));
    this.points.frustumCulled = false;
  }
  begin() { this.n = 0; }
  add(x: number, y: number, z: number, color: number, alpha: number, size: number) { if (this.n >= this.most) return; const i = this.n++; this.pos.set([x, y, z], i * 3); this.col.set([(color >> 16) / 255, ((color >> 8) & 255) / 255, (color & 255) / 255, alpha], i * 4); this.size[i] = size; }
  end(tall: number) { const g = this.points.geometry; g.setDrawRange(0, this.n); this.points.visible = this.n > 0; (this.points.material as THREE.ShaderMaterial).uniforms.uTall.value = tall; if (this.n) for (const k of ['position', 'aColor', 'aSize']) g.getAttribute(k).needsUpdate = true; }
}

export class BlockSceneView {
  readonly group = new THREE.Group(); private kinds = new Map<string, THREE.InstancedMesh>(); private version = -1; private hidden: Prop[] = [];
  private M = new THREE.Matrix4(); private Q = new THREE.Quaternion(); private E = new THREE.Euler(); private P = new THREE.Vector3(); private S = new THREE.Vector3();
  private sheet = new Sheet(); private cells: ReturnType<Sheet['cell']>[]; private art: THREE.Material; private tags: THREE.Mesh | null = null; private tagKey = ''; private pieces: { x: number; z: number; corner: number; level: number }[] = [];
  private truckAtlas = buildFoodTruckAtlas(); private truckPanels: THREE.Mesh | null = null;
  private smoke = new Puffs(dot('puff'), 160, false); private rings = new Puffs(dot('ring'), 64, true); private notes = new Puffs(dot('note'), 96, true); private scraps = new Puffs(dot('scrap'), 60, false);
  private fronts: { x: number; z: number; yaw: number; w: number; rx: number; rz: number; nx: number; nz: number }[] = []; private floors: Extra[] = []; private cooking: Extra[] = []; private boxes: Extra[] = []; private oils: Extra[] = []; private trash: Extra[] = []; private people: { x: number; z: number; kind: string }[] = [];
  constructor(private mat: THREE.Material, private city: THREE.Group, private fumes: FumesView) {
    for (const [name, draw] of Object.entries(MODELS)) {
      const m = new MeshBuilder(), a = new Shape(m, 0, 0, 0, 1, 0, 0, 1), r = new Rng(name.length * 977 + name.charCodeAt(0)); draw!(a, () => r.next());
      const mesh = new THREE.InstancedMesh(m.build(), this.mat, name === 'barrier' ? 160 : name === 'trash' || name === 'chair' || name === 'crate' || name === 'gate' || name === 'padlock' ? 48 : 24); mesh.count = 0; mesh.visible = false; mesh.frustumCulled = false; this.kinds.set(name, mesh); this.group.add(mesh);
    }
    this.cells = TAGS.map((t, i) => this.sheet.cell(384, 160, (g, w, h) => paintTag(g, w, h, t, 31 + i))); this.art = sheetMaterial(this.sheet.finish());
    this.group.add(this.smoke.points, this.rings.points, this.notes.points, this.scraps.points);
  }
  private put(name: string, x: number, y: number, z: number, yaw: number, k = 1, wide = 1) {
    const mesh = this.kinds.get(name)!; if (mesh.count >= mesh.instanceMatrix.count) return; mesh.setMatrixAt(mesh.count++, this.M.compose(this.P.set(x, y, z), this.Q.setFromEuler(this.E.set(0, yaw, 0)), this.S.set(wide, k, 1)));
  }
  /** Rebuilt only when something has come or gone. */
  private place(g: Game) {
    const d = dressed(g); if (d.version === this.version) return; this.version = d.version;
    for (const mesh of this.kinds.values()) mesh.count = 0;
    const y = (q: { x: number; z: number }) => groundHeight(g.city, q.x, q.z), fires: { x: number; z: number }[] = [];
    for (const o of d.items) {
      // The city's shapes face +z, and yaw 0 looks along -z.
      const name = o.kind === 'tent' ? ['tent', 'tent1', 'tent2'][Math.floor(o.tint * 3)] : o.kind; if (this.kinds.has(name)) this.put(name, o.x, y(o), o.z, o.yaw + Math.PI); if (o.kind === 'barrel') fires.push(o);
    }
    for (const q of d.barriers) this.put('barrier', q.x, groundHeight(g.city, q.x, q.z), q.z, q.yaw);
    this.fronts = d.gates.map(id => { const l = g.city.lots[id], f = lotFrame(l), [a, b] = shopSpan(l), [x, z] = f.at((a + b) / 2, -0.12); return { x, z, yaw: Math.atan2(-f.nx, -f.nz), w: b - a, rx: f.rx, rz: f.rz, nx: -f.nx, nz: -f.nz }; });
    for (const q of this.fronts) { this.put('gate', q.x, CURB, q.z, q.yaw, 1, q.w); this.put('padlock', q.x, CURB, q.z, q.yaw); }
    const now = d.swaps.map(s => g.city.props[s.prop]); for (const p of this.hidden) if (!now.includes(p)) hideProp(this.city, p, false); this.hidden = now;
    for (const s of d.swaps) { const p = g.city.props[s.prop]; hideProp(this.city, p, true); if (s.to === 'barrel') { this.put('barrel', p.x, y(p), p.z, p.x); fires.push(p); } else this.put('barrier', p.x, y(p), p.z, (p.face ?? 0) < 2 ? 0 : Math.PI / 2); }
    for (const mesh of this.kinds.values()) { mesh.visible = mesh.count > 0; if (mesh.visible) mesh.instanceMatrix.needsUpdate = true; }
    this.fumes.also(fires);
    this.boxes = d.items.filter(o => o.kind === 'boombox'); this.floors = d.items.filter(o => o.kind === 'dj'); this.oils = d.items.filter(o => o.kind === 'oils'); this.trash = d.items.filter(o => o.kind === 'trash'); this.people = d.spots.filter(s => s.kind === 'jam' || s.kind === 'hang' || s.kind === 'meet' || s.kind === 'stoop' || s.kind === 'rave'); this.cooking = d.items.filter(o => o.kind === 'truck');
    if (this.truckPanels) { this.group.remove(this.truckPanels); this.truckPanels.geometry.dispose(); this.truckPanels = null; }
    if (this.cooking.length) {
      const tp = new Panels();
      for (const o of this.cooking) addFoodTruckPanels(tp, this.truckAtlas, o.x, y(o), o.z, o.yaw, o.tint);
      this.truckPanels = tp.build(this.truckAtlas.sheet, this.truckAtlas.material);
      this.group.add(this.truckPanels);
    }
  }
  /** Big pieces on the clear walls of party blocks, a few at first and more as it builds. They only change out of sight. */
  private paint(g: Game, eye: { x: number; z: number }) {
    const want: typeof this.pieces = [];
    for (const c of g.city.corners) {
      if (Math.hypot(c.x - eye.x, c.z - eye.z) > FAR + 30) continue;
      const scene = sceneOf(g.sim, c.id), had = this.pieces.find(p => p.corner === c.id), now = scene?.good === 'vapes' && scene.level >= 15 ? Math.floor(scene.level / 12) + 1 : 0;
      const level = had && lookedAt(g, c) ? had.level : now; if (level) want.push({ x: c.x, z: c.z, corner: c.id, level });
    }
    const key = want.map(p => `${p.corner}:${p.level}`).join() + this.fronts.map(q => `;${q.x.toFixed(1)},${q.z.toFixed(1)}`).join(); this.pieces = want; if (key === this.tagKey) return; this.tagKey = key;
    if (this.tags) { this.group.remove(this.tags); this.tags.geometry.dispose(); this.tags = null; }
    const panels = new Panels();
    for (const { corner, level } of want) {
      const r = new Rng(g.city.seed ^ (corner * 131 + 7)); let n = 0, used: { x: number; z: number }[] = [];
      for (const b of r.shuffle(wallsAt(g.city, corner).runs.slice())) {
        if (n >= level) break; if (used.some(u => Math.hypot(u.x - b.x, u.z - b.z) < 3)) continue; used.push(b); n++;
        const w = b.w * r.range(0.86, 1), h = w * 0.42, up = r.range(0.55, 0.9);
        panels.add(this.cells[(corner + n * 3) % this.cells.length], [b.x + b.nx * 0.012, CURB + up, b.z + b.nz * 0.012], [b.rx * w, 0, b.rz * w], [0, h, 0], 0.55);
      }
    }
    for (const [i, q] of this.fronts.entries()) {
      if (i % 3 === 2) continue; const w = Math.min(3, q.w * 0.6), h = w * 0.42, off = ((i % 2) - 0.5) * (q.w - w) * 0.6;
      panels.add(this.cells[(i * 3 + 1) % this.cells.length], [q.x + q.rx * (off - w / 2) + q.nx * 0.05, CURB + 0.55 + (i % 3) * 0.3, q.z + q.rz * (off - w / 2) + q.nz * 0.05], [q.rx * w, 0, q.rz * w], [0, h, 0], 0.55);
    }
    if (panels.count) { this.tags = panels.build(this.sheet, this.art); this.group.add(this.tags); }
  }
  /** `t` is in seconds, `tall` the height of the picture in pixels. */
  update(g: Game, eye: { x: number; z: number }, t: number, tall: number) {
    this.place(g); this.paint(g, eye);
    const near = (q: { x: number; z: number }) => Math.abs(q.x - eye.x) < 45 && Math.abs(q.z - eye.z) < 45, hour = g.sim.state.hour, night = hour >= 19 || hour < 6;
    for (const p of [this.smoke, this.rings, this.notes, this.scraps]) p.begin();
    const beat = (t * 92) / 60, thump = Math.exp(-(beat % 1) * 7);
    const box = this.kinds.get('boombox')!; let i = 0;
    for (const o of dressed(g).items) if (o.kind === 'boombox') { const y = groundHeight(g.city, o.x, o.z); box.setMatrixAt(i++, this.M.compose(this.P.set(o.x, y, o.z), this.Q.setFromEuler(this.E.set(0, o.yaw + Math.PI, 0)), this.S.set(1 + thump * 0.07, 1 + thump * 0.13, 1 + thump * 0.07))); }
    if (i) box.instanceMatrix.needsUpdate = true;
    for (const [k, o] of this.boxes.entries()) {
      if (!near(o) || hour < 10) continue; const y = groundHeight(g.city, o.x, o.z);
      for (let n = 0; n < 2; n++) { const a = (beat + n * 0.5) % 1; this.rings.add(o.x, y + 0.2, o.z, night ? [0xff50b0, 0x50d0ff, 0xb070ff][(Math.floor(beat) + k) % 3] : 0xffffff, (1 - a) * (night ? 0.5 : 0.22), 0.5 + a * 1.9); }
      for (let n = 0; n < 6; n++) { const a = (t * 0.33 + n / 6 + k * 0.17) % 1; this.notes.add(o.x + Math.sin(n * 2.4 + t) * (0.2 + a * 0.7), y + 0.5 + a * 2.1, o.z + Math.cos(n * 1.7 + t * 0.8) * (0.2 + a * 0.6), [0xff70c0, 0x70e0ff, 0xffe060, 0x90ff80][n % 4], Math.sin(a * Math.PI) * 0.9, 0.17); }
    }
    // Somebody is always blowing a cloud.
    for (const [k, o] of this.people.entries()) {
      if (!near(o)) continue; const y = groundHeight(g.city, o.x, o.z), turn = t / 3.1 + k * 0.37, a = turn % 1, who = Math.floor(turn) * 2.4 + k; if (a > 0.75) continue;
      for (let n = 0; n < 9; n++) this.smoke.add(o.x + Math.cos(who) * 0.7 + Math.sin(n * 3.1) * a * 0.55 + a * 0.3, y + 1.5 + a * 0.9 + Math.cos(n * 2.2) * a * 0.3, o.z + Math.sin(who) * 0.7 + Math.cos(n * 1.9) * a * 0.55, night ? 0xc8c0f0 : 0xf4f6ff, (0.75 - a) * 0.5, 0.22 + a * 0.95);
    }
    // Colored light sweeping the dance floor on the beat, and smoke off the truck's grill.
    for (const o of this.floors) if (near(o)) { const y = groundHeight(g.city, o.x, o.z), s = { x: o.x, z: o.z, yaw: o.yaw }; for (let n = 0; n < 10; n++) { const p = beside(s, Math.sin(t * 0.7 + n * 2.1) * 2.3, 3 + Math.cos(t * 0.53 + n * 1.3) * 1.9), c = [0xff40a0, 0x40d0ff, 0xb060ff, 0x80ff40][(n + Math.floor(beat)) % 4]; this.rings.add(p.x, y + 0.1, p.z, c, 0.2 + thump * 0.3, 0.7 + thump * 0.5); this.notes.add(beside(s, -1.6 + n * 0.35, -0.4).x, y + 2.45 + thump * 0.08, beside(s, -1.6 + n * 0.35, -0.4).z, c, 0.35 + thump * 0.5, 0.22); } }
    for (const o of this.cooking) if (near(o)) for (let n = 0; n < 7; n++) { const a = (t * 0.28 + n / 7) % 1; this.smoke.add(o.x + Math.sin(n * 2 + t) * a * 0.4 + a * 0.5, groundHeight(g.city, o.x, o.z) + 2.6 + a * 1.4, o.z + Math.cos(n + t * 0.7) * a * 0.4, 0xd8d4d0, (1 - a) * 0.28, 0.2 + a * 0.7); }
    for (const o of this.oils) if (near(o)) for (let n = 0; n < 8; n++) { const a = (t * 0.22 + n / 8) % 1; this.smoke.add(o.x + Math.sin(t * 0.9 + n) * a * 0.25, groundHeight(g.city, o.x, o.z) + 1.05 + a * 1.2, o.z + Math.cos(t * 0.7 + n * 2) * a * 0.25, 0xe8d8c0, (1 - a) * 0.3, 0.08 + a * 0.35); }
    // Paper on the wind, and flies over the bags.
    for (const [k, o] of this.trash.entries()) {
      if (!near(o)) continue; const y = groundHeight(g.city, o.x, o.z);
      for (let n = 0; n < 3; n++) { const a = (t * 0.11 + n / 3 + k * 0.29) % 1; this.scraps.add(o.x + (a - 0.5) * 7, y + 0.08 + Math.abs(Math.sin(a * 17 + n)) * 0.35 * Math.sin(a * Math.PI), o.z + Math.sin(a * 9 + k) * 0.8, 0xd8d0c0, Math.sin(a * Math.PI) * 0.9, 0.2); }
      if (!night) for (let n = 0; n < 5; n++) this.scraps.add(o.x + Math.sin(t * (5 + n) + n * 2) * 0.35, y + 0.65 + Math.sin(t * (7 + n)) * 0.14, o.z + Math.cos(t * (6 + n) + n) * 0.35, 0x101010, 0.9, 0.035);
    }
    for (const p of [this.smoke, this.rings, this.notes, this.scraps]) p.end(tall);
  }
}
