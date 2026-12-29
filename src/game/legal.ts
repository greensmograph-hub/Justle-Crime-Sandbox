import { dist2 } from '../core/rng';
import { LAWYER_CONF, LAWYER_ROLES, lawyerContact, lawyerOpenNow } from '../sim/legal';
import { lotPoint } from '../world/city';
import type { Play } from './features';

let tick = 0;

/** Spawns the 3 defense attorneys outside their offices during business hours. */
export const legalPlay: Play = {
  step(g, dt) {
    if ((tick -= dt) > 0) return;
    tick = 1.0;
    const { sim } = g, p = g.player;
    for (const role of LAWYER_ROLES) {
      const c = lawyerContact(sim, role);
      if (!c) continue;
      const key = `legal:${role}`;
      const existing = g.crowd.list.find(a => a.kept === key);
      // Strip-mall lawyer is always outside their storefront; elite mirrors only appear once introduced/discovered.
      const open = (role === 'strip_mall' || c.known) && lawyerOpenNow(sim, role);
      const spot = lotPoint(g.city.lots[c.lot], role === 'white_shoe' ? 1.8 : 1.5);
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
      a.role = 'legal';
      a.lot = c.lot;
      a.title = role === 'strip_mall' && !c.known ? 'attorney' : LAWYER_CONF[role].label.toLowerCase();
      a.wears = role === 'strip_mall'
        ? { top: 'blazer', topColor: 0x9c7c4a, bottom: 'slacks', bottomColor: 0x3a3228, shoe: 'loafer', shoes: 0x2c1c12 }
        : role === 'white_shoe'
          ? { top: 'suit', topColor: 0x222630, bottom: 'slacks', bottomColor: 0x1a1e26, shoe: 'loafer', shoes: 0x20140e, watch: 0xe8c458 }
          : { top: 'suit', topColor: 0x18181c, bottom: 'slacks', bottomColor: 0x121216, shoe: 'loafer', shoes: 0x101012, shades: 0x101014, watch: 0xd0d4dc };
    }
  },
};
