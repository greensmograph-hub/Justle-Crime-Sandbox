import type { RoomKind } from '../../world/interior';
import type { Decorator, Skin } from '../kit';

/**
 * The public side of every business. The room itself, its counter and a few large fixtures are part of the street and
 * always drawn (see `building` in cityMesh). What is added here appears when the player comes close.
 */
export const SHOP_SKINS: Partial<Record<RoomKind, Skin>> = { shop: { wall: { tex: 'plaster' }, floor: { tex: 'tiles' }, glow: 0.95 } };
export const SHOPS: Partial<Record<RoomKind, Decorator>> = {
  shop: k => { if (k.bare || k.plan.lot.biz === 'home') return; k.hang(0.6, 1.3, 2, k.flat(k.rng.pick([0xc8553a, 0x3a7a8a, 0xd8b050]))); },
};
