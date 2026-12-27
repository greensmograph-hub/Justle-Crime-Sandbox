/**
 * How weed is put up for sale. Each form has a showiness level of its own, named after Flash's levels, and it decides who
 * buys it in the street and how much the police care. This is the product's level, not how showy the player looks.
 * What each one costs is in data.ts, and the bagging table that fills bags is a machine there.
 */
import type { Item } from './data';
import { LEVELS } from './flash';

export interface Pack {
  /** Which of Flash's levels. */ show: number;
  /** The odds that somebody offered it in the street takes it. */ takes: number;
  /** How many of them one person in the street takes, least and most. */ units: [number, number];
  /** How much of the weed crowd on a corner comes for it. */ crowd: number;
  /** Police attention, against a bag. */ heat: number;
}
export const PACKS = {
  weed: { show: 0, takes: 0.2, units: [1, 3], crowd: 0.3, heat: 1 },
  shake: { show: 0, takes: 0, units: [1, 3], crowd: 0, heat: 1 },
  drybags: { show: 1, takes: 1, units: [1, 3], crowd: 0.6, heat: 1 },
  baggies: { show: 1, takes: 1, units: [1, 3], crowd: 1, heat: 1 },
  jars: { show: 1, takes: 1, units: [1, 3], crowd: 1, heat: 1 },
  edibles: { show: 2, takes: 1, units: [2, 4], crowd: 1.35, heat: 1.6 },
} satisfies Partial<Record<Item, Pack>>;
export type Weed = keyof typeof PACKS;
export const packOf = (item: Item): Pack | undefined => (PACKS as Partial<Record<Item, Pack>>)[item];
/** Anything that came off a weed plant, however it is put up. */
export const isWeed = (item: Item) => !!packOf(item);
/** The level's name, for weed products only. */
export const showOf = (item: Item): string => { const p = packOf(item); return p ? LEVELS[p.show].name : ''; };
/** A name with the level after it, for lists where the player chooses or carries. */
export const tagged = (item: Item, name: string) => (isWeed(item) ? `${name} · ${showOf(item)}` : name);
export const heatOf = (item: Item) => packOf(item)?.heat ?? 1;
/** What a corner's weed seller reaches for, first to last. */
export const CORNER_WEED: Weed[] = ['baggies', 'jars', 'edibles', 'weed', 'drybags'];
