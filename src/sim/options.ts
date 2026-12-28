/** What a new game lets you choose. Plain data, so the menu, the simulation and the tests agree. */
import type { MapKind } from '../world/terrain';
import type { ArrestLevel } from './needs';
export type Level = 0 | 1 | 2;
export interface Options {
  /** The shape of the land. */
  map: MapKind;
  /** Set on games whose hills ring the city. Older saves leave it out and keep their streets as they were. */
  ring?: boolean;
  /** Set on games that have branch banks and check cashers. Older saves leave it out, for the same reason. */
  banks?: boolean;
  /** Set on games whose city has suburbs, skyscrapers, chains and a street life of its own. Older saves leave it out, for the same reason. */
  variety?: boolean;
  /** Set on games with chain link round the back yards. Older saves leave it out, for the same reason. */
  fenced?: boolean;
  /** Set on games whose shops are named in many styles. Older saves leave it out and keep the names they know. */
  branded?: boolean;
  /** Set on games with a county outside town, where the suburbs are. Older saves leave it out and keep the suburbs they have. */
  country?: boolean;
  /** Set on games whose county has an airfield. Older saves leave it out and keep their farm there. */
  airport?: boolean;
  /** Set on games with a self-storage building. Older saves leave it out, so nothing in their city changes. */
  storage?: boolean;
  /** How many city detectives there are, 1 to 3. Older saves leave it out, and have one. */
  detectives?: number;
  /** How hard an arrest hits. */
  arrest: ArrestLevel;
  /** Blocks along each side of the city. */
  size: number;
  /** Cash in your pocket and money in the bank on day one. */
  cash: number; bank: number;
  rivals: Level; police: Level;
  /** Real seconds of play in one day. Can be changed during a game, since the city keeps time in game hours. */
  day: number;
  /** Set once a game has the slower clock. A save without it that was on the old 8 minute default moves to 12. */
  clock?: boolean;
  /** Share of the corners that wins. */
  win: number;
}
export const DEFAULTS: Options = { map: 'classic', arrest: 'medium', size: 7, cash: 180, bank: 0, rivals: 1, police: 1, day: 720, clock: true, win: 0.5 };
/** The lengths of a day on offer, for a new game and in the phone's settings. */
export const DAY_LENGTHS = [{ value: 480, name: 'Short', note: '8 minutes a day' }, { value: 720, name: 'Normal', note: '12 minutes a day' }, { value: 1080, name: 'Long', note: '18 minutes a day' }];
/** shops: what each gang starts with. push: how fast it grows, angers and raids. */
export const RIVALS = [
  { shops: 3, hostility: 10, cash: 800, push: 0.5, raidDay: 8 },
  { shops: 5, hostility: 25, cash: 1500, push: 1, raidDay: 4 },
  { shops: 8, hostility: 40, cash: 3000, push: 1.5, raidDay: 3 },
] as const;
/** heat: how much each crime draws. cool: how fast it fades. */
export const POLICE = [{ heat: 0.6, cool: 1.5 }, { heat: 1, cool: 1 }, { heat: 1.5, cool: 0.7 }] as const;
