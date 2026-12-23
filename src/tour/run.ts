/** Building the world for one check, without a screen. main.ts puts the picture on top. */
import type { Game } from '../game/game';
import { hashSeed } from '../core/rng';
import { me } from '../sim/needs';
import { Sim } from '../sim/sim';
import type { Jump } from './checks';

/** Every jump builds the same city, so a fault seen once can be seen again. */
export const TOUR_SEED = hashSeed('test-tour');
export function tourSim(go: Jump): Sim {
  const sim = new Sim(TOUR_SEED, go.options); me(sim).arrest = go.arrest ?? 'medium';
  // A tour opens every page of the phone, so that each jump can reach the one it is about.
  sim.state.x.unlocks.all = !go.locked;
  go.sim?.(sim); return sim;
}
export function setScene(g: Game, go: Jump) { go.place(g); g.sim.feed.length = 0; }
