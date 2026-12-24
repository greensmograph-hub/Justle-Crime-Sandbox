import type { Feature } from './features';
import type { Result, Sim } from './sim';

/**
 * The player's own names for the places they rent or own. A name goes when the place does: the lease is given up, the
 * place is emptied after an eviction or foreclosure, or somebody else takes it.
 */
export interface Names { places: Record<number, string> }
export const NAME_LENGTH = 28;

const mine = (sim: Sim, place: number) => sim.bizAt(place)?.faction === 0;
export const customName = (sim: Sim, place: number): string | undefined => (mine(sim, place) ? sim.state.x?.names?.places[place] : undefined);
/** An empty name puts the old one back. */
export function rename(sim: Sim, place: number, text: string): Result {
  if (!mine(sim, place)) return { ok: false, text: 'That place is not yours.' };
  const name = text.replace(/\s+/g, ' ').trim().slice(0, NAME_LENGTH).trim(), places = sim.state.x.names.places;
  if (!name) { delete places[place]; return { ok: true, text: `Back to ${sim.lotName(place)}.` }; }
  places[place] = name; return { ok: true, text: `It is called ${name} now.` };
}

export const names = {
  fresh: (): Names => ({ places: {} }),
  hour: sim => { const places = sim.state.x.names.places; for (const k in places) if (!mine(sim, Number(k))) delete places[k]; },
} satisfies Feature<Names>;
