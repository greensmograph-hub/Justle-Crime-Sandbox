/** What a player has done with a game, for a screen at the end of a goal or of the story. */
import { money } from '../core/money';
import { turf } from './sim';
import type { Sim } from './sim';
import { backed, called, stageName } from './rise';
import { aftermath } from './war';

const WAR_END = { won: 'Won', lost: 'Lost', settled: 'Settled' } as const;
export function runRecord(sim: Sim): [string, string][] {
  const stat = (k: string) => sim.state.stats[k] ?? 0, war = aftermath(sim);
  const crews = backed(sim).map(({ c, r }) => `${called(sim, c).replace(/^the /, 'The ')}, ${stageName(c, r).toLowerCase()}`);
  const rows: [string, string][] = [
    ['Days', `${sim.state.day}`], ['Money made', money(stat('earned'))], ['Cash and bank now', money(sim.state.dirty + sim.state.bank)],
    ['Weed sold', stat('weedSold') ? `${stat('weedSold')} for ${money(stat('weedCash'))}` : ''], ['Taken on corners', stat('cornerCash') ? money(stat('cornerCash')) : ''], ['Rent taken', stat('rentIn') ? money(stat('rentIn')) : ''],
    ['Places of yours', `${sim.owned().length}`], ['Crew', `${sim.crew().length}`], ['Corners held', `${sim.corners(0)} of ${turf(sim.city)}`],
    ['Street crews backed', crews.join('; ')], ['War for the city', war ? `${WAR_END[war.outcome]} on day ${war.day}` : ''], ['Years inside', stat('prisonYears') ? `${stat('prisonYears')}` : ''],
  ];
  return rows.filter(([, v]) => v);
}
