import { dist2 } from '../core/rng';
import type { Clip } from '../render/peopleMotion';
import type { RackName } from '../render/wardrobe';
import { checkGuns, filmed, returnGuns, screen } from '../sim/airport';
import { ARRIVAL_CONF, ARRIVAL_KINDS, arrivalContact, arrivalHereToday, arrivalHoursNow, type ArrivalKind } from '../sim/arrivals';
import { inStrip, type Airport } from '../world/airport';
import { CURB } from '../world/city';
import type { Actor } from './actors';
import type { Play } from './features';
import type { Game } from './game';
import { unseen } from './schedule';

/** The airfield in the world: who stands where, and what happens at the fence. */
export type Staff = 'clerk' | 'security' | 'handler' | 'freight' | 'pilot' | 'ground';
const arrivalsMap = new WeakMap<Actor, ArrivalKind>();
export const arrivalOf = (a: Actor) => arrivalsMap.get(a) ?? null;
/** What each of them is called and wears, which way they face, and whether they are inside the terminal. */
const STAFF: Record<Staff, { title: string; dress: RackName; yaw: number; inside?: boolean }> = {
  clerk: { title: 'the ticket clerk', dress: 'airdesk', yaw: Math.PI, inside: true }, security: { title: 'airport security', dress: 'airsecurity', yaw: Math.PI / 2, inside: true },
  handler: { title: 'the baggage handler', dress: 'airbags', yaw: 0, inside: true }, freight: { title: 'the freight agent', dress: 'airbags', yaw: -Math.PI / 2 },
  pilot: { title: 'the pilot', dress: 'airpilot', yaw: 0 }, ground: { title: 'the ramp chief', dress: 'airground', yaw: Math.PI / 2 },
};
/**
 * The others on the apron, in metres from the airfield block's north west corner, who make the place look in use. Those
 * with `to` walk there and back, carrying a case out and coming back with nothing.
 */
const CREW: { u: number; v: number; dress: RackName; yaw: number; clip?: Clip; work?: boolean; to?: [number, number]; says: string }[] = [
  { u: 17, v: 35.4, dress: 'airbags', yaw: 0, to: [20.5, 39.2], says: '"Watch your back. These go on the next flight."' },
  { u: 24, v: 39.4, dress: 'airbags', yaw: 0, to: [15.5, 35.4], says: '"Somebody packed bricks in this one."' },
  { u: 46.6, v: 38.6, dress: 'airground', yaw: 0, clip: 'wave', says: '"Stand clear of the engines."' },
  { u: 48.6, v: 47.4, dress: 'airground', yaw: Math.PI / 2, work: true, says: '"Brakes. Always the brakes."' },
  { u: 39.6, v: 44.5, dress: 'airpilot', yaw: -Math.PI / 2, clip: 'talk', says: '"Weather is closing in over the hills. We leave when it lifts."' },
  { u: 38.4, v: 44.5, dress: 'airdesk', yaw: Math.PI / 2, clip: 'talk2', says: '"The connection is holding for two passengers."' },
  { u: 22, v: 49.5, dress: 'airground', yaw: Math.PI, work: true, says: '"Don\'t smoke near the truck."' },
];
const NEAR = 70;
interface Hand { a: Actor; i: number; back: boolean; wait: number }
interface Live { airside: boolean | null; at: { x: number; z: number }; clock: number; people: Map<Staff, Actor>; crew: Hand[]; visitor?: { kind: ArrivalKind; a: Actor } | null }
const games = new WeakMap<Game, Live>(), posts = new WeakMap<Actor, Staff>();
export const staffOf = (a: Actor) => posts.get(a) ?? null;
export const airfieldOf = (g: Game): Airport | undefined => g.city.country?.airport;
/** Anywhere on the airfield's block, where the cameras can see. */
export function onField(g: Game, x: number, z: number) { const a = airfieldOf(g); return !!a && inStrip(g.city.blocks[a.block], x, z); }

function dressed(g: Game, kind: 'cop' | 'civ', q: { x: number; z: number }, dress: RackName, n: number) {
  const who = g.crowd.make(kind, q.x, q.z, null);
  Object.assign(who, { look: (g.city.seed + 200 + n * 131) >>> 0, rest: 0, kept: 'airport' }); who.at = { ...who.at, dress: [dress] };
  return who;
}
function fill(g: Game, s: Live, a: Airport) {
  const p = g.player, gone = (who: Actor) => !g.crowd.list.includes(who), drop = (who: Actor) => { g.crowd.list = g.crowd.list.filter(b => b !== who); };
  const near = (q: { x: number; z: number }) => dist2(q.x, q.z, p.x, p.z) < NEAR * NEAR;
  (Object.keys(STAFF) as Staff[]).forEach((k, n) => {
    const q = a.spots[k], info = STAFF[k]; let who = s.people.get(k);
    if (who && gone(who)) { s.people.delete(k); who = undefined; }
    if (who) { if (!near(q) && unseen(g, who)) { drop(who); s.people.delete(k); } return; }
    if (!near(q)) return;
    who = dressed(g, k === 'security' ? 'cop' : 'civ', q, info.dress, n);
    Object.assign(who, { yaw: info.yaw, rest: info.yaw, title: info.title }); if (info.inside) who.y = who.floor = CURB;
    posts.set(who, k); s.people.set(k, who);
  });
  // Spawn the active known flying-in specialist (Stone Contact or Arms Contact) at `spots.arrivals`.
  const activeKind = ARRIVAL_KINDS.find(k => arrivalContact(g.sim, k).known && arrivalHereToday(g.sim, k) && arrivalHoursNow(g.sim)) ?? null;
  const aq = a.spots.arrivals;
  if (s.visitor && (gone(s.visitor.a) || s.visitor.kind !== activeKind || (!near(aq) && unseen(g, s.visitor.a)))) {
    if (!gone(s.visitor.a)) drop(s.visitor.a);
    s.visitor = null;
  }
  if (activeKind && !s.visitor && near(aq)) {
    const c = arrivalContact(g.sim, activeKind);
    const who = g.crowd.make('civ', aq.x, aq.z, null);
    Object.assign(who, { look: c.look, yaw: Math.PI / 2, rest: Math.PI / 2, y: CURB, floor: CURB, kept: 'airport', title: ARRIVAL_CONF[activeKind].label.toLowerCase() });
    who.wears = activeKind === 'stone'
      ? { top: 'suit', topColor: 0x2a2434, bottom: 'slacks', bottomColor: 0x1e1a26, shoe: 'loafer', shoes: 0x241812, watch: 0xf0d060 }
      : { top: 'coat', topColor: 0x222624, bottom: 'slacks', bottomColor: 0x181a18, shoe: 'boot', shoes: 0x161412, shades: 0x121216 };
    arrivalsMap.set(who, activeKind);
    s.visitor = { kind: activeKind, a: who };
  }
  const b = g.city.blocks[a.block];
  s.crew = s.crew.filter(h => !gone(h.a) && (near(h.a) || !unseen(g, h.a) || (drop(h.a), false)));
  CREW.forEach((c, i) => {
    const q = { x: b.x0 + c.u, z: b.z0 + c.v }; if (s.crew.some(h => h.i === i) || !near(q)) return;
    const who = dressed(g, 'civ', q, c.dress, 10 + i);
    Object.assign(who, { yaw: c.yaw, rest: c.yaw, title: 'the ground crew', working: c.work, pose: { clip: c.clip }, use: () => g.hooks.toast(c.says) });
    if (c.dress === 'airpilot') who.title = 'the pilot of the jet'; if (c.dress === 'airdesk') who.title = 'a gate agent';
    s.crew.push({ a: who, i, back: false, wait: i });
  });
}
/** The loaders walk their cases out to the carts and go back for more. */
function carry(g: Game, s: Live, a: Airport, dt: number) {
  const b = g.city.blocks[a.block], p = g.player;
  for (const h of s.crew) {
    const c = CREW[h.i], who = h.a; if (!c.to || who.mode !== 'stand' || who.greet > 0) continue;
    who.carries = h.back ? undefined : 'carton';
    if ((h.wait -= dt) > 0) continue;
    const x = b.x0 + (h.back ? c.u : c.to[0]), z = b.z0 + (h.back ? c.v : c.to[1]), dx = x - who.x, dz = z - who.z, d = Math.hypot(dx, dz);
    if (d < 0.15) { h.back = !h.back; h.wait = 1.5; continue; }
    who.yaw = who.rest = Math.atan2(-dx, -dz); const m = Math.min(d, 1.2 * dt), nx = who.x + (dx / d) * m, nz = who.z + (dz / d) * m;
    // Waits rather than walking through the player.
    if (dist2(nx, nz, p.x, p.z) < 0.6) continue;
    who.x = nx; who.z = nz; who.walk += m * 2.6;
  }
}

/** Somebody has gone from one side of the fence to the other. Through the gate they are screened. Any other way raises the alarm. */
function cross(g: Game, a: Airport, inside: boolean, from: { x: number; z: number }) {
  const { sim, player: p } = g, gate = { x0: a.gate.x0 - 0.5, x1: a.gate.x1 + 0.5, z0: a.gate.z0 - 3, z1: a.gate.z1 + 3 }, through = inStrip(gate, from.x, from.z) && inStrip(gate, p.x, p.z);
  if (!inside) { if (returnGuns(sim)) g.hooks.toast('Security hands your guns back', 'good'); return; }
  if (!through || g.driving) { g.hooks.toast('Alarm: somebody is airside who did not come through security', 'bad'); filmed(sim, 'Cameras caught you airside'); g.setWanted(2); return; }
  if (checkGuns(sim)) g.hooks.toast('No guns past security. They are kept at the gate until you leave', 'info');
  const took = screen(sim); if (took !== null) { g.hooks.toast(`Security found ${took} illegal items in your things`, 'bad'); g.setWanted(1); }
}

export const airportPlay: Play = {
  step(g, dt) {
    const a = airfieldOf(g); if (!a) return;
    const at = g.driving ?? g.player, inside = inStrip(a.airside, at.x, at.z);
    let s = games.get(g); if (!s) games.set(g, s = { airside: null, at: { x: at.x, z: at.z }, clock: 0, people: new Map(), crew: [] });
    // Loaded or sent straight there: nothing was crossed.
    if (s.airside !== inside) { if (s.airside !== null && dist2(at.x, at.z, s.at.x, s.at.z) < 100) cross(g, a, inside, s.at); else if (!inside) returnGuns(g.sim); s.airside = inside; }
    s.at.x = at.x; s.at.z = at.z;
    carry(g, s, a, dt);
    if ((s.clock -= dt) > 0) return; s.clock = 0.5; fill(g, s, a);
  },
  crime(g, severity) { if (severity > 0 && onField(g, g.player.x, g.player.z)) { filmed(g.sim, 'Cameras at the airfield'); g.setWanted(2); } },
};
