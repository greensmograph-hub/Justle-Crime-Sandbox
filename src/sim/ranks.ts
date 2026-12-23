import { Rng } from '../core/rng';
import { GANGS, RANKS, type Gang } from './data';
import type { Feature } from './features';
import { outfitOf, shopsOf } from './rivals';
import type { Sim } from './sim';
import { worth } from './story';
import { knownGang } from './unlocks';

/**
 * City rankings: how the player's money, sales, turf and people compare with each gang's. Gangs sell through their shops and
 * people, a little differently every day. What the player sees of a gang is what the street says, so it is rounded.
 */
export interface Ranks {
  /** What each side has sold since the count began, the player first. */ sold: number[];
  /** `sold` at the end of each of the last seven days, oldest first. */ log: number[][];
  /** The player's own sales the last time they were counted. */ seen: number; /** The gangs that were worth more than the player this morning, and all those known then. */ above: Gang[]; known: Gang[];
}
export type Board = 'money' | 'sales' | 'turf' | 'people';
export const BOARDS: Record<Board, { label: string; note: string }> = {
  money: { label: 'Money', note: 'Cash, savings and what their places are worth' }, sales: { label: 'Sales', note: 'What each side sold in the last seven days' },
  turf: { label: 'Corners', note: 'Corners each side controls' }, people: { label: 'People', note: 'Everybody working for each side' },
};
export interface Place { side: 0 | Gang; n: number }
const of = (sim: Sim): Ranks => sim.state.x.ranks, DAYS = 7;

/** What a gang sells in a day, by how many places it has open, how rich the streets are and how many people it has. */
export function takings(sim: Sim, g: Gang): number {
  const o = outfitOf(sim, g); if (o.gone) return 0;
  const shops = shopsOf(sim, g).filter(b => b.status !== 'shut' && !sim.offline(b)).reduce((n, b) => n + RANKS.shop * sim.state.wealth[sim.district(b.lot)], 0), free = o.members.filter(m => m.cell <= sim.now()).length;
  return (shops + RANKS.person * free) * (o.war ? RANKS.war : 1);
}
/** Brings the player's sales up to date. They are kept by the rest of the game as everything ever earned. */
function count(sim: Sim) { const x = of(sim), now = sim.state.stats.earned ?? 0; x.sold[0] += Math.max(0, now - x.seen); x.seen = now; }
/** Two figures are as much as anybody on the street knows. */
const rough = (n: number) => { const p = 10 ** Math.max(0, Math.floor(Math.log10(Math.max(1, n))) - 1); return Math.round(n / p) * p; };
function figure(sim: Sim, side: 0 | Gang, b: Board): number {
  const x = of(sim);
  if (b === 'turf') return sim.corners(side); if (b === 'people') return side ? outfitOf(sim, side).members.length : sim.crew().length + 1;
  if (b === 'sales') return x.sold[side] + (side ? 0 : Math.max(0, (sim.state.stats.earned ?? 0) - x.seen)) - (x.log[0]?.[side] ?? 0);
  return side ? sim.state.gangCash[side] + shopsOf(sim, side).reduce((n, q) => n + sim.buyValue(q), 0) : worth(sim);
}
/** Everybody the player knows of, best first. The player wins a tie. */
export function ranking(sim: Sim, b: Board): Place[] {
  const sides = [0 as const, ...GANGS.filter(g => knownGang(sim, g) && !outfitOf(sim, g).gone)], vague = b === 'money' || b === 'sales';
  return sides.map(side => ({ side, n: side && vague ? rough(figure(sim, side, b)) : Math.round(figure(sim, side, b)) })).sort((p, q) => q.n - p.n || p.side - q.side);
}
export const placeOf = (sim: Sim, b: Board) => ranking(sim, b).findIndex(p => p.side === 0) + 1;
/** Whether there are gangs in town the player has not come across. */
export const hidden = (sim: Sim) => GANGS.some(g => !outfitOf(sim, g).gone && !knownGang(sim, g));
export const nth = (n: number) => ['', 'first', 'second', 'third', 'fourth', 'fifth'][n];

function day(sim: Sim) {
  const x = of(sim), rng = new Rng(sim.state.seed ^ Math.imul(sim.state.day, 0x51f15e5)); count(sim);
  for (const g of GANGS) x.sold[g] += Math.round(takings(sim, g) * rng.range(0.7, 1.3));
  x.log.push([...x.sold]); if (x.log.length > DAYS) x.log.shift();
  // News of passing somebody, or being passed. A gang only just heard of is neither.
  const list = ranking(sim, 'money'), at = list.findIndex(p => p.side === 0), above = list.slice(0, at).map(p => p.side as Gang), all = list.filter(p => p.side).map(p => p.side as Gang);
  const passed = x.above.filter(g => all.includes(g) && !above.includes(g)), behind = above.filter(g => x.known.includes(g) && !x.above.includes(g)), names = (l: Gang[]) => l.map(g => `the ${sim.factionName(g)}`).join(' and ');
  if (passed.length) sim.say(`You are worth more than ${names(passed)} now${at || all.length < 2 ? '' : '. Nobody you know of in this city has more'}`, 'good');
  if (behind.length) sim.say(`${names(behind).replace('the', 'The')} are worth more than you now`, 'bad');
  x.above = above; x.known = all;
}
export const ranks = {
  fresh: state => ({ sold: [0, ...GANGS.map(() => 0)], log: [], seen: state.stats?.earned ?? 0, above: [], known: [] }),
  // The first morning has nothing to compare with, so the count starts from a week of what the gangs usually sell.
  ready(sim) { const x = of(sim); if (x.log.length) return; const usual = [0, ...GANGS.map(g => Math.round(takings(sim, g)))]; x.log = Array.from({ length: DAYS }, (_, i) => usual.map(n => n * i)); x.sold = usual.map(n => n * DAYS); },
  day,
} satisfies Feature<Ranks>;
