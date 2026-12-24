import { CLUB_THEMES } from '../interiors/themes';
import type { Paint } from '../render/mesh';
import type { Item } from './data';
import type { Feature } from './features';
import type { Sim } from './sim';

/**
 * Wall and floor themes for places the player holds, owned or rented. Each is a matching pair, and stays with the place.
 * A new look is a renovation job, with materials and labor: see reno.ts.
 */
type Surface = Omit<Paint, 'glow'>;
export interface Theme { id: string; name: string; note: string; wall: Surface; floor: Surface; /** A club look's ceiling and light, which only a club room takes. */ ceil?: Surface; glow?: number; /** What it takes for a place of ordinary size. */ needs: Partial<Record<Item, number>>; /** How the walls go up: rolled on, or laid piece by piece. */ walls: 'roll' | 'lay' }
type Build = Pick<Theme, 'needs' | 'walls'>;
const CLUB_NOTES = { neon: 'Teal walls, checkered floor', deco: 'Black and gold panels, checkered floor', rave: 'Blockwork walls, steel plate floor' };
const CLUB_BUILD: Record<keyof typeof CLUB_NOTES, Build> = {
  neon: { needs: { paint: 6, tile: 8 }, walls: 'roll' }, deco: { needs: { paint: 4, tile: 8, marble: 2 }, walls: 'lay' }, rave: { needs: { bricks: 10, sheet: 8 }, walls: 'lay' },
};
/** A wall without a `scale` covers it once from floor to ceiling, so that its skirting stays at the floor. Add new looks here. */
export const THEMES: readonly Theme[] = [
  { id: 'fresh', name: 'Fresh paint', note: 'White walls, pale oak boards', wall: { tex: 'plaster', color: 0xf2eee4 }, floor: { tex: 'wood', color: 0xd8b888, scale: 2.4 }, needs: { paint: 6, lumber: 6 }, walls: 'roll' },
  { id: 'timber', name: 'Dark timber', note: 'Panelled walls, walnut boards', wall: { tex: 'panel', color: 0x9a6a48, scale: 2.8 }, floor: { tex: 'wood', color: 0x7a5238, scale: 2.4 }, needs: { lumber: 16, paint: 2 }, walls: 'lay' },
  { id: 'brick', name: 'Bare brick', note: 'Red brick, polished concrete', wall: { tex: 'brick', color: 0xc8806a, scale: 3 }, floor: { tex: 'sidewalk', color: 0x8c8a86, scale: 3 }, needs: { bricks: 16, paint: 2 }, walls: 'lay' },
  { id: 'checker', name: 'Checkerboard', note: 'Mint wall tiles, a black and white floor', wall: { tex: 'tiles', color: 0xb8e0d0, scale: 1.6 }, floor: { tex: 'checker', scale: 1.2 }, needs: { tile: 14, paint: 2 }, walls: 'lay' },
  { id: 'parlour', name: 'Parlour', note: 'Flowered paper, a deep red carpet', wall: { tex: 'wallpaper', color: 0xd8a898 }, floor: { tex: 'rug', color: 0xb05050, scale: 3 }, needs: { paint: 8, lumber: 6 }, walls: 'roll' },
  { id: 'marble', name: 'Marble', note: 'Cream panels, marble floor', wall: { tex: 'panel', color: 0xf4ead4, scale: 2.8 }, floor: { tex: 'marble', color: 0xe8e4dc, scale: 2.4 }, needs: { marble: 6, paint: 4 }, walls: 'lay' },
  // The cellar clubs' own looks. Their surfaces are passed on as they are, which is how a club knows the trim that goes with one.
  ...CLUB_THEMES.map(t => ({ ...t, note: CLUB_NOTES[t.id], ...CLUB_BUILD[t.id] })),
];
export const themeOf = (id: string | undefined) => THEMES.find(t => t.id === id);

/** `on`: the theme a place wears. `paid`: those bought for it before looks took materials, which still need none. Both by place. */
export interface Decor { on: Record<number, string>; paid: Record<number, string[]> }
export const decor = { fresh: (): Decor => ({ on: {}, paid: {} }) } satisfies Feature<Decor>;

/** Rooms that keep their own surfaces whatever the theme. */
export const keepsOwn = (kind: string) => kind === 'bath' || kind === 'stairs' || kind === 'hut' || kind === 'passage';
export const wornAt = (sim: Sim, place: number) => themeOf(sim.state.x.decor.on[place]);
export const hasPaid = (sim: Sim, place: number, id: string) => !!sim.state.x.decor.paid[place]?.includes(id);
/** The places that can be done up: the player's own and the ones they rent. */
export const decorPlaces = (sim: Sim) => sim.owned().filter(b => b.status === 'owned').map(b => b.lot);
