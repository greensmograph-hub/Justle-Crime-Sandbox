import type { Tile } from '../../render/tile';

/** Extra 64px surfaces for these rooms. Each one costs 16 KB of video memory, so add one only when tinting an existing tile won't do. */
export const NIGHTLIFE_TILES = {} satisfies Record<string, Tile>;
