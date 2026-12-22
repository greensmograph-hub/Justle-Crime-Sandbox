import type { Actor } from './actors';
import type { Furn } from '../sim/sim';
import type { Game, Near, Target } from './game';
import { craftPlay } from './craft';
import { cashPlay } from './cash';
import { fedsPlay } from './feds';
import { gamblingPlay } from './gambling';
import { heistPlay } from './heist';
import { needsPlay } from './needs';
import { streetPlay } from './street';
import { securityPlay } from './security';
import { crewPlay } from './crew';
import { guardsPlay } from './guards';
import { muggerPlay } from './mugger';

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
  /** A key was pressed that nothing else uses. True if it was wanted. */
  key?(g: Game, code: string): boolean;
  /** The player has just been arrested or knocked out, and is home again. */
  home?(g: Game): void;
  /** The player has just done something against the law where they stand, seen or not. */
  crime?(g: Game, severity: number): void;
}
export const PLAYS: Play[] = [needsPlay, heistPlay, fedsPlay, craftPlay, streetPlay, gamblingPlay, securityPlay, cashPlay, crewPlay, guardsPlay, muggerPlay];
