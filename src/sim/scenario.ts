/** Which scenario a game was started as from the new game steps, if any. What each one sets up is in src/game/scenarios.ts. */
import { clamp } from '../core/rng';
import { money } from '../core/money';
import type { Feature } from './features';
import type { Length } from './lengths';
import { evalCondition, renderText } from './scenarioBlocks';
import { eventBend, tickScenarioEventsDay, tickScenarioEventsHour } from './scenarioEvents';
import type { ActiveEventState, EncounterState, EventTracker, PendingWaypoint, RecurringState } from './scenarioTypes';
import type { Sim } from './sim';

export interface ScenarioRun {
  id: string;
  /** The clock when it started, in hours. */ from: number;
  /** The day its last goal was reached, counting the first as 1. 0 until then. */ won: number;
  /** How long a game was chosen, see lengths.ts. Missing in saves from before there was a choice, which are quick. */ length?: Length;
  /** The first goal's sum, kept so a game keeps the goal it started with. */ want?: number;
  /** Goals reached so far. */ done?: number;
  /** The day the run was lost, which ends it. */ lost?: number;
  /** The end screen is still to be shown. */ show?: boolean;
  /** The story, see plot.ts: the day each part of it was told. Missing in games begun before there were stories. */ told?: Record<string, number>;
  /** Legacy & shared story fields kept for mid-run save compatibility. */
  kin?: string; locked?: number; target?: number; leash?: number; agent?: { lot: number; down: number };
  /** Gang that must fall in the city war (cannot be satisfied by alliance alone). */
  mustFall?: number;
  /** Named gangs and places saved by scenario effects. */
  gangs?: Record<string, number>;
  places?: Record<string, number>;
  flags?: Record<string, boolean>;
  /** Repeating daily effects started by scenario beats or events. */
  recurring?: RecurringState[];
  /** Active street encounters placed by scenario beats or events. */
  encounters?: Record<string, EncounterState>;
  /** Active and past scenario world events. */
  events?: ActiveEventState[];
  eventLog?: Record<string, EventTracker>;
  /** Sim hour when each goal id was completed (for `onGoal` event triggers). */
  goalDoneAt?: Record<string, number>;
  /** Phone scenes queued by events (drained by nextScene). */
  queuedScenes?: { from: string; text: string }[];
  /** Waypoints queued by sim-side effects (applied on the street). */
  pendingWaypoints?: PendingWaypoint[];
  /** Rendered end line saved when a lose rule triggers. */
  loseEndLine?: string;
  /** If the scenario started the player in an apartment unit instead of the ground-floor safehouse. */
  homeUnit?: number;
}

/** Runs repeating daily scenario effects, plus legacy `leash` for mid-run saves from before JSON scenarios. */
export function runScenarioDay(sim: Sim) {
  const r = sim.state.x.scenario;
  if (r.recurring?.length) {
    for (let i = r.recurring.length - 1; i >= 0; i--) {
      const q = r.recurring[i];
      if (q.stopWhen && evalCondition(sim, q.stopWhen)) {
        r.recurring.splice(i, 1);
        if (q.id === 'leash') delete r.leash;
        continue;
      }
      if (sim.state.day - q.lastDay < q.everyDays) continue;
      q.lastDay = sim.state.day;
      if (q.id === 'leash') r.leash = sim.state.day;
      if (q.kind === 'cashShare') {
        const share = q.share ?? 0.1;
        const max = q.max ?? 400;
        const n = Math.min(max, Math.floor((sim.state.dirty * share) / 5) * 5);
        if (n >= 5) {
          sim.state.dirty -= n;
          sim.say(renderText(sim, q.message, { amount: n }), q.tone ?? 'bad');
        }
      } else if (q.kind === 'heat') {
        const delta = q.amount ?? 5;
        const d = sim.district(sim.city.home);
        sim.state.heat[d] = clamp(sim.state.heat[d] + delta, 0, 100);
        if (q.message) sim.say(renderText(sim, q.message, { amount: delta }), q.tone ?? 'bad');
      }
    }
  } else if (r.leash !== undefined && !r.agent?.down && sim.state.day - r.leash >= 3) {
    // Legacy save fallback for War For The City saves created before JSON scenarios.
    r.leash = sim.state.day;
    const n = Math.min(400, Math.floor((sim.state.dirty * 0.1) / 5) * 5);
    if (n >= 5) {
      sim.state.dirty -= n;
      sim.say(`Agent Kroll sent somebody for their share: ${money(n)}`, 'bad');
    }
  }
  tickScenarioEventsDay(sim);
}

export const scenario = {
  fresh: (): ScenarioRun => ({ id: '', from: 0, won: 0 }),
  hour: tickScenarioEventsHour,
  day: runScenarioDay,
  bend: (sim, what, _p, lot) => eventBend(sim, what, lot),
} satisfies Feature<ScenarioRun>;
