import { BULK_IDS, BULK_SPECS, bulkAccount, bulkPerson, type BulkId } from '../sim/bulkbuyers';
import { lotPoint } from '../world/city';
import type { Actor } from './actors';
import type { Play } from './features';
import type { Game } from './game';

const NEAR = 64;
const live = new WeakMap<Game, Map<BulkId, { a: Actor; visit: string; lot: number }>>();
const mapOf = (g: Game) => { let m = live.get(g); if (!m) live.set(g, m = new Map()); return m; };

/** Spawns revealed Bulk Crate Buyers on the pavement outside their drop spot while they have an active order. */
export const bulkBuyersPlay: Play = {
  step(g) {
    const m = mapOf(g);
    for (const id of BULK_IDS) {
      const acc = bulkAccount(g.sim, id), q = acc.known ? acc.order : null;
      const cur = m.get(id), visit = q ? `${q.lot}:${Math.floor(q.until)}` : '';
      if (cur && cur.visit !== visit) {
        if (cur.a.kept === `bulk:${id}`) {
          cur.a.kept = undefined; cur.a.title = undefined; cur.a.pose = undefined;
          if (g.crowd.list.includes(cur.a) && cur.a.mode === 'stand') g.crowd.walkOff(cur.a, cur.lot);
        }
        m.delete(id);
      }
      if (!q) continue;
      const at = lotPoint(g.city.lots[q.lot], -1.4), far = Math.hypot(at.x - g.player.x, at.z - g.player.z) > NEAR;
      const p = bulkPerson(g.sim, id);
      if (!p) continue;
      if (cur && cur.visit === visit) { if (far && !g.crowd.list.includes(cur.a)) m.delete(id); continue; }
      if (far || g.crowd.list.some(a => a.person === p)) continue;
      const a = g.crowd.make('civ', at.x, at.z, p, q.lot), o = lotPoint(g.city.lots[q.lot], 0);
      const yaw = Math.atan2(-(at.x - o.x), -(at.z - o.z));
      Object.assign(a, { kept: `bulk:${id}`, title: `${p.first} · ${BULK_SPECS[id].role}`, yaw, rest: yaw, pose: { clip: 'wait' } });
      m.set(id, { a, visit, lot: q.lot });
    }
  },
  markers(g) {
    const out: ReturnType<NonNullable<Play['markers']>> = [];
    for (const id of BULK_IDS) {
      const acc = bulkAccount(g.sim, id);
      if (!acc.known || !acc.order) continue;
      const at = lotPoint(g.city.lots[acc.order.lot], -1.4);
      out.push({ x: at.x, y: 2.3, z: at.z, kind: 'meet' });
    }
    return out;
  },
  home(g) { live.delete(g); },
};
