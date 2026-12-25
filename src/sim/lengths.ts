/**
 * How long a game from the new game steps runs. Every length starts with the scenario's own first goal, and the longer ones
 * go on to goals that any production chain can reach: a street crew raised to a small gang, then the war for the city.
 */
import { RISE, STAGES, backed, bossOfCrew, called, growthOf, stageName } from './rise';
import type { Sim } from './sim';
import { WAR, aftermath, barred, forces, warNow } from './war';

export type Length = 'quick' | 'medium' | 'full';
export const LENGTHS: Record<Length, { name: string; goals: number; after: string }> = {
  quick: { name: 'Quick', goals: 1, after: '' },
  medium: { name: 'Medium', goals: 2, after: ', then raise a street crew into a small gang' },
  full: { name: 'Full', goals: 3, after: ', raise a street crew into a small gang, then take the war for the city' },
};
export const LENGTH_KEYS = Object.keys(LENGTHS) as Length[];

export interface LaterGoal { text: string; met(sim: Sim): boolean; /** The next thing to do. */ hint(sim: Sim): string }
const cap = (s: string) => s[0].toUpperCase() + s.slice(1);
const mine = (sim: Sim) => backed(sim).filter(({ c, r }) => !c.hustle && r.standing === 'with').sort((a, b) => b.r.stage - a.r.stage || b.r.grown - a.r.grown);

function raising(sim: Sim): string {
  const q = mine(sim)[0];
  if (!q) {
    const ready = sim.state.x.rivals.crews.find(c => !c.hustle && c.state === 'here' && !backed(sim).some(b => b.c === c) && bossOfCrew(sim, c).rel >= RISE.trust);
    return ready ? `Talk to ${bossOfCrew(sim, ready).first} and offer to help their crew grow` : 'Find a crew on a street corner and get to know their leader';
  }
  const { c, r } = q, g = growthOf(sim, c, r), who = cap(called(sim, c));
  if (g.why) return `${who}: ${g.why}${r.care < 0.5 ? '. Tip them or supply them' : ''}`;
  return `${who}: ${stageName(c, r).toLowerCase()}, ${Math.round(r.grown)}% of the way to ${STAGES.street[r.stage + 1].toLowerCase()}`;
}

export const GANG_GOAL: LaterGoal = {
  text: 'Raise a street crew to a small gang',
  met: sim => mine(sim).some(q => q.r.stage === 2) || !!warNow(sim) || !!aftermath(sim),
  hint: raising,
};
export const WAR_GOAL: LaterGoal = {
  text: 'Win the war for the city, or force a settlement',
  met: sim => { const a = aftermath(sim); return !!a && a.outcome !== 'lost'; },
  hint: sim => {
    const w = warNow(sim); if (w) return `The war is on, day ${sim.state.day - w.since + 1} of ${WAR.days}. Follow it under Rivals on your phone`;
    const f = forces(sim)[0]; if (!f) return raising(sim);
    if (f.needs.length) return `${cap(called(sim, f.c))} need ${f.needs.join(' and ')}${f.needs.includes('guns and bats from you') ? ' (pawn shops sell them)' : ''}`;
    return barred(sim, f.c, 'you') ?? 'They are ready. Start the war under Rivals on your phone';
  },
};
export const LATER: LaterGoal[] = [GANG_GOAL, WAR_GOAL];
/** A game whose war was lost has no more war to win. */
export const warLost = (sim: Sim) => aftermath(sim)?.outcome === 'lost';
