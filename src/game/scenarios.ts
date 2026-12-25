/**
 * The scenarios on offer in the new game steps: a set start and goals in an ordinary game, which carries on once they are
 * met. Each takes its set-up and first goal from the test tour's scenario of the same id, so the two stay balanced alike.
 * A longer game goes on to the goals in sim/lengths.ts. To offer another, add it to OFFERED.
 */
import { money } from '../core/money';
import { lotPoint } from '../world/city';
import { LATER, LENGTHS, warLost, type Length } from '../sim/lengths';
import type { Level } from '../sim/options';
import type { Sim } from '../sim/sim';
import { aftermath } from '../sim/war';
import { PLOTS, plotOf } from '../sim/plot';
import { scenarioOf } from '../tour/scenarios';
import type { Game } from './game';
import { cousin } from '../sim/story';

const tour = (id: string) => scenarioOf(id)!;
export const OFFERED = [
  {
    id: 'weed', name: 'Grow house', note: 'One planter, a little cash and a goal',
    brief: 'One planter at home, a little cash and a few people who will deal with you. Grow it into an operation, any way you like. The city is still yours to play once your goals are met.',
    kit: '$800 in your pocket, a half-grown planter, a bagging table, supplies for the next crop, a hand truck by the door, an old bicycle with a basket, three shops that will buy (your cousin\'s bar is one) and two people ready to work for you.',
    cash: 800, rivals: 0 as Level,
  },
] as const;
export const offered = (id: string) => OFFERED.find(s => s.id === id);

/** The first goal before it was raised, for games begun then. */
const FIRST_GOAL_WAS = 3000;
/** Makes a new game into this scenario: what is true of the city. Call before the street is built. */
export function setUpScenario(sim: Sim, id: string, length: Length = 'quick') {
  if (!offered(id)) return;
  tour(id).start.sim?.(sim);
  sim.state.x.scenario = { id, from: sim.now(), won: 0, length, want: tour(id).goal.want, done: 0, told: {}, kin: cousin(sim)?.first };
  PLOTS[id]?.[length].setup?.(sim);
}
/** A run's name: its story's, or the scenario's for a game begun before there were stories. */
export const runName = (sim: Sim) => (sim.state.x.scenario.told && plotOf(sim)?.title) || offered(sim.state.x.scenario.id)!.name;
/** And what is on the street: where the player stands and what is waiting outside. */
export function setScenarioStreet(g: Game) {
  const id = g.sim.state.x.scenario.id;
  if (offered(id)) { tour(id).start.place(g); g.sim.feed.length = 0; }
}

export const firstGoal = (id: string) => `Sell ${money(tour(id).goal.want)} of weed`;
/** What a length asks for, in one line, for the new game steps. */
export const goalLine = (id: string, length: Length) => `${firstGoal(id)}${LENGTHS[length].after}`;
const lengthOf = (sim: Sim): Length => sim.state.x.scenario.length ?? 'quick';
const wantOf = (sim: Sim) => sim.state.x.scenario.want ?? FIRST_GOAL_WAS;
/** The goal being worked on: its words, whether it is met and what to do about it. */
function current(sim: Sim) {
  const run = sim.state.x.scenario, done = run.done ?? 0;
  if (done) return LATER[done - 1];
  const { goal } = tour(run.id), want = wantOf(sim);
  return { text: `Sell ${money(want)} of weed`, met: () => goal.have(sim) >= want, hint: () => `${goal.show(goal.have(sim))} so far` };
}
/** The goal to show on screen, while one is still to be met. */
export function scenarioGoal(sim: Sim): { text: string; hint: string } | null {
  const run = sim.state.x.scenario;
  if (!offered(run.id) || run.won || run.lost) return null;
  const now = current(sim);
  return { text: now.text, hint: now.hint(sim) };
}
/** Moves on as goals are met, saying so once. 'next' when a new goal has come up, 'end' when the run is over. */
export function watchScenario(sim: Sim): 'next' | 'end' | null {
  const run = sim.state.x.scenario, s = offered(run.id);
  if (!s || run.won || run.lost) return null;
  const goals = LENGTHS[lengthOf(sim)].goals, day = () => Math.floor((sim.now() - run.from) / 24) + 1;
  let moved = false;
  while ((run.done ?? 0) < goals && current(sim).met(sim)) { run.done = (run.done ?? 0) + 1; moved = true; }
  if (run.done === goals) {
    run.won = day(); run.show = true;
    sim.say(`${runName(sim)} complete: ${endLine(sim)}. The city is still yours. Carry on.`, 'good');
    return 'end';
  }
  if (goals === 3 && warLost(sim)) { run.lost = day(); run.show = true; sim.say(`${runName(sim)}: the war is lost, and with it the run. The city is still yours to play.`, 'bad'); return 'end'; }
  if (moved) sim.say(`Next goal: ${current(sim).text.toLowerCase()}`, 'good');
  return moved ? 'next' : null;
}
/** How a finished run went, to follow its name. */
export function endLine(sim: Sim): string {
  const run = sim.state.x.scenario;
  if (run.lost) return `the war for the city was lost on day ${run.lost}`;
  const what = { quick: `you sold ${money(wantOf(sim))} of weed`, medium: 'you raised a small gang', full: aftermath(sim)?.outcome === 'settled' ? 'you forced a settlement in the war for the city' : 'you won the war for the city' }[lengthOf(sim)];
  return `${what} by day ${run.won}`;
}
/** Marks the nearest corner crew on the map, when a new goal is to back one and none is yet. */
export function pointTheWay(g: Game) {
  const s = g.sim.state;
  if ((s.x.scenario.done ?? 0) !== 1 || s.x.scenario.won || Object.keys(s.x.rise.crews).length) return;
  const at = g.player, spots = s.x.rivals.crews.filter(c => !c.hustle && c.state === 'here').map(c => lotPoint(g.city.lots[c.lot], 2)).sort((a, b) => (a.x - at.x) ** 2 + (a.z - at.z) ** 2 - ((b.x - at.x) ** 2 + (b.z - at.z) ** 2));
  if (spots[0]) g.waypoint = { ...spots[0], label: 'A corner crew' };
}
