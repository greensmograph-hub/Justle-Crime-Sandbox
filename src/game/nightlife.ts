import { clubSpots, knows, learnSpot } from '../sim/nightlife';
import { displaysOf } from '../world/ads';
import { lotPoint } from '../world/city';
import { cellarClub } from '../world/interior';
import { flyersOf } from '../sim/adverts';
import type { Play } from './features';
import type { Game } from './game';

const clock = new WeakMap<Game, number>();
/** How near the door the music carries, and how near a flyer has to be to be read, in metres. */
export const EARSHOT = 16, READ = 3.5;

/** Finding out about clubs on foot: the music at night, going in, and flyers on the walls. */
export const nightlifePlay: Play = {
  step(g, dt) {
    const t = (clock.get(g) ?? 0) + dt; if (t < 0.5) { clock.set(g, t); return; } clock.set(g, 0);
    const { sim } = g, p = g.player, late = sim.state.hour >= 21 || sim.state.hour < 4, here = g.roomAt(p.x, p.z, p.y);
    for (const l of clubSpots(sim)) {
      if (knows(sim, l)) continue;
      if (here?.kind === 'club' && here.building === l.id) { learnSpot(sim, l, 'You found'); continue; }
      // A supper club is too far up to be heard from the pavement.
      const q = lotPoint(l, 0);
      if (late && l.nightspot !== 'supper' && p.y < 3 && Math.hypot(q.x - p.x, q.z - p.z) < EARSHOT && sim.bizAt(cellarClub(l.id))?.faction !== 0) learnSpot(sim, l, 'You hear music from');
    }
    if (p.y > 3) return;
    const { hung } = displaysOf(g.city);
    for (const [i, id] of flyersOf(sim, hung)) {
      const h = hung[i]; if (Math.hypot(h.x + h.rx * h.w / 2 - p.x, h.z + h.rz * h.w / 2 - p.z) < READ) learnSpot(sim, sim.city.lots[id], 'A flyer tells you about');
    }
  },
};
