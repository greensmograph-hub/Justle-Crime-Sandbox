import { dexterity } from '../sim/needs';
import { HotWire } from '../ui/hotwire';
import type { Game } from './game';
import type { Outcome } from './minigame';
import { Scan } from './theft';

/** Plays the fob scanner against a lock, 0 easy to 1 hard. Use it for anything that opens by fob. */
export function scanFob(g: Game, lock: number, done: (o: Outcome) => void) {
  g.startMini(new HotWire(new Scan(lock, Math.random, dexterity(g.sim)), n => g.sfx(n)), done);
}
