import { money } from '../core/money';
import { Rng, hashSeed } from '../core/rng';
import { CURB } from '../world/city';
import { ATMS, OUTWARD, type Atm } from '../world/atms';
import type { Site } from './breaking';
import { CASH } from './data';
import type { Feature } from './features';
import type { Sim } from './sim';

/**
 * Robbing cash machines. A crowbar breaks one open (breaking.ts does the blows) and a core drill opens it cleanly. The
 * money is ordinary dirty cash. The risks are a silent alarm, which a signal jammer holds, and a dye cassette that only
 * goes off when the thing is smashed. Paying in and taking out is the bank account: `sim.deposit` and `sim.withdraw`.
 */
export const ATM = {
  /** How many times tougher than shop equipment the cabinet is. */ hard: 3,
  /** What is inside, and days until a robbed machine is back. */ loot: [500, 1500] as [number, number], rest: 4,
  /** Days a robbery is remembered. Each one makes an alarm likelier and leaves less in every machine. */ recent: 7, thinner: 0.8, least: 0.4,
  /** Odds of the alarm, more for each recent robbery, and the most. */ alarm: 0.35, wary: 0.15, mostAlarm: 0.85,
  /** Odds the dye goes off when smashed, and the share of the money it spoils. */ dye: 0.35, spoils: 0.4,
  /** Heat in the district. */ heat: 10,
};
export type AtmNews = { lot: number; kind: 'alarm' | 'jammed' } | { lot: number; kind: 'open'; take: number; dyed: boolean };
export interface Atms {
  /** The day each machine was last robbed, by lot. */ hit: Record<number, number>; /** The days of recent robberies. */ days: number[];
  /** The day each machine's alarm was last rolled. */ tried: Record<number, number>; /** What the street has not been told yet, see game/atm.ts. */ news: AtmNews[];
}

const of = (sim: Sim): Atms => sim.state.x.atm;
export const atmAt = (sim: Sim, lot: number): Atm | undefined => sim.city.atms?.find(a => a.lot === lot);
export const recentRobberies = (sim: Sim) => of(sim).days.filter(d => d > sim.state.day - ATM.recent).length;
export const outOfOrder = (sim: Sim, lot: number) => { const d = of(sim).hit[lot]; return d !== undefined && sim.state.day - d < ATM.rest; };
export const alarmOdds = (sim: Sim) => Math.min(ATM.mostAlarm, ATM.alarm + ATM.wary * recentRobberies(sim));
const dice = (sim: Sim, what: string, lot: number) => new Rng(hashSeed(`atm ${what} ${sim.city.seed} ${sim.state.day} ${lot}`));

/** The first time somebody goes at a machine in a day, it may phone home. A jammer in the pocket holds it, and is used up. */
export function tripAlarm(sim: Sim, lot: number): 'quiet' | 'jammed' | 'alarm' {
  const x = of(sim); if (x.tried[lot] === sim.state.day) return 'quiet'; x.tried[lot] = sim.state.day;
  if (sim.state.x.brokers?.atmBypass) { x.news.push({ lot, kind: 'jammed' }); return 'jammed'; }
  if (!dice(sim, 'alarm', lot).chance(alarmOdds(sim))) return 'quiet';
  const kind = sim.state.bag.jammer > 0 ? (sim.state.bag.jammer--, 'jammed' as const) : 'alarm' as const;
  x.news.push({ lot, kind }); return kind;
}
/** The money comes out on the pavement, or into the player's pockets when it is too little to fill a duffel. */
export function emptyAtm(sim: Sim, lot: number, how: 'smash' | 'drill'): number {
  const a = atmAt(sim, lot); if (!a || outOfOrder(sim, lot)) return 0;
  const x = of(sim), s = sim.state, rng = dice(sim, 'open', lot), thin = Math.max(ATM.least, ATM.thinner ** recentRobberies(sim));
  const bypassed = !!s.x.brokers?.atmBypass;
  if (bypassed) s.x.brokers.atmBypass = false;
  const inside = rng.int(...ATM.loot) * thin, dyed = !bypassed && how === 'smash' && rng.chance(ATM.dye), take = Math.round((inside * (dyed ? 1 - ATM.spoils : 1)) / 10) * 10;
  x.hit[lot] = s.day; x.days = [...x.days.filter(d => d > s.day - ATM.recent), s.day];
  if (take >= CASH.bagMin) { const [nx, nz] = OUTWARD[a.face], k = 0.75 - ATMS.out; s.crates.push({ id: s.nextId++, item: 'cash', furn: null, n: take, x: a.x + nx * k, y: CURB + 0.02, z: a.z + nz * k }); }
  else s.dirty += take;
  sim.crime(sim.district(lot), ATM.heat); sim.bump('earned', take); sim.bump('atms');
  x.news.push({ lot, kind: 'open', take, dyed }); return take;
}
export const takeText = (take: number, dyed: boolean) => `${dyed ? 'A dye pack went off and spoiled some of it. ' : ''}${take >= CASH.bagMin ? `${money(take)} in a duffel on the pavement` : `${money(take)} into your pockets`}`;

/** As something to smash, see breaking.ts. The bank puts a new one in once it has rested. */
export const atmSite: Site = {
  hard: ATM.hard,
  pieces: (sim, lot) => (atmAt(sim, lot) ? [{ kind: 'machine', name: 'cash machine', cost: 0 }] : null),
  pay: (sim, lot) => !outOfOrder(sim, lot),
  struck(sim, lot, blow, by) {
    if (by !== 'player') return;
    if (blow.first) tripAlarm(sim, lot);
    if (blow.destroyed) emptyAtm(sim, lot, 'smash');
  },
};
export const atm = {
  fresh: (): Atms => ({ hit: {}, days: [], tried: {}, news: [] }),
} satisfies Feature<Atms>;
