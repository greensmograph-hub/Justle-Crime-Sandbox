import type { BizKind } from '../../world/city';
import type { Decorator } from '../kit';

/** Shop floors of the newer business types, by kind. Kept apart from the original shops so both can grow side by side. */
export const TRADES: Partial<Record<BizKind, Decorator>> = {};
