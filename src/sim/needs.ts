import type { Sim } from './sim';
import type { Feature } from './features';

/** Fatigue, style, and how hard arrests hit. */
export const needs = { fresh: () => ({}) } satisfies Feature<object>;

/** How steady the player's hands are: 1 is normal, lower is clumsy. Every game of dexterity asks this. */
export const dexterity = (_sim: Sim): number => 1;
/** What the player's body is up to right now. */
export const athletic = (_sim: Sim): { sprint: boolean; jump: boolean } => ({ sprint: true, jump: true });
/** How well people take to the player: multiplies trust they gain. 1 is normal. */
export const charm = (_sim: Sim): number => 1;
/** What an arrest costs: the share of cash taken, hours held, and how fast the cuffs go on. */
export const arrestTerms = (_sim: Sim): { fine: number; hours: number; cuffing: number } => ({ fine: 0.3, hours: 3, cuffing: 1 });
