/** Which test tour scenario a game is, if any, and how far it has got. Empty in every ordinary game. The scenarios themselves are in src/tour/scenarios.ts. */
import type { Feature } from './features';

export interface Trial {
  id: string;
  /** The clock when it started, in hours. */ from: number;
  /** Hours into the run at which each task was first met. */ done: Record<string, number>;
}
export const trial = { fresh: (): Trial => ({ id: '', from: 0, done: {} }) } satisfies Feature<Trial>;
