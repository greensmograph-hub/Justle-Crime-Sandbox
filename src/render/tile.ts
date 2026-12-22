import type { Rng } from '../core/rng';

/** Tools for painting one 64 by 64 tile. Paint in light greys where a surface will be tinted. */
export interface Brush {
  g: CanvasRenderingContext2D; rng: Rng;
  fill(color: string, x?: number, y?: number, w?: number, h?: number): void;
  /** Speckle: how many marks, and how strong. */
  noise(n: number, a: number): void;
}
export type Tile = (b: Brush) => void;
