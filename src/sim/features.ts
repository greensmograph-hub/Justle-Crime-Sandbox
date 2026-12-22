import type { Biz, Faction, State, Sim } from './sim';
import { arms } from './arms';
import { craft } from './craft';
import { feds } from './feds';
import { gambling } from './gambling';
import { heist } from './heist';
import { needs } from './needs';
import { rivals } from './rivals';
import { street } from './street';

/**
 * A part of the simulation that lives in its own file and keeps its own part of the save, at `state.x.<name>`.
 * Hooks run in the order of FEATURES. All are optional apart from `fresh`.
 */
export interface Feature<T extends object> {
  /** What a new game starts with. Old saves get it too, and fields added later are filled in from here. Plain JSON only. */
  fresh(state: State): T;
  /** Once, after a game is made or loaded and every shop is in place, for setup that needs the city. It may find its work already done. */
  ready?(sim: Sim): void;
  /** Once every in-game hour, and once every morning, after the rest of the simulation. */
  hour?(sim: Sim): void; day?(sim: Sim): void;
  /** As time passes, in in-game hours. Called every frame while playing, and in steps of up to an hour when time skips. Keep it cheap. */
  flow?(sim: Sim, hours: number): void;
  /** After a crime raised the heat of a district by this much. */
  crime?(sim: Sim, district: number, amount: number): void;
  /** After a shop became the player's, however that happened. `from` is the gang that had it, or -1. */
  claimed?(sim: Sim, b: Biz, from: Faction | -1): void;
  /** After an arrest, and after being knocked out. A returned sentence is added to what the player reads. */
  busted?(sim: Sim): string | void; downed?(sim: Sim): string | void;
}

export const FEATURES = { needs, arms, heist, feds, craft, street, gambling, rivals };
export type Extras = { [K in keyof typeof FEATURES]: ReturnType<(typeof FEATURES)[K]['fresh']> };
const all = Object.values(FEATURES) as Feature<object>[];

/** Gives a save everything it does not have yet, so old saves keep working without a new version. */
export function fillExtras(s: State) {
  const x = (s.x ??= {} as Extras) as Record<string, object>;
  for (const [k, f] of Object.entries(FEATURES)) x[k] = { ...(f as Feature<object>).fresh(s), ...x[k] };
}
export const whenReady = (sim: Sim) => { for (const f of all) f.ready?.(sim); };
export const onClaim = (sim: Sim, b: Biz, from: Faction | -1) => { for (const f of all) f.claimed?.(sim, b, from); };
export const eachHour = (sim: Sim) => { for (const f of all) f.hour?.(sim); };
export const eachDay = (sim: Sim) => { for (const f of all) f.day?.(sim); };
export const asTimePasses = (sim: Sim, hours: number) => { for (const f of all) f.flow?.(sim, hours); };
export const onCrime = (sim: Sim, district: number, amount: number) => { for (const f of all) f.crime?.(sim, district, amount); };
export const onLoss = (sim: Sim, how: 'busted' | 'downed') => all.map(f => f[how]?.(sim)).filter(Boolean).map(t => ` ${t}`).join('');
