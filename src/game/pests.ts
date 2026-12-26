import { callAt, fell, felled, finishSpray, openCan, opened, pestsAt, pestsOf } from '../sim/pests';
import { cloudAt, cloudSize, cloudsOf, takeOut, toolOut } from './dirt';
import { puff } from './juice';
import { lotFrame, lotOf, onLot } from '../world/city';
import { floorY, levelAt, planOf, type Room } from '../world/interior';
import { placeAt } from '../sim/dirt';
import type { Play } from './features';
import type { Game } from './game';
import { doorway, inside } from './markers';

/** Rats and roaches on the floor of the building the player is in. They scurry about their own room and away from feet. */
export interface Vermin { rat: boolean; place: number; x: number; y: number; z: number; yaw: number; /** 0 to 1, for colour and size. */ tint: number; go: number; wait: number; room: Room; /** Seconds since the spray got it, or 0 while it lives. */ die: number }
/** How long one takes to stop kicking. */
export const DYING = 1.3;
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
    // Those already sprayed stay down. A can opened on a place with none left finishes it.
    let down = felled(g.sim, place, n);
    if (opened(g.sim, place) && down >= here.rats + here.bugs) { tell(g, place); continue; }
    for (const what of ['rats', 'bugs'] as const) for (let i = 0; i < here[what] && count[what] < MOST[what]; i++) {
      if (down > 0) { down--; continue; }
      count[what]++;
      const room = rooms[i % rooms.length], q = spot(g, lot, room); g.walls.resolve(q, 0.12, floorY(g.city, lot, n));
      out.push({ rat: what === 'rats', place, x: q.x, y: floorY(g.city, lot, n), z: q.z, yaw: Math.random() * 6.28, tint: Math.random(), go: 0, wait: Math.random() * 2, room, die: 0 });
    }
  }
  return out;
}
/** The building the player is inside, and the floor. */
function standing(g: Game) {
  const p = g.player, l = g.city.lots.find(q => onLot(q, p.x, p.z));
  return l ? { lot: l.id, n: levelAt(p.y) } : null;
}
/** The place is clear: pay out and say so. */
function tell(g: Game, place: number) {
  if (g.say(finishSpray(g.sim, place))) { g.sfx('done', 0.7); g.hooks.save(); }
}
/** Whether a cloud has one in it. Failing that, where the nearest cloud close by is, to run from. */
function sprayed(g: Game, v: Vermin): 'got' | [number, number] | null {
  let from: [number, number] | null = null;
  for (const c of cloudsOf(g)) {
    const [x, y, z] = cloudAt(c), d = Math.hypot(x - v.x, z - v.z), r = cloudSize(c);
    if (y - v.y > 1.4 || y - v.y < -0.3) continue;
    if (c.t > 0.22 && d < r) return 'got';
    if (d < r + 0.9) from = [x, z];
  }
  return from;
}
function run(g: Game, v: Vermin, lot: number, dt: number) {
  if (v.die) { v.die += dt; return; }
  const p = g.player, near = (v.x - p.x) ** 2 + (v.z - p.z) ** 2 < 0.8 && Math.abs(p.y - v.y) < 1, gas = sprayed(g, v);
  if (gas === 'got') {
    // One can does the whole place, opened on the first of them to drop.
    if (!openCan(g.sim, v.place)) return;
    v.die = 1e-3; fell(g.sim, v.place, levelAt(v.y));
    puff(g, { x: v.x, y: v.y + 0.05, z: v.z }, 'sweepings');
    g.sfx(v.rat ? 'slip' : 'tick', 0.6, { x: v.x, y: v.y, z: v.z });
    g.hooks.save();
    return;
  }
  const flee = gas ?? (near ? [p.x, p.z] : null);
  if (v.go <= 0 || (gas && v.wait > 0)) {
    if (!flee && (v.wait -= dt) > 0) return;
    v.go = 0.25 + Math.random() * (v.rat ? 0.9 : 0.5); v.yaw = flee ? Math.atan2(flee[0] - v.x, flee[1] - v.z) + (Math.random() - 0.5) : Math.random() * 6.28; v.wait = gas ? 0 : Math.random() * (v.rat ? 3 : 1.5);
  }
  v.go -= dt;
  const f = lotFrame(g.city.lots[lot]), [ox, oz] = f.at(0, 0), speed = (v.rat ? 1.3 : 0.55) * (gas ? 1.5 : 1), q = { x: v.x - Math.sin(v.yaw) * speed * dt, z: v.z - Math.cos(v.yaw) * speed * dt };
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
    // The dead lie there a moment, and the last one down clears the place.
    const gone = l.list.filter(v => v.die > DYING);
    if (gone.length) {
      l.list = l.list.filter(v => v.die <= DYING);
      for (const place of new Set(gone.map(v => v.place))) if (!l.list.some(v => v.place === place)) tell(g, place);
    }
    if (l.list.length) pestsOf(g.sim).seen = true;
  },
  targets(g, near, out) {
    const p = g.player, cans = g.sim.state.bag.bugspray;
    if (toolOut(g)) return;
    for (const v of vermin(g)) {
      if (v.die || !near(v.x, v.z, 2.5) || Math.abs(p.y - v.y) > 1) continue;
      const ready = cans > 0 || opened(g.sim, v.place);
      out.push({ x: v.x, y: v.y + (v.rat ? 0.1 : 0.03), z: v.z, label: ready ? `Take out the sprayer (${cans} ${cans === 1 ? 'can' : 'cans'})` : `${v.rat ? 'A rat' : 'Roaches'}. You need pest spray`, act: () => { if (ready) takeOut(g, 'sprayer'); else { g.hooks.toast('You need pest spray in your pockets. Corner stores and garden supplies sell it.', 'bad'); g.sfx('deny'); } } });
    }
  },
  markers(g) {
    return pestsOf(g.sim).calls.filter(c => c.taken && callAt(g.sim, c.place) && !inside(g, c.place)).map(c => ({ ...doorway(g, lotOf(c.place)), kind: 'meet' as const }));
  },
};
