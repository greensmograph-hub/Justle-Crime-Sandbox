import { detectivePlay } from './detective';
import { discoverPlay } from './discover';
import { collectPlay } from './collect';
import { animalPlay } from './animals';
import { artPlay } from './art';
import { lifePlay } from './life';
import type { Actor } from './actors';
import type { Furn } from '../sim/sim';
import type { Game, Near, Target } from './game';
import { tasks, type Marker } from './markers';
import { craftPlay } from './craft';
import { juicePlay } from './juice';
import { cashPlay } from './cash';
import { fedsPlay } from './feds';
import { prisonPlay } from './prison';
import { gamblingPlay } from './gambling';
import { heistPlay } from './heist';
import { scoresPlay } from './scores';
import { needsPlay } from './needs';
import { politicsPlay } from './politics';
import { streetPlay } from './street';
import { missionsPlay } from './missions';
import { stashPlay } from './stash';
import { crewPlay } from './crew';
import { frontsPlay } from './fronts';
import { rivalsPlay } from './rivals';
import { nemesisPlay } from './nemesis';
import { sitdownPlay } from './sitdown';
import { meetingPlay } from './meeting';
import { clubsPlay } from './clubs';
import { routesPlay } from './routes';
import { smugglingPlay } from './smuggling';
import { hallPlay } from './hall';
import { wholesalePlay } from './wholesale';
import { cartelPlay } from './cartel';
import { sparklePlay } from './sparkle';
import { dryBuyerPlay } from './drybuyer';
import { schemesPlay } from './schemes';
import { upgradesPlay } from './upgrades';
import { storyPlay } from './story';
import { securityPlay } from './security';
import { postsPlay } from './posts';
import { schedulePlay } from './schedule';
import { guardsPlay } from './guards';
import { muggerPlay } from './mugger';
import { rescuePlay } from './rescue';
import { chatterPlay } from './chatter';
import { hangoutsPlay } from './hangouts';
import { leasePlay } from './lease';
import { talentPlay } from './talent';
import { deliveriesPlay } from './deliveries';
import { pestsPlay } from './pests';
import { dirtPlay } from './dirt';
import { cornersPlay } from './corners';
import { blockScenePlay } from './blockScene';
import { risePlay } from './rise';
import { racesPlay } from './races';
import { carstorePlay } from './carstore';
import { carlotsPlay } from './carlots';
import { fobPlay } from './fob';
import { dollyPlay } from './dolly';
import { bicyclesPlay } from './bicycles';
import { gearPlay } from './gear';
import { renoPlay } from './reno';
import { damageFxPlay } from './damageFx';
import { landlordPlay } from './landlord';
import { visitsPlay } from './visits';
import { walkinPlay } from './walkin';
import { hotcarPlay } from './hotcar';
import { exporterPlay } from './exporter';
import { trackerPlay } from './tracker';
import { carworkPlay } from './carwork';
import { cartroublePlay } from './cartrouble';
import { breakingPlay, type Hittable } from './breaking';
import { atmPlay } from './atm';
import { taxiPlay } from './taxi';
import { flashPlay } from './flash';
import { tunnelPlay } from './tunnel';
import { warPlay } from './war';
import { krollPlay } from './kroll';
import { countyPlay } from './county';
import { airportPlay } from './airport';
import { leavingPlay } from './leaving';
import { storagePlay } from './storage';
import { nightlifePlay } from './nightlife';
import { registrationPlay } from './registration';
import { brokersPlay } from './brokers';
import { infraPlay } from './infra';
import { ownersPlay } from './owners';
import { financePlay } from './finance';
import { legalPlay } from './legal';
import { conciergePlay } from './concierge';
import { bulkBuyersPlay } from './bulkbuyers';
import { sideJobsPlay } from './sidejobs';

/** What a feature does at street level. Hooks run in the order of PLAYS. All are optional. */
export interface Play {
  /** Every frame, after people, cars and doors have moved. */
  step?(g: Game, dt: number): void;
  /** Adds things the player can use from where they stand. */
  targets?(g: Game, near: Near, out: Target[]): void;
  /** What using a piece of furniture does, given where to aim. Return null for furniture that isn't yours, and it works as usual. Boxing it up stays on X unless `alt` is set. */
  furn?(g: Game, f: Furn, at: Pick<Target, 'x' | 'y' | 'z'>): Omit<Target, 'x' | 'y' | 'z'> | null;
  /** A second thing to do to a person in reach, on the X key. The first feature to answer gets it. */
  person?(g: Game, a: Actor): { label: string; act: () => void } | null;
  /** Where the player has something to do for this feature, for the floating markers. */
  markers?(g: Game): Marker[];
  /** A key was pressed that nothing else uses. True if it was wanted. */
  key?(g: Game, code: string): boolean;
  /** The player has just been arrested or knocked out, and is home again. */
  home?(g: Game): void;
  /** Things of this feature's own, out in the world, that can be hit. Those in buildings are found already. */
  breakables?(g: Game): Hittable[];
  /** The player has just done something against the law where they stand, seen or not. */
  crime?(g: Game, severity: number): void;
}
export const PLAYS: Play[] = [needsPlay, flashPlay, detectivePlay, heistPlay, scoresPlay, fedsPlay, prisonPlay, craftPlay, juicePlay, streetPlay, gamblingPlay,
  missionsPlay, stashPlay,
  crewPlay,
  frontsPlay,
  rivalsPlay,
  sitdownPlay, meetingPlay, nemesisPlay, deliveriesPlay,
  clubsPlay, nightlifePlay,
  routesPlay,
  smugglingPlay, hallPlay, wholesalePlay, cartelPlay, sparklePlay, dryBuyerPlay, bulkBuyersPlay, sideJobsPlay,
  schemesPlay,
  upgradesPlay,
  storyPlay,
  politicsPlay,
  securityPlay, cashPlay, schedulePlay, postsPlay, cornersPlay, blockScenePlay, risePlay, warPlay, krollPlay, racesPlay, carstorePlay, carlotsPlay, guardsPlay, muggerPlay, rescuePlay, discoverPlay, chatterPlay, hangoutsPlay, leasePlay, landlordPlay, damageFxPlay, talentPlay, lifePlay, animalPlay, dirtPlay, pestsPlay, artPlay, fobPlay, renoPlay, dollyPlay, bicyclesPlay, gearPlay, visitsPlay, hotcarPlay, tunnelPlay, countyPlay, airportPlay, leavingPlay, taxiPlay, breakingPlay, atmPlay, exporterPlay, trackerPlay, carworkPlay, cartroublePlay, storagePlay, collectPlay, registrationPlay, walkinPlay,   brokersPlay, infraPlay, ownersPlay, financePlay, legalPlay, conciergePlay];

/** Everything to mark in the world: what each feature lists, the general tasks, and the player's own mark. */
export function markers(g: Game): Marker[] {
  const out = [...PLAYS.flatMap(p => p.markers?.(g) ?? []), ...tasks(g)], w = g.waypoint;
  // Whatever the player marked, or was told "marked on your map", unless something above already stands there.
  if (w && !out.some(q => (q.x - w.x) ** 2 + (q.z - w.z) ** 2 < 9)) out.push({ x: w.x, y: 2.2, z: w.z, kind: 'mark' });
  return out;
}
