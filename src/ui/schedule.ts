import { SCHEDULE, SHIFTS, clockText, crewUsed, hoursOf, clock, setShift, shiftOf, type Shift } from '../sim/schedule';
import { money, type Person, type Sim } from '../sim/sim';
import type { Row } from './panel';

const NOTES: Record<Shift, string> = {
  day: 'More shops are open to sell to. Nobody is there after dark unless somebody else works nights.',
  night: 'Fewer people see what they do, so it draws less heat, but only the night trades are open to sell to.',
  all: 'Never goes home. Takes up two shifts of your payroll instead of one.',
};
/** On a worker's card: the shift they are on, and the other ones they could be on. */
export function shiftRows(sim: Sim, p: Person): Row[] {
  const now = shiftOf(sim, p), whole = now === 'all' ? sim.wage(p) : sim.wage(p) / SCHEDULE.pay, state = clockText(sim, p);
  return [{ h: 'Shift', n: `${crewUsed(sim) * 2} of ${sim.crewCap() * 2} filled` },
    { row: (Object.keys(SHIFTS) as Shift[]).map(k => ({ label: SHIFTS[k].label, on: k === now, run: () => setShift(sim, p, k) })) },
    { p: `${now === 'all' ? 'Works day and night' : `Works ${clock(hoursOf(sim, p)[0])} to ${clock(hoursOf(sim, p)[1])}, and is ${state}`}, for ${money(sim.wage(p))} a day. ${NOTES[now]}` },
    { tip: `Half a day costs about ${money(whole * SCHEDULE.pay)}, and around the clock about ${money(whole)}. Two people can split a day at the same place: one on days, one on nights. A place with nobody there at night is easier to break into.` }];
}
