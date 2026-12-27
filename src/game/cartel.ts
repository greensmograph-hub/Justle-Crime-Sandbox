import { dist2 } from '../core/rng';
import { CARTELS, accountOf, contactOf, meetLot, type CartelId } from '../sim/cartel';
import { conciergeOf, contactRoom, takeShipment, type Shipment } from '../sim/shipments';
import type { Person } from '../sim/sim';
import { lotPoint } from '../world/city';
import { placeY, planOf, type Lock, type Room } from '../world/interior';
import type { Actor } from './actors';
import { isOpen, swing, trunk } from './carDoors';
import { SPECS } from './carPhysics';
import type { Play } from './features';
import type { Game, Target } from './game';
import { doorway, inside, type Marker } from './markers';
import { settle, spotsIn } from './missions';
import { over, place } from './stash';
import type { Car } from './traffic';

interface Live { t: number; at: Map<string, Actor> }
const live = new WeakMap<Game, Live>();
const of = (g: Game) => { let s = live.get(g); if (!s) live.set(g, (s = { t: 0, at: new Map() })); return s; };
const IDS = Object.keys(CARTELS) as CartelId[];
const shipments = (g: Game) => IDS.flatMap(id => accountOf(g.sim, id).ship ?? []);
const playerLot = (g: Game) => { const p = g.player; return g.roomAt(p.x, p.z, p.y)?.lot; };

/** The back room a contact works out of, and any that holds goods, are left open for the player. */
export function cartelOpen(g: Game, k: Lock): boolean {
  if (k.kind !== 'unit' && k.kind !== 'stock') return false;
  if (k.kind === 'stock' && accountOf(g.sim, 'brick').met && k.place === meetLot(g.sim, 'brick')) return true;
  const kind = k.kind === 'stock' ? 'back' : 'basement';
  // Emptied, it stays open until the player is out of the building.
  return shipments(g).some(q => q.spot.kind === kind && q.spot.place === k.place && (q.n > 0 || playerLot(g) === q.spot.lot));
}

/** Somebody who waits on a ground floor, put there while it is loaded. */
function post(g: Game, key: string, lot: number, p: Person, room: Room | undefined) {
  const s = of(g), l = g.city.lots[lot];
  if (!g.interiors.active.get(lot)?.floors.has(0)) { s.at.delete(key); return; }
  if (s.at.has(key) || !room) return; // hurt or run off: back next time the floor loads
  const y = placeY(g.city, lot), taken = g.crowd.list.filter(o => o.nest === `${lot}:0`), q = spotsIn(g, l, room, y, 1 + taken.length).find(q => taken.every(o => Math.hypot(o.x - q.x, o.z - q.z) > 0.7));
  if (q) { const o = lotPoint(l, 0); s.at.set(key, settle(g, p, lot, 0, -1, 'contact', q, y, Math.atan2(-(o.x - q.x), -(o.z - q.z)))); }
}

/** The car whose trunk holds the goods: whatever stands in that space, or one put there. */
function carAt(g: Game, q: Shipment): Car | null {
  const { x, z } = q.spot, y = q.y!;
  if (dist2(g.player.x, g.player.z, x, z) > 90 * 90) return null;
  const there = g.traffic.cars.find(c => !SPECS[c.kind].bike && c.kind !== 'wreck' && Math.abs(c.y - y) < 1.2 && dist2(c.x, c.z, x, z) < 6);
  return there ?? g.traffic.stall(x, y, z, 0, 'sedan');
}
const rear = (c: Car) => { const d = SPECS[c.kind].len / 2 - 0.1; return { x: c.x + Math.sin(c.yaw) * d, y: c.y + 0.95, z: c.z + Math.cos(c.yaw) * d }; };

/** The duffel bags and crates lying indoors, for drawing. */
export function goods(g: Game): { x: number; y: number; z: number }[] {
  return shipments(g).flatMap(q => { if (q.n <= 0 || (q.how !== 'back' && q.how !== 'unit' && q.how !== 'basement')) return []; const at = place(g, q.spot); return at ? [at] : []; });
}
/** Containers that have been opened. */
export const opened = (g: Game) => shipments(g).filter(q => q.how === 'container' && q.open);

function marks(g: Game): Marker[] {
  return shipments(g).flatMap((q): Marker[] => {
    if (q.n <= 0) return [];
    if (q.how === 'concierge') { const a = of(g).at.get('desk'); return [a && inside(g, q.spot.lot) ? { x: a.x, y: a.y + 2.1, z: a.z, kind: 'pickup' } : { ...doorway(g, q.spot.lot), kind: 'pickup' }]; }
    if (q.how === 'trunk') { const c = carAt(g, q), at = c ? rear(c) : { x: q.spot.x, y: q.y! + 1, z: q.spot.z }; return [{ x: at.x, y: at.y + 0.9, z: at.z, kind: 'pickup' }]; }
    if (q.how === 'dumpster' || q.how === 'container') return [{ x: q.spot.x, y: q.how === 'container' ? 3 : 2, z: q.spot.z, kind: 'pickup' }];
    return [{ ...over(g, q.spot), kind: 'pickup' }];
  });
}

/** A cartel's contact waits at the back of where they do business, and a concierge keeps the salt contact's bags. */
export const cartelPlay: Play = {
  step(g, dt) {
    const s = of(g); if ((s.t -= dt) > 0) return; s.t = 0.5;
    for (const id of IDS) {
      const x = accountOf(g.sim, id); if (!x.met) continue;
      const p = contactOf(g.sim, id), lot = meetLot(g.sim, id);
      post(g, id, lot, p, contactRoom(g.sim, id, lot));
      // Emptied pickups are forgotten once the player has left.
      if (x.ship?.some(q => q.n <= 0 && playerLot(g) !== q.spot.lot)) x.ship = x.ship.filter(q => q.n > 0 || playerLot(g) === q.spot.lot);
    }
    const desk = accountOf(g.sim, 'sparkle').desk;
    if (desk) post(g, 'desk', desk.lot, conciergeOf(g.sim), planOf(g.city, desk.lot).levels.find(k => k.n === 0)!.rooms.find(r => r.kind === 'lobby' || r.kind === 'shop'));
  },
  markers: marks,
  targets(g, near, out) {
    for (const q of shipments(g)) {
      if (q.n <= 0 || q.how === 'concierge') continue;
      const take = () => { const r = takeShipment(g.sim, q); g.say(r); if (r.ok) g.sfx('latch'); };
      const what = `Take the ${q.item === 'brick' ? 'Brick' : 'glint salts'} (${q.n} left)`;
      if (q.how === 'trunk') {
        const c = carAt(g, q); if (!c || Math.abs(g.player.y - c.y) > 1.5) continue; const at = rear(c); if (!near(at.x, at.z, 2.9) || g.sim.state.hand) continue;
        // This takes the place of the usual thing to do at this trunk.
        for (let i = out.length - 1; i >= 0; i--) if (dist2(out[i].x, out[i].z, at.x, at.z) < 1.2) out.splice(i, 1);
        out.push({ ...at, reach: 2.9, label: `${what} from the trunk`, act: () => { if (!isOpen(c, trunk)) g.sfx('door'); swing(c, trunk, true, 2); take(); } });
        continue;
      }
      const at = q.how === 'dumpster' || q.how === 'container' ? { x: q.spot.x, y: 0.15, z: q.spot.z } : place(g, q.spot);
      if (!at || !near(at.x, at.z, 2.6) || Math.abs(g.player.y - at.y) > 1.5) continue;
      const t: Target = q.how === 'container' && !q.open
        ? { x: at.x, y: at.y + 1.1, z: at.z, reach: 2.6, label: 'Open the container', act: () => { q.open = true; g.sfx('rollup'); } }
        : { x: at.x, y: at.y + (q.how === 'dumpster' ? 1.1 : 0.3), z: at.z, reach: 2.6, label: q.how === 'dumpster' ? `${what} out of the dumpster` : what, act: take };
      out.push(t);
    }
  },
  home(g) { live.delete(g); },
};
