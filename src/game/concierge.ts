import { dist2 } from '../core/rng';
import { conciergesOf, doormanOnDuty } from '../sim/concierge';
import { lotPoint } from '../world/city';
import type { Play } from './features';

let tick = 0;

/** Spawns Streetwise Building Doormen outside their tower lobbies during duty hours (7 AM – 11 PM). */
export const conciergePlay: Play = {
  step(g, dt) {
    if ((tick -= dt) > 0) return;
    tick = 1.0;
    const { sim } = g, p = g.player;
    const open = doormanOnDuty(sim);
    for (const c of conciergesOf(sim)) {
      if (c.kind !== 'tower') continue;
      const key = `concierge:${c.lot}`;
      const existing = g.crowd.list.find(a => a.kept === key);
      const spot = lotPoint(g.city.lots[c.lot], 1.35);
      const near = open && dist2(spot.x, spot.z, p.x, p.z) < 62 ** 2;
      if (!near) {
        if (existing && dist2(existing.x, existing.z, p.x, p.z) > 72 ** 2) {
          g.crowd.list = g.crowd.list.filter(a => a !== existing);
        } else if (existing && !open && dist2(existing.x, existing.z, p.x, p.z) > 25 ** 2) {
          g.crowd.list = g.crowd.list.filter(a => a !== existing);
        }
        continue;
      }
      if (existing) continue;
      const person = sim.state.people[c.who];
      if (!person) continue;
      const a = g.crowd.make('civ', spot.x, spot.z, person);
      a.kept = key;
      a.role = 'concierge';
      a.lot = c.lot;
      a.title = 'building doorman';
      a.wears = {
        top: 'suit',
        topColor: c.lot % 2 ? 0x1e2b42 : 0x3a1c24,
        bottom: 'slacks',
        bottomColor: 0x1a1e26,
        shoe: 'loafer',
        shoes: 0x181614,
        hat: 'cap',
        hatColor: c.lot % 2 ? 0x1e2b42 : 0x3a1c24,
      };
      a.pose = { clip: 'wait' };
    }
  },
};
