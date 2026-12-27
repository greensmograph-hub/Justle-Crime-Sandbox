import { dist2 } from '../core/rng';
import { CARTELS, accountOf, angered, contactOf, meetLot, type CartelId } from '../sim/cartel';
import { conciergeOf, contactRoom, takeShipment, type Shipment } from '../sim/shipments';
import type { Person } from '../sim/sim';
import { lotFrame, lotPoint } from '../world/city';
import { placeY, planOf, type Lock, type Room } from '../world/interior';
import type { Actor } from './actors';
import { isOpen, swing, trunk } from './carDoors';
import { SPECS } from './carPhysics';
import type { Play } from './features';
import type { Game, Target } from './game';
import { doorway, inside, type Marker } from './markers';
import { settle, spotsIn } from './missions';
import { over, place } from './stash';
import { SALT_CORNERS } from '../interiors/rooms/clublayout';
import type { Car } from './traffic';

/** The salt contact's men: weapon drawn near them, or a hand laid on anybody there, and they shoot. */
export const SALT_GUARD = { n: 2, hp: 170, aim: 0.22, arms: 'smg' as const, /** Seconds a weapon is out before they open fire. */ notice: 0.35, /** How close a weapon or a fight sets them off. */ sees: 14, /** Crowding the contact: seconds before a warning, and before a shove. */ close: 3.2, warn: 6, shove: 14 };
interface Live { t: number; at: Map<string, Actor>; men: Actor[]; armed: number; crowding: number; warned: boolean }
const live = new WeakMap<Game, Live>();
const of = (g: Game) => { let s = live.get(g); if (!s) live.set(g, (s = { t: 0, at: new Map(), men: [], armed: 0, crowding: 0, warned: false })); return s; };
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

/** Somebody who waits in a room, put there while its floor is loaded. */
function post(g: Game, key: string, lot: number, p: Person, room: Room | undefined, level = 0) {
  const s = of(g), l = g.city.lots[lot];
  if (!g.interiors.active.get(lot)?.floors.has(level)) { s.at.delete(key); return; }
  if (s.at.has(key) || !room) return; // hurt or run off: back next time the floor loads
  const y = placeY(g.city, lot) + levelY0(g, lot, level), taken = g.crowd.list.filter(o => o.nest === `${lot}:${level}`), q = spotsIn(g, l, room, y, 1 + taken.length).find(q => taken.every(o => Math.hypot(o.x - q.x, o.z - q.z) > 0.7));
  if (q) { const o = lotPoint(l, 0); s.at.set(key, settle(g, p, lot, level, -1, 'contact', q, y, Math.atan2(-(o.x - q.x), -(o.z - q.z)))); }
}
const levelY0 = (g: Game, lot: number, level: number) => planOf(g.city, lot).levels.find(v => v.n === level)!.y - planOf(g.city, lot).levels.find(v => v.n === 0)!.y;

/** The salt contact at the far end of their room from the door, with a man on each side. */
function court(g: Game, lot: number, p: Person, room: Room) {
  const s = of(g), level = planOf(g.city, lot).levels.find(v => v.rooms.includes(room))!;
  if (!g.interiors.active.get(lot)?.floors.has(level.n)) { s.at.delete('sparkle'); s.men = []; return; }
  if (s.at.has('sparkle')) return;
  // By their own corner of the club where one is furnished.
  const l = g.city.lots[lot], y = level.y, far = (l.salt ? SALT_CORNERS.get(l) : undefined) ?? { ...room, v1: Math.min(room.v1, room.v0 + 3) };
  const [q, ...by] = spotsIn(g, l, far, y, 1 + SALT_GUARD.n); if (!q) return;
  const f = lotFrame(l), [dx, dz] = f.at((room.u0 + room.u1) / 2, room.v1), yaw = (at: { x: number; z: number }) => Math.atan2(-(dx - at.x), -(dz - at.z));
  s.at.set('sparkle', settle(g, p, lot, level.n, -1, 'contact', q, y, yaw(q)));
  s.men = by.map(at => {
    const a = g.crowd.make('security', at.x, at.z, null, lot);
    return Object.assign(a, { y, floor: y, nest: `${lot}:${level.n}`, role: 'saltguard', yaw: yaw(at), rest: yaw(at), arms: SALT_GUARD.arms, hp: SALT_GUARD.hp, full: SALT_GUARD.hp, aim: SALT_GUARD.aim, pace: 1.15, post: { x: at.x, y, z: at.z, yaw: yaw(at) } });
  });
  g.crowd.list.push(...s.men.filter(a => !g.crowd.list.includes(a)));
}
function fire(g: Game, why: string) {
  let any = false;
  for (const a of of(g).men) if (a.mode !== 'down' && a.mode !== 'fight') { a.mode = 'fight'; a.via = null; a.hold = 0.25; any = true; }
  if (any) g.hooks.toast(why, 'bad');
}
/** What the salt contact's men do about the player. With the weapon away and hands to themselves, nobody is ever shot at. */
function watch(g: Game, dt: number) {
  const s = of(g), x = accountOf(g.sim, 'sparkle'), boss = s.at.get('sparkle'); if (!boss) return;
  const men = s.men.filter(a => a.mode !== 'down' && g.crowd.list.includes(a)), p = g.player;
  const near = (a: Actor, r: number) => Math.abs(a.y - p.y) < 2 && dist2(a.x, a.z, p.x, p.z) < r * r && g.walls.clear(a.x, a.z, p.x, p.z, a.y);
  // A hand laid on the contact, one of the men or a guest of theirs.
  const hit = [boss, ...s.men, ...g.crowd.list.filter(a => a.nest === boss.nest)].some(a => a.wronged || (a.role === 'saltguard' && a.hp < SALT_GUARD.hp));
  if (hit) { if (g.sim.now() >= (x.cold ?? 0) && [boss, ...men].some(a => near(a, 32))) angered(g.sim, 'sparkle'); if (men.some(a => near(a, SALT_GUARD.sees))) fire(g, 'Their guards open fire'); }
  if (men.some(a => a.mode === 'fight')) { s.armed = s.crowding = 0; s.warned = false; return; }
  s.armed = g.weapon && !g.driving && men.some(a => near(a, SALT_GUARD.sees)) ? s.armed + dt : 0;
  if (s.armed > SALT_GUARD.notice) { s.armed = 0; fire(g, 'You pulled a weapon on the salt people. Their guards open fire'); return; }
  s.crowding = near(boss, SALT_GUARD.close) ? s.crowding + dt : Math.max(0, s.crowding - dt * 2);
  if (!s.crowding) s.warned = false;
  const m = men[0];
  if (m && s.crowding > SALT_GUARD.warn && !s.warned) { s.warned = true; m.greet = 3; g.hooks.toast('A guard: \u201cDo your business or step back.\u201d', 'info'); }
  if (m && s.crowding > SALT_GUARD.shove) {
    s.crowding = SALT_GUARD.warn; const dx = p.x - boss.x, dz = p.z - boss.z, d = Math.hypot(dx, dz) || 1;
    p.x += (dx / d) * 1.2; p.z += (dz / d) * 1.2; g.walls.resolve(p, 0.3, p.y); m.swing = 2; g.sfx('punch', 0.6, m); g.body.kick(0.05); g.hooks.toast('The guard shoves you back', 'bad');
  }
  // Back to their places once it is over.
  for (const a of men) { const q = a.post!; if (a.mode === 'stand' && dist2(a.x, a.z, q.x, q.z) > 0.2) { a.rest = NaN; if (g.crowd.travel(a, q, 1.6, dt)) a.rest = q.yaw; } }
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
    watch(g, dt);
    const s = of(g); if ((s.t -= dt) > 0) return; s.t = 0.5;
    for (const id of IDS) {
      const x = accountOf(g.sim, id); if (!x.met) continue;
      const p = contactOf(g.sim, id), lot = meetLot(g.sim, id);
      const room = contactRoom(g.sim, id, lot);
      // Their building is marked, so their club is furnished for them. A floor built before this is rebuilt first.
      if (id === 'sparkle' && !g.city.lots[lot].salt) { g.city.lots[lot].salt = true; s.at.delete(id); s.men = []; continue; }
      if (id === 'sparkle' && room) court(g, lot, p, room); else post(g, id, lot, p, room);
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
