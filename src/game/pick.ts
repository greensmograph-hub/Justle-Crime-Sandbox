import { SELLERS, picksOf, snapPick } from '../sim/picks';
import { dexterity, glovesBonus } from '../sim/needs';
import { leavePrint } from '../sim/infra';
import { LockPick } from '../ui/lockpick';
import type { Game } from './game';
import { shaky, type Grade } from './lockpick';
import type { Outcome } from './minigame';

/** What is said at a lock with nothing to pick it with. `way` is another way in, where there is one. */
export const noPicks = (way?: string) => `You're out of lock picks. ${way ? `${way}. ` : ''}${SELLERS}.`;
/** Every lock in the game is picked through here: it takes a pick, and each slip breaks one. False with none to use. */
export function startPick(g: Game, grade: Grade, place: string, done: (o: Outcome) => void, way?: string): boolean {
  if (g.mini) return false;
  if (!picksOf(g.sim)) { g.sfx('tick'); g.hooks.toast(noPicks(way), 'bad'); return false; }
  g.startMini(new LockPick(shaky(grade, dexterity(g.sim) * glovesBonus(g.sim).steady), place, n => g.sfx(n), () => picksOf(g.sim), () => snapPick(g.sim)), o => {
    if (o !== 'quit') {
      const here = g.interiors.at(g.player.x, g.player.z);
      if (here) leavePrint(g.sim, here.plan.lot.id, { x: g.player.x, y: g.player.y, z: g.player.z });
      g.hooks.save();
    }
    done(o);
  });
  return true;
}
