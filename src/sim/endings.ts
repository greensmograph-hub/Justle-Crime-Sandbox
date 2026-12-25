import type { Feature } from './features';
import { backed, called, stageName } from './rise';
import type { Person, Sim } from './sim';
import { WAYS_OUT, aftermath, closeWindow, windowOpen, type Outcome, type WayOut } from './war';

/**
 * How a run ends, or passes on. Nothing here belongs to the war or to any one product: the war's days afterwards are one
 * thing that opens the ways out (`windowOpen`), and any other endgame can open them with `openEndings`. Each way out is an
 * entry in `WAYS_OUT` (war.ts), added with `addWay`. A way that finishes the game calls `endRun`, and the final screen
 * (ui/winScreen.ts) shows the record it leaves. One where the game goes on under somebody else calls `passOn`.
 */
export interface Mate { name: string; role: string }
export interface RunRecord {
  /** Which way it went, such as 'abroad', and the words at the top of the final screen. */ way: string; title: string; text: string;
  /** Days played. */ days: number;
  money: { cash: number; bank: number; /** Taken out of the country, and left in it. */ carried?: number; stranded?: number; /** Everything that ever came in, and from what. */ made: number; by: { from: string; n: number }[] };
  places: { name: string; how: 'home' | 'owned' | 'front' }[];
  crew: Mate[];
  /** Corners held on the map, and the crews the player raised with how far each got. */ corners: number; raised: { name: string; stage: string; standing: string }[];
  war: { outcome: Outcome; by: 'you' | 'crew'; text: string } | null;
  /** Who went along, and who stayed behind. */ with: string[]; behind: string[];
}
export interface EndingsState {
  /** Ways out opened by something other than the war, and until which hour. */ open: { why: string; until: number } | null;
  /** The record of a game that has ended. Null while it goes on. */ over: RunRecord | null;
  /** Records of earlier bosses, in games that passed on to somebody else. */ past: RunRecord[];
}

const of = (sim: Sim): EndingsState => sim.state.x.endings;
export const runOver = (sim: Sim) => of(sim)?.over ?? null;
export const pastBosses = (sim: Sim) => of(sim)?.past ?? [];
export const endingsOpen = (sim: Sim) => !runOver(sim) && (windowOpen(sim) || (!!of(sim)?.open && sim.now() < of(sim).open!.until));
/** For an endgame other than the war: the ways out are on offer for this many hours. */
export function openEndings(sim: Sim, why: string, hours: number) { of(sim).open = { why, until: sim.now() + hours }; }
/** A way out has been taken. Nothing else is offered, and whatever the war's window was waiting to do is dropped. */
export function closeEndings(sim: Sim) { of(sim).open = null; closeWindow(sim); }
/** Puts a way on offer. Safe to call more than once, so it can go in a feature's `ready`. */
export function addWay(way: WayOut) { if (!WAYS_OUT.some(w => w.label === way.label)) WAYS_OUT.push(way); }

const role = (p: Person) => (p.crew === 'idle' || !p.crew ? 'crew' : p.crew);
/** Where the money came from, out of the running totals in `stats`. Weed is counted on its own and taken out of the rest. */
function income(sim: Sim): { from: string; n: number }[] {
  const n = (k: string) => sim.state.stats[k] ?? 0;
  return ([['Weed', n('weedCash')], ['Other sales and jobs', n('earned') - n('weedCash') - Math.max(0, n('racing'))], ['Cars shipped out', n('exportPay')], ['Custom car work', n('carJobPay')], ['Races', n('racing')], ['Gambling houses', n('gambling')], ['Rents', n('rentIn')]] as [string, number][])
    .filter(([, v]) => v >= 1).map(([from, v]) => ({ from, n: Math.round(v) })).sort((a, b) => b.n - a.n);
}
/** The run as it stands, for the final screen. `took` are the ids of the people who leave with the player. */
export function recordRun(sim: Sim, how: { way: string; title: string; text: string; took?: number[] }): RunRecord {
  const s = sim.state, took = new Set(how.took ?? []), crew = sim.crew(), by = income(sim), a = aftermath(sim);
  return {
    way: how.way, title: how.title, text: how.text, days: s.day,
    money: { cash: Math.round(s.dirty), bank: Math.round(s.bank), made: by.reduce((n, q) => n + q.n, 0), by },
    places: sim.owned().map(b => ({ name: sim.lotName(b.lot), how: b.lot === sim.city.home ? 'home' as const : b.status === 'front' ? 'front' as const : 'owned' as const })),
    crew: crew.map(p => ({ name: sim.name(p), role: role(p) })),
    corners: sim.corners(0), raised: backed(sim).map(({ c, r }) => ({ name: called(sim, c), stage: stageName(c, r), standing: r.standing })),
    war: a ? { outcome: a.outcome, by: a.by, text: a.text } : null,
    with: [...took].map(id => sim.name(s.people[id])), behind: crew.filter(p => !took.has(p.id)).map(p => sim.name(p)),
  };
}
/** The game is over. */
export function endRun(sim: Sim, record: RunRecord) { of(sim).over = record; sim.bump('endings'); sim.bump(`ending:${record.way}`); sim.report(record.text); closeEndings(sim); }
/** The player carries on as somebody else. The old boss's record is kept for the final screen. */
export function passOn(sim: Sim, record: RunRecord) { of(sim).past.push(record); sim.bump(`ending:${record.way}`); sim.report(record.text); closeEndings(sim); }

export const endings: Feature<EndingsState> = { fresh: (): EndingsState => ({ open: null, over: null, past: [] }) };
