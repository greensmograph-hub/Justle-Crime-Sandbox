import type { Game } from '../game/game';
import { HANGOUTS, answer, denOf, hallOf, hustlers, posting, postText } from '../sim/hangouts';
import { riseOf } from '../sim/rise';
import { jobOf, laidUp } from '../sim/rough';
import type { Sim } from '../sim/sim';
import { knownCrew } from '../sim/unlocks';
import { lotOf, lotPoint } from '../world/city';
import type { Screen } from './features';
import { crewChips, crewTone } from './rise';
import type { Row } from './panel';

const mark = (g: Game, place: number) => () => { const lot = lotOf(place); g.waypoint = { ...lotPoint(g.city.lots[lot], 0), label: g.sim.directions(lot) }; return 'Marked on your map.'; };
/** The local board, for a computer's desktop and the phone's Online page. */
export function boardRows(sim: Sim): Row[] {
  const c = posting(sim), known = hustlers(sim).filter(q => knownCrew(sim, q.corner));
  return [{ h: 'Local board', tone: 'net' }, ...(c ? [{ p: postText(sim, c) }, { label: `Write back to ${c.hustle}`, main: true, note: 'Looking for work', run: () => answer(sim, c) }] : [{ p: 'Lost cats, a drum kit for sale, somebody selling a car with no doors. Nothing for you.' }]),
    ...(known.length ? [{ p: `You have written to ${known.map(q => q.hustle).join(', ')}.` }] : [])];
}
/** The hustle crews the player knows, and the way to both hangouts, for the Rivals tab. */
export function hangoutRows(g: Game): Row[] {
  const { sim } = g, known = hustlers(sim).filter(c => knownCrew(sim, c.corner)), corner = sim.state.x.rivals.crews.some(c => !c.hustle && c.state === 'here' && knownCrew(sim, c.corner)), rows: Row[] = [];
  if (corner && hallOf(sim) >= 0) rows.push({ label: HANGOUTS.poolhall, note: `Corner crews are there evenings · ${sim.directions(lotOf(hallOf(sim)))}`, run: mark(g, hallOf(sim)) });
  if (known.length) {
    rows.push({ h: 'Hustle crews', n: known.length }, { tiles: known.map(c => ({ label: sim.name(sim.state.people[c.boss]), note: riseOf(sim, c)?.name || `"${c.hustle}"`, tone: riseOf(sim, c) ? crewTone(riseOf(sim, c)!) : undefined, chips: riseOf(sim, c) ? crewChips(sim, c, riseOf(sim, c)!) : jobOf(sim, c) ? [{ text: 'On a job', tone: 'goal' as const }] : laidUp(sim, c) ? [{ text: 'Lying low', tone: 'bad' as const }] : [{ text: 'Digital work' }], detail: 'Find them at the gaming den after noon. Mark it on your map.', run: mark(g, denOf(sim)) })) });
    if (denOf(sim) >= 0) rows.push({ label: HANGOUTS.gameden, note: sim.directions(lotOf(denOf(sim))), run: mark(g, denOf(sim)) });
  }
  return rows;
}
export const hangoutsScreen: Screen = { page: { Online: g => (posting(g.sim) || hustlers(g.sim).some(c => knownCrew(g.sim, c.corner)) ? boardRows(g.sim) : []) } };
