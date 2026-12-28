/**
 * Graffiti on the walls of the city. Each piece is sprayed once, onto a cell of a sheet, when the sheet is laid out, so
 * nothing is drawn during play and the sign shader shows it. The city's seed and the wall's number settle what it is.
 */
import { applyPsxAlphaCutout, generateGraffitiCell } from './graffitiEngine';
import type { Pen } from './signkit';

export type GraffitiKind = 'handstyle' | 'throwup' | 'piece' | 'stencil' | 'roller';
export interface Spray {
  kind: GraffitiKind;
  /** Which wall of the city: two with the same number and kind get the same work. */
  wall: number;
  /** Paint put up on this spot over time: 1 is one clean piece, 3 adds an older one, a buff and a newer tag. */
  layers?: number;
  /** A word and a palette (0 to 5) of the caller's choosing, for when a wall has to say whose it is. */
  word?: string; palette?: number;
  /** How long it has been out in the weather, 0 to 1. */
  wear?: number;
}

/** The lab's settings as they were when it was handed over. */
const SETTINGS = { soft: 0.65, drips: 0.55, pressure: 0.7, fade: 0.3, autoVary: true, kern: 0, skew: -10, bounce: 0.55, flourish: 0.7, pieceBg: 'auto', piece3d: 'auto', pieceFill: 'auto', graphicMode: 'auto', charPick: 'auto', iconPick: 'auto', graphicPlace: 'auto' };

/** A small tag is too fine to spray at its own size: the lab's strokes turn to lumps and specks. So it is sprayed bigger, with
 * a tighter cap and less wear, and brought down. */
const FINE = { soft: 0.3, drips: 0.4, fade: 0.1 }, BIG = 320;

/** Paints one piece of work over the whole of a cell, with a clear background. */
export function spray(g: Pen, w: number, h: number, citySeed: number, { kind, wall, layers = 1, word = '', palette, wear }: Spray) {
  // Tests lay sheets out with no real canvas behind them.
  if (typeof Path2D === 'undefined') return;
  const small = w < BIG, k = small ? BIG / w : 1, c = document.createElement('canvas'); c.width = Math.round(w * k); c.height = Math.round(h * k); const cg = c.getContext('2d', { willReadFrequently: true })!;
  const { seed } = generateGraffitiCell(cg, c.width, c.height, { citySeed, wallIdx: wall, kind, customWord: word, layers, buffMode: 'auto', subStyle: 'auto', paletteMood: palette === undefined ? 'auto' : String(palette), params: { ...SETTINGS, ...(small && FINE), ...(wear !== undefined && { fade: small ? wear * 0.15 : 0.15 + 0.35 * wear }) } });
  // The sign shader has no half-clear paint, so mist and fades become specks that are there or not.
  if (!small) { applyPsxAlphaCutout(cg, w, h, true, seed); g.drawImage(c, 0, 0); return; }
  const d = document.createElement('canvas'); d.width = w; d.height = h; const dg = d.getContext('2d', { willReadFrequently: true })!;
  dg.imageSmoothingQuality = 'high'; dg.drawImage(c, 0, 0, w, h);
  // Brought down, a thin stroke is half clear all over, so it is cut cleanly here, not speckled.
  applyPsxAlphaCutout(dg, w, h, false, seed); g.drawImage(d, 0, 0);
}
