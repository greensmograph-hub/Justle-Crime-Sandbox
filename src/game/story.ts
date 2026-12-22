import { tale } from '../sim/story';
import { lotFrame, shopDepth } from '../world/city';
import type { Play } from './features';

/** Leaves room on the floor: the city clears away the oldest crates when there are too many. */
const ROOM = 60;
let wait = 0;
/** Brings trophies home, one box at a time. The simulation only says what is due. */
export const storyPlay: Play = {
  step(g, dt) {
    if ((wait -= dt) > 0) return; wait = 1;
    const s = g.sim.state, { due } = tale(g.sim); if (!due.length || s.crates.length > ROOM) return;
    const l = g.city.lots[g.city.home], f = lotFrame(l), [x, z] = f.at(f.w / 2 + 0.6, shopDepth(l) * 0.55), here = s.crates.filter(c => Math.hypot(c.x - x, c.z - z) < 0.6 && c.y < 3).length;
    s.crates.push({ id: s.nextId++, item: null, furn: due.shift()!, n: 1, x, y: 0.15 + here * 0.6, z }); g.settle(x, z);
  },
};
