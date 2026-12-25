/**
 * The scenarios on offer in the new game steps: a set start and a first goal in an ordinary game, which carries on once the
 * goal is met. Each takes its set-up and goal from the test tour's scenario of the same id, so the two stay balanced
 * alike. To offer another, add it to OFFERED.
 */
import { money } from '../core/money';
import type { Level } from '../sim/options';
import type { Sim } from '../sim/sim';
import { scenarioOf } from '../tour/scenarios';
import type { Game } from './game';

const tour = (id: string) => scenarioOf(id)!;
export const OFFERED = [
  {
    id: 'weed', name: 'Grow house', note: 'One planter, a little cash and a goal',
    brief: 'One planter at home, a little cash and a few people who will deal with you. Grow it into an operation that sells $3,000 of weed, any way you like. After that the city is still yours to play.',
    kit: '$800 in your pocket, a half-grown planter, a bagging table, supplies for the next crop, a hand truck by the door, an old bicycle with a basket, three shops that will buy (your cousin\'s bar is one) and two people ready to work for you.',
    cash: 800, rivals: 0 as Level,
  },
] as const;
export const offered = (id: string) => OFFERED.find(s => s.id === id);

/** Makes a new game into this scenario: what is true of the city. Call before the street is built. */
export function setUpScenario(sim: Sim, id: string) {
  if (!offered(id)) return;
  tour(id).start.sim?.(sim);
  sim.state.x.scenario = { id, from: sim.now(), won: 0 };
}
/** And what is on the street: where the player stands and what is waiting outside. */
export function setScenarioStreet(g: Game) {
  const id = g.sim.state.x.scenario.id;
  if (offered(id)) { tour(id).start.place(g); g.sim.feed.length = 0; }
}
/** The goal to show on screen, while a scenario's is still to be met. */
export function scenarioGoal(sim: Sim): { text: string; hint: string } | null {
  const run = sim.state.x.scenario;
  if (!offered(run.id) || run.won) return null;
  const { goal } = tour(run.id);
  return { text: goal.text, hint: `${goal.show(goal.have(sim))} so far` };
}
/** Says so, once, when the goal is met. */
export function watchScenario(sim: Sim) {
  const run = sim.state.x.scenario, s = offered(run.id);
  if (!s || run.won) return;
  const { goal } = tour(run.id);
  if (goal.have(sim) < goal.want) return;
  run.won = Math.floor((sim.now() - run.from) / 24) + 1;
  sim.say(`${s.name} complete: you sold ${money(goal.want)} of weed by day ${run.won}. The city is still yours. Carry on.`, 'good');
}
