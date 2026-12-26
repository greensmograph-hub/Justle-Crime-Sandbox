/** What a player has done with a game, for a screen at the end of a goal or of the story. */
import { money } from '../core/money';
import { turf } from './sim';
import type { Sim } from './sim';
import { backed, called, stageName } from './rise';
import { aftermath } from './war';
import { pastBosses, runOver } from './endings';

const WAR_END = { won: 'Won', lost: 'Lost', settled: 'Settled' } as const;
export function runRecord(sim: Sim): [string, string][] {
  const stat = (k: string) => sim.state.stats[k] ?? 0, war = aftermath(sim);
  const crews = backed(sim).map(({ c, r }) => `${called(sim, c).replace(/^the /, 'The ')}, ${stageName(c, r).toLowerCase()}`);
  const rows: [string, string][] = [
    ['Days', `${sim.state.day}`], ['Money made', money(stat('earned'))], ['Cash and bank now', money(sim.state.dirty + sim.state.bank)],
    ['Weed sold', stat('weedSold') ? `${stat('weedSold')} for ${money(stat('weedCash'))}` : ''], ['Taken on corners', stat('cornerCash') ? money(stat('cornerCash')) : ''], ['Rent taken', stat('rentIn') ? money(stat('rentIn')) : ''],
    ['Cars shipped out', stat('exportPay') ? money(stat('exportPay')) : ''], ['Custom car work', stat('carJobPay') ? money(stat('carJobPay')) : ''], ['Won at the races', stat('racing') > 0 ? money(stat('racing')) : ''], ['Gambling houses', stat('gambling') > 0 ? money(stat('gambling')) : ''],
    ['Places of yours', `${sim.owned().length}`], ['Crew', `${sim.crew().length}`], ['Corners held', `${sim.corners(0)} of ${turf(sim.city)}`],
    ['Street crews backed', crews.join('; ')], ['War for the city', war ? `${WAR_END[war.outcome]} on day ${war.day}` : ''], ['Years inside', stat('prisonYears') ? `${stat('prisonYears')}` : ''],
  ];
  // How a run ended, and who had the city before, see endings.ts.
  const end = runOver(sim);
  if (end) rows.push(['Your places', end.places.map(p => p.name).join('; ')], ['Your people', end.crew.map(p => p.name).join(', ')], ['Left with you', end.with.join(', ')], ['Left behind', end.behind.join(', ')],
    ['Cash taken along', end.money.carried === undefined ? '' : money(end.money.carried)], ['Money left behind', end.money.stranded === undefined ? '' : money(end.money.stranded)]);
  for (const r of pastBosses(sim)) rows.push(['Before you', `${r.title} on day ${r.days}, ${money(r.money.made)} made`]);
  return rows.filter(([, v]) => v);
}
