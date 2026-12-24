/**
 * A stolen car gets hotter the longer it is kept. This is the clock and the odds; src/game/hotcar.ts is what police do
 * about it in the street. A bought car never has a record. Trackers and wanted cars can read `hotStage`.
 */
import type { Result, Sim } from './sim';
import { money } from '../core/money';
import { ROUTES } from './routes';

/** Hours are game hours, 20 real seconds each on the normal day length. */
export const HOTCAR = {
  /** Hours after taking it that it is reported, police are looking for it, and every patrol wants it. A theft somebody saw starts at the first. */
  listed: 3, hot: 8, burning: 16,
  /** Hours a respray takes off the clock. A car gets one. */ respray: 10,
  /** By stage: odds each second that an officer close by knows it, */ spot: [0, 0.03, 0.1, 0.3],
  /** odds each hour that it is towed from the street, */ street: [0, 0, 0.03, 0.2],
  /** or from outside one of the player's places, and the heat that brings to the door. */ place: [0, 0.03, 0.15, 0.5], door: 20,
  /** Thefts in a district, forgotten one a day, before it gets an extra officer and cars with alarms. */ watch: 2, alarm: 0.3, most: 0.75,
};
/** The record on a stolen car: when it was taken, in `sim.now()` hours. */
export interface HotCar { since: number; sprayed?: boolean; /** Carried over from an older save and not yet warned about. */ old?: boolean }
export type Stage = 0 | 1 | 2 | 3;
export function hotStage(sim: Sim, h: HotCar, seen = false): Stage {
  const age = Math.max(sim.now() - h.since, seen ? HOTCAR.listed : 0);
  return age >= HOTCAR.burning ? 3 : age >= HOTCAR.hot ? 2 : age >= HOTCAR.listed ? 1 : 0;
}
const ok = (text: string): Result => ({ ok: true, text }), no = (text: string): Result => ({ ok: false, text });
/** New paint and plates. It buys time and no more. The caller forgets whoever saw it taken. */
export function sprayHot(sim: Sim, h: HotCar): Result {
  if (h.sprayed) return no('It has had one set of new plates already. Another would fool nobody.');
  if (sim.state.dirty < ROUTES.respray) return no(`You need ${money(ROUTES.respray)}.`);
  sim.state.dirty -= ROUTES.respray; winBack(sim, h); h.sprayed = true;
  return ok('New paint, new plates. It buys you some time.');
}
export function winBack(sim: Sim, h: { since: number }) { h.since = sim.now() - Math.max(0, sim.now() - h.since - HOTCAR.respray); }

export interface HotCars { /** By district. */ thefts: number[] }
const count = (sim: Sim, district: number) => sim.state.x.hotcar.thefts[district] ?? 0;
export function noteTheft(sim: Sim, district: number) { const t = sim.state.x.hotcar.thefts; for (let i = t.length; i <= district; i++) t[i] = 0; t[district]++; }
export const watched = (sim: Sim, district: number) => count(sim, district) >= HOTCAR.watch;
export const alarmOdds = (sim: Sim, district: number) => Math.min(HOTCAR.most, Math.max(0, count(sim, district) - HOTCAR.watch + 1) * HOTCAR.alarm);
export const hotcar = {
  fresh: (): HotCars => ({ thefts: [] }),
  day(sim: Sim) { const x = sim.state.x.hotcar; x.thefts = x.thefts.map(n => Math.max(0, n - 1)); },
};
