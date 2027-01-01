import { detectiveScreen } from './detective';
import { visitsScreen } from './visits';
import type { Actor } from '../game/actors';
import type { Game } from '../game/game';
import type { Biz, Person } from '../sim/sim';
import type { Panel, Row, View } from './panel';
import type { Tone } from './tone';
import { artScreen } from './art';
import { decorScreen } from './decor';
import { landlordScreen } from './landlord';
import { craftScreen } from './craft';
import { cashScreen } from './cash';
import { fedsScreen } from './feds';
import { gamblingScreen } from './gambling';
import { heistScreen } from './heist';
import { needsScreen } from './needs';
import { politicsScreen } from './politics';
import { streetScreen } from './street';
import { picksScreen } from './picks';
import { personaScreen } from './persona';
import { missionsScreen } from './missions';
import { crewScreen } from './crew';
import { gradeScreen } from './grade';
import { frontsScreen } from './fronts';
import { poachScreen } from './poach';
import { rivalsScreen } from './rivals';
import { riseScreen } from './rise';
import { racesScreen } from './races';
import { carstoreScreen } from './carstore';
import { carlotsScreen } from './carlots';
import { dealingScreen } from './dealing';
import { roughScreen } from './rough';
import { scoresScreen } from './scores';
import { cornersScreen } from './corners';
import { shineScreen } from './shine';
import { hangoutsScreen } from './hangouts';
import { leaseScreen } from './lease';
import { namesScreen } from './names';
import { talentScreen } from './talent';
import { clubsScreen } from './clubs';
import { routesScreen } from './routes';
import { smugglingScreen } from './smuggling';
import { hallScreen } from './hall';
import { wholesaleScreen } from './wholesale';
import { cartelScreen } from './cartel';
import { sparkleScreen } from './sparkle';
import { dryBuyerScreen } from './drybuyer';
import { tiedScreen } from './tied';
import { schemesScreen } from './schemes';
import { upgradesScreen } from './upgrades';
import { storyScreen } from './story';
import { risksScreen } from './risks';
import { dollyScreen } from './dolly';
import { bicyclesScreen } from './bicycles';
import { pestsScreen } from './pests';
import { dirtScreen } from './dirt';
import { wellbeingScreen } from './wellbeing';
import { tuneScreen } from './tune';
import { hotcarScreen } from './hotcar';
import { exporterScreen } from './exporter';
import { carworkScreen } from './carwork';
import { taxiScreen } from './taxi';
import { warScreen } from './war';
import { prisonScreen } from './prison';
import type { Action } from './panel';
import { endingsScreen } from './endings';
import { handoverScreen } from './handover';
import { countyScreen } from './county';
import { airportScreen } from './airport';
import { breakingScreen } from './breaking';
import { carjackScreen } from './cartrouble';
import { storageScreen } from './storage';
import { nightlifeScreen } from './nightlife';
import { registrationScreen } from './registration';
import { brokersScreen } from './brokers';
import { ownersScreen } from './owners';
import { financeScreen } from './finance';
import { legalScreen } from './legal';
import { conciergeScreen } from './concierge';
import { bulkBuyersScreen } from './bulkbuyers';
import { sideJobsScreen } from './sidejobs';

export type Page = 'Map' | 'Bag' | 'Empire' | 'Online' | 'People' | 'News' | 'Help';
/** A short section a feature puts beside the big map. */
export interface Side { head: string; notes: string[]; acts: Action[] }
/** What a feature adds to the screens. Rows are asked for again after every click. All are optional. */
export interface Screen {
  /** A tab of its own on the phone. Leave it out, or return null from `show`, when there is nothing to see yet. */
  tab?: { name: string; tone: Tone; show?(g: Game): boolean; rows(g: Game, panel: Panel): Row[] };
  /** The whole screen for talking to somebody who belongs to this feature. The first to answer gets it. */
  meet?(g: Game, a: Actor, panel?: Panel): View | null;
  /** Rows at the end of one of the phone's own pages. Use these first: the phone has room for only a few more tabs. */
  page?: Partial<Record<Page, (g: Game, panel: Panel) => Row[]>>;
  /** Rows on the card of somebody on the payroll. */
  crew?(g: Game, p: Person, panel: Panel): Row[];
  /** Rows at the top of what is known about anybody, under their memories. */
  about?(g: Game, p: Person): Row[];
  /** Rows for talking to somebody in the street or in a building. */
  talk?(g: Game, p: Person, a: Actor): Row[];
  /** Rows for a shop, with its owner. The player's own places come here too. */
  shop?(g: Game, b: Biz, p: Person, panel: Panel): Row[];
  /** Rows for the bank's counter. */
  bank?(g: Game, panel: Panel): Row[];
  /** Short lines above the health bar, such as a timer. */
  hud?(g: Game): { text: string; tone?: Tone }[];
}
export const SCREENS: Screen[] = [detectiveScreen, leaseScreen, namesScreen, needsScreen, heistScreen, fedsScreen, craftScreen, streetScreen, picksScreen, gamblingScreen, personaScreen,
  missionsScreen,
  wellbeingScreen, gradeScreen, crewScreen,
  tiedScreen, frontsScreen,
  rivalsScreen, poachScreen,
  riseScreen, warScreen, endingsScreen, handoverScreen, prisonScreen,
  clubsScreen, nightlifeScreen,
  cornersScreen, shineScreen, racesScreen, carstoreScreen, carlotsScreen, dealingScreen,
  routesScreen,
  smugglingScreen, hallScreen, wholesaleScreen, cartelScreen, sparkleScreen, dryBuyerScreen, bulkBuyersScreen, sideJobsScreen,
  schemesScreen,
  upgradesScreen,
  storyScreen,
  politicsScreen,
  cashScreen,
  risksScreen, roughScreen, hangoutsScreen, talentScreen, dirtScreen, pestsScreen, artScreen, decorScreen, landlordScreen, tuneScreen, dollyScreen, bicyclesScreen, visitsScreen, hotcarScreen, taxiScreen, exporterScreen, carworkScreen, countyScreen, airportScreen, breakingScreen, carjackScreen, storageScreen, registrationScreen,   scoresScreen, brokersScreen, ownersScreen, financeScreen, legalScreen, conciergeScreen];
