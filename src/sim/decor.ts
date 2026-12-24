import { money } from '../core/money';
import { CLUB_THEMES } from '../interiors/themes';
import type { Paint } from '../render/mesh';
import type { Feature } from './features';
import type { Result, Sim } from './sim';

/** Wall and floor themes for places the player holds, owned or rented. Each is a matching pair, and stays with the place. */
type Surface = Omit<Paint, 'glow'>;
export interface Theme { id: string; name: string; note: string; wall: Surface; floor: Surface; /** A club look's ceiling and light, which only a club room takes. */ ceil?: Surface; glow?: number }
const CLUB_NOTES = { neon: 'Teal walls, checkered floor', deco: 'Black and gold panels, checkered floor', rave: 'Blockwork walls, steel plate floor' };
/** A wall without a `scale` covers it once from floor to ceiling, so that its skirting stays at the floor. Add new looks here. */
export const THEMES: readonly Theme[] = [
  { id: 'fresh', name: 'Fresh paint', note: 'White walls, pale oak boards', wall: { tex: 'plaster', color: 0xf2eee4 }, floor: { tex: 'wood', color: 0xd8b888, scale: 2.4 } },
  { id: 'timber', name: 'Dark timber', note: 'Panelled walls, walnut boards', wall: { tex: 'panel', color: 0x9a6a48, scale: 2.8 }, floor: { tex: 'wood', color: 0x7a5238, scale: 2.4 } },
  { id: 'brick', name: 'Bare brick', note: 'Red brick, polished concrete', wall: { tex: 'brick', color: 0xc8806a, scale: 3 }, floor: { tex: 'sidewalk', color: 0x8c8a86, scale: 3 } },
  { id: 'checker', name: 'Checkerboard', note: 'Mint wall tiles, a black and white floor', wall: { tex: 'tiles', color: 0xb8e0d0, scale: 1.6 }, floor: { tex: 'checker', scale: 1.2 } },
  { id: 'parlour', name: 'Parlour', note: 'Flowered paper, a deep red carpet', wall: { tex: 'wallpaper', color: 0xd8a898 }, floor: { tex: 'rug', color: 0xb05050, scale: 3 } },
  { id: 'marble', name: 'Marble', note: 'Cream panels, marble floor', wall: { tex: 'panel', color: 0xf4ead4, scale: 2.8 }, floor: { tex: 'marble', color: 0xe8e4dc, scale: 2.4 } },
  // The cellar clubs' own looks. Their surfaces are passed on as they are, which is how a club knows the trim that goes with one.
  ...CLUB_THEMES.map(t => ({ ...t, note: CLUB_NOTES[t.id] })),
];
export const themeOf = (id: string | undefined) => THEMES.find(t => t.id === id);

/** `on`: the theme a place wears. `paid`: those bought for it, which it can go back to for nothing. Both by place. */
export interface Decor { on: Record<number, string>; paid: Record<number, string[]> }
export const decor = { fresh: (): Decor => ({ on: {}, paid: {} }) } satisfies Feature<Decor>;

/** Rooms that keep their own surfaces whatever the theme. */
export const keepsOwn = (kind: string) => kind === 'bath' || kind === 'stairs' || kind === 'hut' || kind === 'passage';
export const wornAt = (sim: Sim, place: number) => themeOf(sim.state.x.decor.on[place]);
/** A bigger place takes more paint and flooring. */
export const themePrice = (sim: Sim, place: number) => Math.round((100 + 4 * sim.space(place)) / 50) * 50;
export const hasPaid = (sim: Sim, place: number, id: string) => !!sim.state.x.decor.paid[place]?.includes(id);
/** The places that can be done up: the player's own and the ones they rent. */
export const decorPlaces = (sim: Sim) => sim.owned().filter(b => b.status === 'owned').map(b => b.lot);

/** Puts a theme on a place, or with null puts back what it came with. Cash, once for each theme in each place. */
export function redecorate(sim: Sim, place: number, id: string | null): Result {
  const no = (text: string): Result => ({ ok: false, text }), x = sim.state.x.decor;
  if (!decorPlaces(sim).includes(place)) return no('You need to own or rent the place.');
  if (id === null) { delete x.on[place]; return { ok: true, text: 'Back to how it was.' }; }
  const t = themeOf(id); if (!t) return no('No such look.');
  if (x.on[place] === id) return no('Already like that.');
  const cost = hasPaid(sim, place, id) ? 0 : themePrice(sim, place);
  if (sim.state.dirty < cost) return no(`You need ${money(cost)} in cash.`);
  if (cost) { sim.state.dirty -= cost; (x.paid[place] ??= []).push(id); }
  x.on[place] = id; return { ok: true, text: `${t.name} it is.${cost ? ` That was ${money(cost)}.` : ''}` };
}
