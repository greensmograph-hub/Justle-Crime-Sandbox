/**
 * The story of a game from the new game steps, told in short calls and scenes. A plot is data: an opening, beats that come up
 * when their moment does, and closing lines for the end screen. The plots are in src/sim/plots/, one file a scenario.
 */
import type { Sim } from './sim';
import type { Length } from './lengths';
import { GROW_HOUSE } from './plots/growHouse';

type Words = string | ((sim: Sim) => string);
export interface Beat {
  id: string; /** Who is calling, or what this is. */ from: Words; text: Words;
  /** Its moment has come. Left out, it comes up at once. */ when?(sim: Sim): boolean;
  /** What it changes, as it is heard. */ then?(sim: Sim): void;
}
export interface Plot {
  title: string; /** Said before the game is chosen. */ blurb: string; beats: Beat[]; closing(sim: Sim): string[];
  /** What is true of the city from the start. */ setup?(sim: Sim): void;
}
export const PLOTS: Record<string, Record<Length, Plot>> = { weed: GROW_HOUSE };

export const plotOf = (sim: Sim): Plot | undefined => { const run = sim.state.x.scenario; return PLOTS[run.id]?.[run.length ?? 'quick']; };
const say = (sim: Sim, w: Words) => (typeof w === 'string' ? w : w(sim));
export interface Scene { from: string; text: string }
/** The next thing to be told, if its moment has come. Telling it happens once. Games begun before there were stories have none. */
export function nextScene(sim: Sim): Scene | null {
  const run = sim.state.x.scenario, told = run.told;
  if (!told || run.won || run.lost) return null;
  const beat = plotOf(sim)?.beats.find(b => told[b.id] === undefined && (b.when?.(sim) ?? true));
  if (!beat) return null;
  told[beat.id] = sim.state.day;
  const scene = { from: say(sim, beat.from), text: say(sim, beat.text) };
  beat.then?.(sim);
  sim.report(`${scene.from}: ${scene.text}`);
  return scene;
}
