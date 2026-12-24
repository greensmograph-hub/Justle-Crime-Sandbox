import { inTheOpen } from '../sim/dolly';
import { ridden } from '../sim/bicycles';
import { dist2 } from '../core/rng';
import { CASH } from '../sim/data';
import { evidence, stageOf } from '../sim/feds';
import { money } from '../sim/sim';
import type { Play } from './features';
import type { Game } from './game';

/** Seconds of being seen with it before a load goes in somebody's notebook. */
const NOTICE = 20;
const seen = new WeakMap<Game, number>();
/** Crates of it in your arms, or on the hand truck you push. */
const inArms = (g: Game) => inTheOpen(g.sim).reduce((n, c) => n + (c.item === 'cash' ? c.n : 0), 0);
/** How much cash is moving in plain sight: in your arms on the street, or in the trunk you are driving about. A trunk hides most of it. */
export function exposed(g: Game) {
  const s = g.sim.state, p = g.player;
  const basket = g.driving && ridden(g.sim); if (basket) return basket.crate?.item === 'cash' ? basket.crate.n : 0;
  if (g.driving) return s.trunk.reduce((n, c) => n + (c.item === 'cash' ? c.n : 0), 0) / 3;
  const n = inArms(g); return n && !g.roomAt(p.x, p.z, p.y) ? n : 0;
}
/** Large parcels of cash moving about draw federal attention, once they are looking, or if a police officer gets a good look. */
export const cashPlay: Play = {
  step(g, dt) {
    const n = exposed(g); if (n < CASH.parcel) { seen.set(g, 0); return; }
    const p = g.player, looking = stageOf(g.sim) >= 1 || g.crowd.list.some(a => a.kind === 'cop' && a.mode !== 'down' && dist2(a.x, a.z, p.x, p.z) < 24 ** 2 && g.walls.clear(a.x, a.z, p.x, p.z, p.y));
    if (!looking) return;
    const t = (seen.get(g) ?? 0) + dt; if (t < NOTICE) { seen.set(g, t); return; }
    seen.set(g, 0);
    evidence(g.sim, 'parcel', 'You, moving large parcels of cash', Math.min(3, n / CASH.parcel));
    g.sim.crime(g.corner().district, 3);
    g.hooks.toast(`Somebody noted the ${money(s(g))} you are hauling about`, 'bad');
  },
};
const s = (g: Game) => (g.driving && ridden(g.sim) ? exposed(g) : g.driving ? g.sim.state.trunk.reduce((n, c) => n + (c.item === 'cash' ? c.n : 0), 0) : inArms(g));
