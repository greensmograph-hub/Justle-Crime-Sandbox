import { callAt, pestsAt, pestsOf, spray } from '../sim/pests';
import { lotFrame, lotOf, onLot } from '../world/city';
import { floorY, levelAt, planOf, type Room } from '../world/interior';
import { placeAt } from '../sim/dirt';
import type { Play } from './features';
import type { Game } from './game';
import { doorway, inside } from './markers';

/** Rats and roaches on the floor of the building the player is in. They scurry about their own room and away from feet. */
export interface Vermin { rat: boolean; place: number; x: number; y: number; z: number; yaw: number; /** 0 to 1, for colour and size. */ tint: number; go: number; wait: number; room: Room }
interface Live { key: string; list: Vermin[] }
const games = new WeakMap<Game, Live>();
const MOST = { rats: 8, bugs: 24 };

export const vermin = (g: Game): Vermin[] => games.get(g)?.list ?? [];
/** A spot on the floor of a room, a little off its walls. */
function spot(g: Game, lot: number, room: Room) {
  const f = lotFrame(g.city.lots[lot]), [x, z] = f.at(room.u0 + 0.3 + Math.random() * Math.max(0, room.u1 - room.u0 - 0.6), room.v0 + 0.3 + Math.random() * Math.max(0, room.v1 - room.v0 - 0.6));
  return { x, z };
}
function fill(g: Game, lot: number, n: number): Vermin[] {
  const out: Vermin[] = [], level = planOf(g.city, lot).levels.find(l => l.n === n), count = { rats: 0, bugs: 0 };
  const of = (r: Room) => placeAt(g.sim, lot, n, r.place);
  for (const place of new Set(level?.rooms.map(of))) {
    const here = pestsAt(g.sim, place); if (!here) continue;
    const rooms = level!.rooms.filter(r => of(r) === place && r.kind !== 'stairs' && r.kind !== 'hut');
    if (!rooms.length) continue;
    for (const what of ['rats', 'bugs'] as const) for (let i = 0; i < here[what] && count[what] < MOST[what]; i++, count[what]++) {
      const room = rooms[i % rooms.length], q = spot(g, lot, room); g.walls.resolve(q, 0.12, floorY(g.city, lot, n));
      out.push({ rat: what === 'rats', place, x: q.x, y: floorY(g.city, lot, n), z: q.z, yaw: Math.random() * 6.28, tint: Math.random(), go: 0, wait: Math.random() * 2, room });
    }
  }
  return out;
}
/** The building the player is inside, and the floor. */
function standing(g: Game) {
  const p = g.player, l = g.city.lots.find(q => onLot(q, p.x, p.z));
  return l ? { lot: l.id, n: levelAt(p.y) } : null;
}
function run(g: Game, v: Vermin, lot: number, dt: number) {
  const p = g.player, near = (v.x - p.x) ** 2 + (v.z - p.z) ** 2 < 0.8 && Math.abs(p.y - v.y) < 1;
  if (v.go <= 0) {
    if (!near && (v.wait -= dt) > 0) return;
    v.go = 0.25 + Math.random() * (v.rat ? 0.9 : 0.5); v.yaw = near ? Math.atan2(p.x - v.x, p.z - v.z) + (Math.random() - 0.5) : Math.random() * 6.28; v.wait = Math.random() * (v.rat ? 3 : 1.5);
  }
  v.go -= dt;
  const f = lotFrame(g.city.lots[lot]), [ox, oz] = f.at(0, 0), speed = v.rat ? 1.3 : 0.55, q = { x: v.x - Math.sin(v.yaw) * speed * dt, z: v.z - Math.cos(v.yaw) * speed * dt };
  const u = (q.x - ox) * f.rx + (q.z - oz) * f.rz, w = (q.x - ox) * f.nx + (q.z - oz) * f.nz;
  if (u < v.room.u0 + 0.15 || u > v.room.u1 - 0.15 || w < v.room.v0 + 0.15 || w > v.room.v1 - 0.15) { v.yaw += Math.PI; v.go = 0.2; return; }
  if (g.walls.resolve(q, 0.08, v.y)) v.yaw += 1.6;
  v.x = q.x; v.z = q.z;
}

export const pestsPlay: Play = {
  step(g, dt) {
    const at = standing(g), key = at ? `${at.lot}:${at.n}` : '';
    let l = games.get(g); if (!l || l.key !== key) games.set(g, l = { key, list: at ? fill(g, at.lot, at.n) : [] });
    if (!at) return;
    // Sprayed by the crew while the player watched.
    if (l.list.some(v => !pestsAt(g.sim, v.place))) l.list = l.list.filter(v => pestsAt(g.sim, v.place));
    for (const v of l.list) run(g, v, at.lot, dt);
    if (l.list.length) pestsOf(g.sim).seen = true;
  },
  targets(g, near, out) {
    const p = g.player, cans = g.sim.state.bag.bugspray;
    for (const v of vermin(g)) {
      if (!near(v.x, v.z, 2.5) || Math.abs(p.y - v.y) > 1) continue;
      out.push({ x: v.x, y: v.y + (v.rat ? 0.1 : 0.03), z: v.z, label: cans ? `Spray for ${v.rat ? 'rats' : 'roaches'} (${cans} left)` : `${v.rat ? 'A rat' : 'Roaches'}. You need pest spray`, act: () => { if (g.say(spray(g.sim, v.place))) { g.hooks.strike(); g.sfx('pour'); g.hooks.save(); } } });
    }
  },
  markers(g) {
    return pestsOf(g.sim).calls.filter(c => c.taken && callAt(g.sim, c.place) && !inside(g, c.place)).map(c => ({ ...doorway(g, lotOf(c.place)), kind: 'meet' as const }));
  },
};
