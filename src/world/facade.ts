import type { Layer } from '../render/textures';
import { FLOOR, GROUND_FLOOR, PASSAGE, WALL, hasLobby, lotFrame, type City, type Lot } from './city';

/** Wall and window textures for each district, by building style. */
export const FACADE: Record<string, [Layer, Layer][]> = {
  downtown: [['panel', 'tower'], ['panel', 'panelWin'], ['brick', 'brickWin']], oldtown: [['brick', 'brickWin'], ['brick', 'brickWin'], ['siding', 'sidingWin']],
  projects: [['panel', 'panelWin'], ['brick', 'brickWin'], ['panel', 'panelWin']], industrial: [['metal', 'metalWin'], ['brick', 'brickWin'], ['metal', 'metalWin']], rowhouse: [['siding', 'sidingWin'], ['brick', 'brickWin'], ['siding', 'sidingWin']],
};
/** Where the glass is in each window texture, in 64ths of a tile: left and right edges, then top and bottom. */
const PANES: Partial<Record<Layer, { x: [number, number][]; y: [number, number] }>> = {
  brickWin: { x: [[20, 44]], y: [16, 48] }, sidingWin: { x: [[20, 44]], y: [14, 46] }, panelWin: { x: [[8, 28], [36, 56]], y: [16, 44] },
  tower: { x: [[3, 13], [19, 29], [35, 45], [51, 61]], y: [12, 52] }, metalWin: { x: [[6, 58]], y: [10, 26] },
};
export const styleOf = (city: City, l: Lot) => { const b = city.blocks[l.block]; return b.kind === 'dock' ? 'industrial' : city.districts[b.district].kind; };
export const facadeOf = (city: City, l: Lot) => FACADE[styleOf(city, l)][l.style];
export const baysOf = (l: Lot) => Math.max(1, Math.round(lotFrame(l).w / 3.4));

export interface Pane { u0: number; u1: number; y0: number; y1: number }
function panes(tex: Layer, u0: number, u1: number, reps: number, y0: number, y1: number): Pane[] {
  const p = PANES[tex], w = (u1 - u0) / reps, h = y1 - y0, out: Pane[] = [];
  if (p) for (let i = 0; i < reps; i++) for (const [a, b] of p.x) out.push({ u0: u0 + (i + a / 64) * w, u1: u0 + (i + b / 64) * w, y0: y1 - (p.y[1] / 64) * h, y1: y1 - (p.y[0] / 64) * h });
  return out;
}
/** Stretches of windowed wall beside the street door on ground floors that are not shops. */
export function groundWalls(l: Lot): { u0: number; u1: number; reps: number }[] {
  if (l.biz) return [];
  const { w } = lotFrame(l), runs = hasLobby(l) ? [[WALL, w / 2 - 0.6], [w / 2 + 0.6, w - WALL]] : [[PASSAGE, w - WALL]];
  return runs.map(([u0, u1]) => ({ u0, u1, reps: Math.max(1, Math.round((u1 - u0) / 3)) }));
}
export const GROUND_TOP = 2.9;
/** The glass in the front or back wall of one floor, at real heights, so rooms can see out exactly where the street sees in. */
export function windowsOf(city: City, l: Lot, level: number, back: boolean): Pane[] {
  const tex = facadeOf(city, l)[1], { w } = lotFrame(l);
  if (level === 0) return back ? [] : groundWalls(l).flatMap(r => panes(tex, r.u0, r.u1, r.reps, 0, GROUND_TOP));
  if (level < 0 || level >= l.floors) return [];
  const y = GROUND_FLOOR + (level - 1) * FLOOR;
  return panes(tex, 0, w, baysOf(l), y, y + FLOOR);
}
