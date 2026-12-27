import { TERMINAL } from './airport';
import type { Layer } from '../render/textures';
import { CURB, FLOOR, GROUND_FLOOR, PASSAGE, SIDE, WALL, baysIn, besideShop, clip, entryU, fromCore, hasLobby, houseOf, lotFrame, reachOf, shopCentre, shopLevel, shopSpan, streetShop, tipRoom, type City, type Lot } from './city';

/** Wall and window textures for each district, by building style. */
export const FACADE: Record<string, [Layer, Layer][]> = {
  downtown: [['panel', 'tower'], ['panel', 'panelWin'], ['brick', 'brickWin']], oldtown: [['brick', 'brickWin'], ['brick', 'brickWin'], ['siding', 'sidingWin']],
  projects: [['panel', 'panelWin'], ['brick', 'brickWin'], ['panel', 'panelWin']], industrial: [['metal', 'metalWin'], ['brick', 'brickWin'], ['metal', 'metalWin']], rowhouse: [['siding', 'sidingWin'], ['brick', 'brickWin'], ['siding', 'sidingWin']],
  suburb: [['siding', 'sidingWin'], ['brick', 'brickWin'], ['painted', 'paintedWin']],
};
/** Other fronts that buildings of one style can have instead, by district and plain wall. They change only the look, so cities and saves stay the same. */
const TURNS: Record<string, [Layer, Layer][]> = {
  'downtown panel panelWin': [['panel', 'gridWin']], 'downtown brick brickWin': [['brick', 'tripleWin'], ['pale', 'paleWin'], ['brick', 'loftWin']],
  'oldtown brick brickWin': [['brick', 'loftWin'], ['pale', 'paleWin'], ['painted', 'paintedWin']], 'oldtown siding sidingWin': [['painted', 'paintedWin']],
  'projects panel panelWin': [['panel', 'gridWin']], 'projects brick brickWin': [['pale', 'paleWin'], ['brick', 'tripleWin']],
  'suburb brick brickWin': [['pale', 'paleWin']], 'suburb siding sidingWin': [['painted', 'paintedWin']],
  'industrial brick brickWin': [['brick', 'loftWin'], ['brick', 'tripleWin']], 'rowhouse brick brickWin': [['pale', 'paleWin']], 'rowhouse siding sidingWin': [['siding', 'sidingWin'], ['painted', 'paintedWin']],
};
export function frontOf(kind: string, style: number, id: number): [Layer, Layer] {
  const own = FACADE[kind][style], all = [own, ...(TURNS[`${kind} ${own.join(' ')}`] ?? [])];
  return all[(Math.imul(id + 1, 0x9e3779b1) >>> 16) % all.length];
}
/** Walls laid in courses, which get stone ledges, a cornice and fire escapes. The rest get pilasters. */
export const COURSED: ReadonlySet<Layer> = new Set<Layer>(['brick', 'siding', 'pale', 'painted']);
/** Windows that stand on a stone sill: half its width as a share of the bay, and how far up the floor it is, in metres. */
export const SILLS: Partial<Record<Layer, [half: number, y: number]>> = { brickWin: [0.27, 0.66], tripleWin: [0.41, 0.69], paleWin: [0.2, 0.53], paintedWin: [0.23, 0.56], sidingWin: [0.24, 0.58] };
/** Where the glass is in each window texture, in 64ths of a tile: left and right edges, then top and bottom. */
const PANES: Partial<Record<Layer, { x: [number, number][]; y: [number, number] }>> = {
  brickWin: { x: [[19.5, 47]], y: [16, 47] }, sidingWin: { x: [[22, 43]], y: [15, 47.5] }, paleWin: { x: [[23.5, 40.5]], y: [15.5, 48.5] }, paintedWin: { x: [[21.5, 42.5]], y: [11, 48.5] },
  tripleWin: { x: [[9.5, 22.5], [25.5, 38.5], [41.5, 54.5]], y: [19, 40.5] }, loftWin: { x: [[4.5, 15.5], [18.5, 29.5], [32.5, 43.5], [46.5, 57.5]], y: [17, 52] }, gridWin: { x: [[6.5, 57.5]], y: [15.5, 48.5] },
  panelWin: { x: [[8, 28], [36, 56]], y: [16, 44] },
  tower: { x: [[3, 13], [19, 29], [35, 45], [51, 61]], y: [12, 52] }, metalWin: { x: [[6, 58]], y: [10, 26] },
};
export const styleOf = (city: City, l: Lot) => { const b = city.blocks[l.block]; return b.kind === 'dock' ? 'industrial' : city.districts[b.district].kind; };
export const facadeOf = (city: City, l: Lot): [Layer, Layer] => (l.storage ? ['metal', 'metal'] : l.barn ? ['siding', 'sidingWin'] : frontOf(styleOf(city, l), l.style, l.id));
export const baysOf = (l: Lot) => Math.max(1, Math.round(lotFrame(l).w / 3.4));

export interface Pane { u0: number; u1: number; y0: number; y1: number }
function panes(tex: Layer, u0: number, u1: number, reps: number, y0: number, y1: number): Pane[] {
  const p = PANES[tex], w = (u1 - u0) / reps, h = y1 - y0, out: Pane[] = [];
  if (p) for (let i = 0; i < reps; i++) for (const [a, b] of p.x) out.push({ u0: u0 + (i + a / 64) * w, u1: u0 + (i + b / 64) * w, y0: y1 - (p.y[1] / 64) * h, y1: y1 - (p.y[0] / 64) * h });
  return out;
}
/** Stretches of windowed wall beside the street door on ground floors that are not shops. */
export function groundWalls(l: Lot): { u0: number; u1: number; reps: number }[] {
  if (l.storage) return [];
  if (l.slant) { // the shop, if there is one, is at the square end, and its stockroom looks out of the tip
    const t0 = l.biz ? tipRoom(l)?.[0] ?? 99 : SIDE, [u0, u1] = fromCore(l, t0, reachOf(l, WALL + 0.4)); return u1 - u0 < 1.2 ? [] : [{ u0, u1, reps: Math.max(1, Math.round((u1 - u0) / 3)) }];
  }
  if (l.mark) return [];
  const { w } = lotFrame(l), bays = baysIn(l), rest = streetShop(l) ? besideShop(l)?.rest : null; let runs: number[][] = hasLobby(l) ? [[WALL, w / 2 - 0.6], [w / 2 + 0.6, w - WALL]] : streetShop(l) ? (rest ? [rest] : []) : [[PASSAGE, w - (houseOf(l) === 'duplex' ? PASSAGE : WALL)]];
  // Next to a big door there is only a window where there is room for one.
  for (const b of bays) runs = runs.flatMap(([p, q]) => (b.u > p && b.u < q ? [[p, b.u - b.w / 2 - 0.3], [b.u + b.w / 2 + 0.3, q]] : [[p, q]])); if (bays.length) runs = runs.filter(([p, q]) => q - p > 1.6);
  return runs.map(([u0, u1]) => ({ u0, u1, reps: Math.max(1, Math.round((u1 - u0) / 3)) }));
}
/** Where the sign of a business goes along the front, from left to right: over its shop, or over the street door for one upstairs. A building without a business has its name in the middle. */
export function signSpan(l: Lot): [number, number] {
  const { w } = lotFrame(l), up = shopLevel(l) > 0, wide = up ? Math.min(4.4, w - 0.8) : l.biz ? Math.min(shopSpan(l)[1] - shopSpan(l)[0], 7) : Math.min(w - 0.8, 7);
  const mid = up ? entryU(l) : l.biz ? shopCentre(l) : w / 2, u = Math.min(w - 0.4 - wide, Math.max(0.4, mid - wide / 2)); return [u, u + wide];
}
export const GROUND_TOP = 2.9;
/** The glass in the front or back wall of one floor, at real heights, so rooms can see out exactly where the street sees in. */
export function windowsOf(city: City, l: Lot, level: number, back: boolean): Pane[] {
  if (l.mark === 'terminal') return level || back ? [] : TERMINAL.panes.map(([u0, u1]) => ({ u0, u1, y0: CURB + TERMINAL.sill, y1: CURB + TERMINAL.head }));
  if (l.mark) return [];
  const tex = facadeOf(city, l)[1], { w } = lotFrame(l);
  if (level === 0) return back ? [] : groundWalls(l).flatMap(r => panes(tex, r.u0, r.u1, r.reps, 0, GROUND_TOP));
  if (level < 0 || level >= l.floors) return [];
  const y = GROUND_FLOOR + (level - 1) * FLOOR;
  return panes(tex, 0, w, baysOf(l), y, y + FLOOR);
}

/** The slanted wall of a corner building, as seen from the avenue: it starts at (u, v), runs `len` metres along (du, dv), and has this many windows a floor. */
export function slantOf(l: Lot) {
  const { a, b, c } = l.slant!, { w, d } = lotFrame(l), on = clip([[0, 0], [w, 0], [w, d], [0, d]], -a, -b, -c).filter(([u, v]) => Math.abs(a * u + b * v - c) < 0.01).sort((p, q) => q[0] - p[0]);
  const [p, q] = [on[0], on[on.length - 1]], len = Math.hypot(q[0] - p[0], q[1] - p[1]); return { u: p[0], v: p[1], du: -b, dv: a, len, bays: Math.max(1, Math.round(len / 3.4)) };
}
/** The glass in the slanted wall on one floor. u0 and u1 are metres along the wall. */
export function slantPanes(city: City, l: Lot, level: number): Pane[] {
  if (level < 0 || level >= l.floors) return [];
  const { len, bays } = slantOf(l), y = GROUND_FLOOR + (level - 1) * FLOOR; return panes(facadeOf(city, l)[1], 0, len, bays, level ? y : 0, level ? y + FLOOR : GROUND_TOP);
}
