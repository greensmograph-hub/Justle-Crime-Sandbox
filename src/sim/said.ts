import type { Sim } from './sim';

/** The last things each person said to the player, so that somebody met every day finds something else to say. */
export interface Said { by: Record<number, string[]>; /** How many have passed each piece of town talk on today. */ town: { day: number; n: Record<string, number> } }
export const SAID = 12;
export const said = { fresh: (): Said => ({ by: {}, town: { day: 0, n: {} } }) };

export const heard = (sim: Sim, key: string) => { const t = sim.state.x.said.town; return t.day === sim.state.day ? t.n[key] ?? 0 : 0; };
export function passedOn(sim: Sim, key: string) {
  const x = sim.state.x.said; if (x.town.day !== sim.state.day) x.town = { day: sim.state.day, n: {} };
  x.town.n[key] = (x.town.n[key] ?? 0) + 1;
}

/** Oldest first. */
export const recall = (sim: Sim, who: number): string[] => sim.state.x.said.by[who] ?? [];
export function remember(sim: Sim, who: number, ...lines: string[]) {
  if (!lines.length) return;
  const had = recall(sim, who).filter(t => !lines.includes(t));
  sim.state.x.said.by[who] = [...had, ...lines].slice(-SAID);
}
