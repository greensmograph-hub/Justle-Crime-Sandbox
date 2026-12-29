import { dist2 } from '../core/rng';
import { FINANCE_CONF, contactOf, financeOpenNow, type FinanceRole } from '../sim/finance';
import { lotPoint } from '../world/city';
import type { Play } from './features';

let tick = 0;

/** Spawns the Private Banker (9 AM – 5 PM) and Crooked Accountant (10 AM – 6 PM) outside their downtown offices. */
export const financePlay: Play = {
  step(g, dt) {
    if ((tick -= dt) > 0) return;
    tick = 1.0;
    const { sim } = g, p = g.player;
    for (const role of ['banker', 'accountant'] as FinanceRole[]) {
      const c = contactOf(sim, role);
      if (!c) continue;
      const key = `finance:${role}`;
      const existing = g.crowd.list.find(a => a.kept === key);
      const open = c.known && financeOpenNow(sim, role);
      const spot = lotPoint(g.city.lots[c.lot], role === 'banker' ? 1.8 : 1.5);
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
      a.role = 'finance';
      a.lot = c.lot;
      a.title = FINANCE_CONF[role].label.toLowerCase();
      a.wears = role === 'banker'
        ? { top: 'suit', topColor: 0x1e2a3a, bottom: 'slacks', bottomColor: 0x16202e, shoe: 'loafer', shoes: 0x24160e, watch: 0xe8c458 }
        : { top: 'suit', topColor: 0x2e2a30, bottom: 'slacks', bottomColor: 0x201e22, shoe: 'loafer', shoes: 0x161618, shades: 0x141418, watch: 0xc0c8d0 };
    }
  },
};
