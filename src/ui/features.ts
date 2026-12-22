import type { Actor } from '../game/actors';
import type { Game } from '../game/game';
import type { Biz, Person } from '../sim/sim';
import type { Panel, Row, View } from './panel';
import type { Tone } from './tone';
import { craftScreen } from './craft';
import { fedsScreen } from './feds';
import { gamblingScreen } from './gambling';
import { heistScreen } from './heist';
import { needsScreen } from './needs';
import { politicsScreen } from './politics';
import { streetScreen } from './street';

/** What a feature adds to the screens. Rows are asked for again after every click. All are optional. */
export interface Screen {
  /** A tab of its own on the phone. Leave it out, or return null from `show`, when there is nothing to see yet. */
  tab?: { name: string; tone: Tone; show?(g: Game): boolean; rows(g: Game, panel: Panel): Row[] };
  /** The whole screen for talking to somebody who belongs to this feature. The first to answer gets it. */
  meet?(g: Game, a: Actor): View | null;
  /** Rows for talking to somebody in the street or in a building. */
  talk?(g: Game, p: Person, a: Actor): Row[];
  /** Rows for a shop, with its owner. The player's own places come here too. */
  shop?(g: Game, b: Biz, p: Person, panel: Panel): Row[];
  /** Rows for the bank's counter. */
  bank?(g: Game, panel: Panel): Row[];
  /** Short lines above the health bar, such as a timer. */
  hud?(g: Game): { text: string; tone?: Tone }[];
}
export const SCREENS: Screen[] = [needsScreen, heistScreen, fedsScreen, craftScreen, streetScreen, gamblingScreen, politicsScreen];
