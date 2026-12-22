import { dist2 } from '../core/rng';
import type { Door } from '../render/doors';
import { unitOf } from '../world/interior';
import type { Game, Near, Target } from './game';

/** Doors and their locks: what the player can do with one, and breaking in. */
/** Starts on a lock. The mini game for it goes here: see minigame.ts. */
export function pickLock(g: Game, door: Door) { g.picking = { door, t: 0 }; }
export function lockStep(g: Game, dt: number) {
  const k = g.picking; if (!k) return;
  const { door } = k, place = door.o.place, q = g.doors.point(door);
  if (dist2(q.x, q.z, g.player.x, g.player.z) > 9) { g.picking = null; return; }
  if ((k.t += dt) < 3) return;
  g.picking = null;
  const r = g.sim.burgle(place); g.say(r); if (!r.ok) return;
  g.unlocked.add(place); g.doors.set(door, true); g.sfx('door');
  const a = g.crowd.list.find(b => b.place === place && b.mode !== 'down');
  if (a) { g.hooks.toast('Someone is home, and they are calling the police', 'bad'); setTimeout(() => { if (a.mode !== 'down') g.setWanted(1); }, 5000); }
  g.commit(9);
}
/** What the player can do with the doors in reach. */
export function doorTargets(g: Game, near: Near, out: Target[]) {
  const p = g.player;
  for (const d of g.doors.all.values()) {
    if (Math.abs(d.y - p.y) > 1.5) continue;
    const q = g.doors.point(d); if (!near(q.x, q.z, 2.2)) continue;
    const { place, type } = d.o, mine = place >= 0 && !!g.sim.bizAt(place), locked = type === 'unit' && !mine && !g.unlocked.has(place);
    out.push({ ...q, label: d.open ? 'Close the door' : locked ? `Try ${unitOf(g.city, place)!.name}` : mine ? 'Open your door' : { street: 'Go in', roof: 'Go out on the roof', staff: 'Open the staff door' }[type as string] ?? 'Open the door', act: () => { if (locked) g.hooks.door(d); else { g.doors.set(d, !d.open); g.sfx('door'); } } });
  }
}
