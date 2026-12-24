/** The Flash part of the You page, hidden until the player has turned a head. */
import type { Game } from '../game/game';
import { LEVELS, dressDown, dressUp, escort, fits, flash, level, of, sendBack } from '../sim/flash';
import { gradeOf, gradeWord } from '../sim/grade';
import type { Row } from './panel';

export const flashShown = (g: Game) => of(g.sim).seen || g.sim.state.x.unlocks.all;
export function flashRows(g: Game): Row[] {
  if (!flashShown(g)) return [];
  const { sim } = g, n = flash(sim), l = level(sim), district = g.corner().district, room = fits(sim, district), p = escort(sim);
  return [
    { h: 'Flash', tone: 'cash', n: `${n} · ${l.name}` },
    { meters: [{ label: n > room ? 'You stand out here' : 'You fit in here', n, of: 100, value: `${room} passes`, tone: n > room ? 'bad' : 'you' }] },
    { tip: `${l.does}. Clothes, jewelry and a car beside you all count.` },
    { tip: n > room ? 'Standing out draws robbers on foot, people after your car, and police who want a word.' : 'Rough blocks take less showing off than downtown, and downtown takes more after dark.' },
    ...(l === LEVELS[0] ? [] : [{ label: 'Dress down', note: 'Jewelry in your pockets and your plainest clothes', run: () => dressDown(sim) } as Row]),
    ...(of(sim).saved ? [{ label: 'Change back', note: 'What you had on before', run: () => dressUp(sim) } as Row] : []),
    ...(p ? [{ label: `Send ${p.first} back to their post`, note: `${gradeWord(gradeOf(sim, p))} guard, walking with you`, run: () => sendBack(sim) } as Row]
      : sim.crew().some(q => q.crew === 'guard') ? [{ tip: 'To bring muscle, look at one of your guards and press X: "Walk with me".' } as Row] : []),
  ];
}
