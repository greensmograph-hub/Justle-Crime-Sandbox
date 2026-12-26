/** Which scenario a game was started as from the new game steps, if any. What each one sets up is in src/game/scenarios.ts. */
import type { Feature } from './features';
import type { Length } from './lengths';
import { leash } from './plots/growHouse';

export interface ScenarioRun {
  id: string;
  /** The clock when it started, in hours. */ from: number;
  /** The day its last goal was reached, counting the first as 1. 0 until then. */ won: number;
  /** How long a game was chosen, see lengths.ts. Missing in saves from before there was a choice, which are quick. */ length?: Length;
  /** The first goal's sum, kept so a game keeps the goal it started with. */ want?: number;
  /** Goals reached so far. */ done?: number; /** The day the game's war was lost, which ends a full run. */ lost?: number;
  /** The end screen is still to be shown. */ show?: boolean;
  /** The story, see plot.ts: the day each part of it was told. Missing in games begun before there were stories. */ told?: Record<string, number>;
  /** What a story keeps: the cousin's name, the gang locked up or the one to bring down, when the rogue agent last took a share, and where they are. */
  kin?: string; locked?: number; target?: number; leash?: number; agent?: { lot: number; down: number };
}
export const scenario = { fresh: (): ScenarioRun => ({ id: '', from: 0, won: 0 }), day: leash } satisfies Feature<ScenarioRun>;
