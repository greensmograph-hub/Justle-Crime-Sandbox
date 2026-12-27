import type { Sim } from './sim';

/** The last things each person said to the player, so that somebody met every day finds something else to say. */
export interface Said { by: Record<number, string[]> }
export const SAID = 12;
export const said = { fresh: (): Said => ({ by: {} }) };

/** Oldest first. */
export const recall = (sim: Sim, who: number): string[] => sim.state.x.said.by[who] ?? [];
export function remember(sim: Sim, who: number, ...lines: string[]) {
  if (!lines.length) return;
  const had = recall(sim, who).filter(t => !lines.includes(t));
  sim.state.x.said.by[who] = [...had, ...lines].slice(-SAID);
}
