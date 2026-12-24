import type { Skin } from './kit';

/**
 * Looks for a room, each a wall and a floor that belong together, with the ceiling and light that go with them.
 * A room decorator may add trim to suit: the clubs do, going by `id`.
 */
export interface Theme extends Skin { id: 'neon' | 'deco' | 'rave'; name: string }
export const CLUB_THEMES: Theme[] = [
  { id: 'neon', name: 'Neon dive', wall: { tex: 'plaster', color: 0x2a5a68, scale: 3 }, floor: { tex: 'checker', color: 0x8c8c96, scale: 1.2 }, ceil: { tex: 'white', color: 0x0c0c12 }, glow: 0.46 },
  { id: 'deco', name: 'Gold art deco', wall: { tex: 'deco', scale: 1.5 }, floor: { tex: 'checker', color: 0x6e6058, scale: 1.2 }, ceil: { tex: 'white', color: 0x18120e }, glow: 0.5 },
  { id: 'rave', name: 'Industrial rave', wall: { tex: 'blockwork', color: 0x6c6880, scale: 1.8 }, floor: { tex: 'plate', color: 0x5c5a68, scale: 1.6 }, ceil: { tex: 'metal', color: 0x2a2a34, scale: 3 }, glow: 0.46 },
];
