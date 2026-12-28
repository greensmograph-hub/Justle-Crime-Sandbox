import type { Game } from '../game/game';
import { driverNote, withRoom, type Room } from '../sim/carstore';
import { lotOf, lotPoint } from '../world/city';
import type { Screen } from './features';

/** Helper rows for sending a car to the player's garages/warehouses. Parked cars themselves live inside each place on the Empire tab (stations.ts). */
export const nearest = (g: Game): Room[] => {
  const far = (q: Room) => { const p = lotPoint(g.city.lots[lotOf(q.place)], 0); return Math.hypot(p.x - g.player.x, p.z - g.player.z); };
  return withRoom(g.sim).sort((a, b) => far(a) - far(b)).slice(0, 3);
};
export const placeNote = (g: Game, q: Room) => `${driverNote(g.sim)}. Room for ${q.free} there`;
export const carstoreScreen: Screen = {};
