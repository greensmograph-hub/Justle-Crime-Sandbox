/** Which scenario a game was started as from the new game steps, if any. What each one sets up is in src/game/scenarios.ts. */
import type { Feature } from './features';

export interface ScenarioRun {
  id: string;
  /** The clock when it started, in hours. */ from: number;
  /** The day its goal was reached, counting the first as 1. 0 until then. */ won: number;
}
export const scenario = { fresh: (): ScenarioRun => ({ id: '', from: 0, won: 0 }) } satisfies Feature<ScenarioRun>;
