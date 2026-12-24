/** Pushing a hand truck: where it goes, what stops it, and what can be done with one standing about. The rules are in src/sim/dolly.ts. */
import { clamp, dist2, wrapAngle } from '../core/rng';
import { DOLLY, STACK, add, board, carryAlong, filled, fitsOn, loadOf, paceOf, pushed, spaces, unboard, type Dolly } from '../sim/dolly';
import { isWater } from '../world/city';
import { SPECS } from './carPhysics';
import type { Play } from './features';
import type { Game } from './game';
import { STEP } from './physics';

/** From the player to the middle of the load, the closest it is squeezed before it holds them back, its girth, and the deepest drop it is wheeled over. */
const REACH = 1, CLOSE = 0.64, GIRTH = 0.27, DROP = 0.9, STRIDE = 0.12, /** Metres the wheels roll between two rattles. */ RATTLE = 0.55;
/** How the one in hand moves, for the picture and the pace. Nothing here is saved. */
export interface Rig { id: number; /** Where the player was. */ x: number; y: number; z: number; /** How far it leans back on its wheels, 0 to 1. */ lean: number; roll: number; spin: number; /** Seconds left of being hauled over a step. */ haul: number; n: number; rolled: number; yaw: number; /** What is left of its last jump, so that it is seen to move there. */ off: { x: number; y: number; z: number; yaw: number } }
const rigs = new WeakMap<Game, Rig>();
export const rigOf = (g: Game) => rigs.get(g);

const still = () => ({ x: 0, y: 0, z: 0, yaw: 0 });
const rigFor = (g: Game, t: Dolly): Rig => { const p = g.player, r: Rig = { id: t.id, x: p.x, y: p.y, z: p.z, lean: 0, roll: 0, spin: 0, haul: 0, n: loadOf(g.sim, t).length, rolled: 0, yaw: p.yaw, off: still() }; rigs.set(g, r); return r; };

/** Wheels it out in front of the player from their feet, sliding along whatever is in the way. */
function reachOut(g: Game) {
  const p = g.player, dx = -Math.sin(p.yaw), dz = -Math.cos(p.yaw), q = { x: p.x, z: p.z }; let y = p.y;
  for (let d = 0; d < REACH - 1e-6; d += STRIDE) {
    const was = { ...q }, step = Math.min(STRIDE, REACH - d); q.x += dx * step; q.z += dz * step;
    g.walls.resolve(q, GIRTH, y, STEP, 1.5);
    for (const c of g.traffic.cars) if (Math.abs(c.y - y) < 1.5 && dist2(c.x, c.z, q.x, q.z) < 16 && inCar(c, q)) { Object.assign(q, was); return { ...q, y }; }
    const floor = g.walls.top(q.x, q.z, y, g.ground(q.x, q.z), STEP);
    // Not over the edge of a roof, and not into the sea.
    if (y - floor > DROP || (!g.interiors.at(q.x, q.z) && isWater(g.city, q.x, q.z))) { Object.assign(q, was); break; }
    y = floor;
  }
  return { ...q, y };
}
function inCar(c: { x: number; z: number; yaw: number; kind: keyof typeof SPECS }, q: { x: number; z: number }) {
  const dx = q.x - c.x, dz = q.z - c.z, cs = Math.cos(c.yaw), sn = Math.sin(c.yaw);
  return Math.abs(dx * cs - dz * sn) < SPECS[c.kind].wide / 2 + GIRTH && Math.abs(dx * sn + dz * cs) < SPECS[c.kind].len / 2 + GIRTH;
}
/** Puts it in front of the player at once, as after a ride in the lift. */
export function bringAlong(g: Game) {
  const t = pushed(g.sim); if (!t) return; const p = g.player, q = reachOut(g);
  Object.assign(t, q, { yaw: p.yaw }); carryAlong(g.sim, t); const r = rigs.get(g); if (r) Object.assign(r, { x: p.x, y: p.y, z: p.z, yaw: p.yaw, off: still() });
}
export function grab(g: Game, t: Dolly) {
  if (pushed(g.sim) || g.sim.state.hand) return;
  const was = { ...t }; t.by = 'you'; delete t.left; g.sfx('pickup'); bringAlong(g);
  rigFor(g, t).off = { x: was.x - t.x, y: was.y - t.y, z: was.z - t.z, yaw: wrapAngle(was.yaw - t.yaw) };
}
/** Lets go of it where it stands, crates and all. False if there was nothing to let go of. */
export function letGo(g: Game): boolean {
  const t = pushed(g.sim); if (!t) return false;
  delete t.by; delete t.left; g.sfx('drop', 0.5, t); return true;
}
/** Walking speed behind it, or null for free hands. Everything carried is slower as well, so that is taken out again. */
export function pushPace(g: Game): number | null {
  const t = pushed(g.sim); if (!t) return null; const r = rigs.get(g);
  return (paceOf(g.sim, t) * (r && r.haul > 0 ? DOLLY.steps : 1)) / 0.82;
}

function step(g: Game, dt: number) {
  const { sim, player: p, body } = g, t = pushed(sim);
  let r = rigs.get(g);
  if (r) { const k = Math.exp(-dt * 12); r.off.x *= k; r.off.y *= k; r.off.z *= k; r.off.yaw *= k; }
  if (!t) { if (r) { r.lean *= Math.exp(-dt * 10); r.roll *= Math.exp(-dt * 10); } return; }
  if (!r || r.id !== t.id) r = rigFor(g, t);
  // Both hands are needed for it. It stays behind wherever the player is taken without it.
  if (g.driving || g.flung || g.fallen || g.drone.on || body.swimming || body.climb || sim.state.hand || Math.hypot(p.x - r.x, p.y - r.y, p.z - r.z) > 3) { rigs.delete(g); letGo(g); return; }
  const mx = p.x - r.x, mz = p.z - r.z, fx = -Math.sin(p.yaw), fz = -Math.cos(p.yaw);
  let q = reachOut(g);
  // Up against something: the player stops short, but is only ever held back by as much as they came forward, so turning round and backing off always work.
  const near = Math.hypot(q.x - p.x, q.z - p.z), ahead = mx * fx + mz * fz;
  if (near < CLOSE && ahead > 0) {
    const back = Math.min(ahead, CLOSE - near), to = { x: p.x - fx * back, z: p.z - fz * back }; g.walls.resolve(to, 0.35, p.y, STEP); p.x = to.x; p.z = to.z;
    const v = body.vx * fx + body.vz * fz; if (v > 0) { body.vx -= fx * v; body.vz -= fz * v; } q = reachOut(g);
  }
  const went = Math.hypot(q.x - t.x, q.z - t.z), rose = Math.abs(q.y - t.y);
  if (rose > 0.06 && went > 0.001 && went < 1) { if (r.haul <= 0.1) g.sfx('drop', 0.35, t); r.haul = 0.32; } else r.haul = Math.max(0, r.haul - dt);
  if (went < 1) r.off.y += t.y - q.y;
  t.x = q.x; t.z = q.z; t.y = q.y; t.yaw = near > 0.3 ? Math.atan2(p.x - q.x, p.z - q.z) : p.yaw; carryAlong(sim, t);
  const load = filled(sim, t) / DOLLY.holds, top = loadOf(sim, t).length;
  if (top > r.n) { g.sfx('drop', 1, t); r.lean = Math.max(0, r.lean - 0.25); } r.n = top;
  // Empty it rattles, loaded it rumbles.
  if (went < 1) { r.spin += went; r.rolled += went; } if (r.rolled > RATTLE) { r.rolled %= RATTLE; g.sfx('rattle', clamp(body.speed / 4, 0.25, 1) * (1 - 0.45 * load), t); }
  const turn = dt > 0 ? clamp(wrapAngle(p.yaw - r.yaw) / dt, -3, 3) : 0, want = load * (Math.sin(p.bob) * 0.022 * Math.min(1, body.gait) + turn * 0.018), k = 1 - Math.exp(-dt * 7);
  r.roll += (want - r.roll) * k; r.lean += (1 - r.lean) * (1 - Math.exp(-dt * 9));
  r.x = p.x; r.y = p.y; r.z = p.z; r.yaw = p.yaw;
}

export const dollyPlay: Play = {
  step,
  targets(g, near, out) {
    const { sim } = g, p = g.player, s = sim.state; if (pushed(sim)) return;
    for (const t of s.x.dolly.list) {
      if (t.by !== undefined || !near(t.x, t.z, 2.2) || Math.abs(t.y - p.y) > 1.5) continue;
      const load = loadOf(sim, t), top = load.at(-1), fx = -Math.sin(t.yaw), fz = -Math.cos(t.yaw), tall = load.reduce((n, c) => n + STACK.tall * spaces(c), STACK.base);
      const crate = { x: t.x, y: t.y + Math.max(0.3, tall - 0.15), z: t.z }, bars = { x: t.x - fx * 0.3, y: t.y + 1.1, z: t.z - fz * 0.3 };
      if (s.hand) { const full = !fitsOn(sim, t, s.hand); out.push({ ...crate, label: full ? 'The hand truck is full' : 'Load it on the hand truck', act: () => { if (full) g.hooks.toast('No room on the hand truck', 'bad'); else if (board(sim, t, s.hand!)) { s.hand = null; delete t.left; g.sfx('drop', 1, t); } } }); continue; }
      const push = { label: load.length ? `Push the hand truck · ${load.length} on it` : 'Push the hand truck', act: () => grab(g, t) };
      const take = top && { label: `Pick up ${sim.heldName(top).toLowerCase()}`, act: () => { s.hand = unboard(sim, t); g.sfx('pickup'); } };
      // From behind you reach the handles first, and from the front the crates.
      const front = (p.x - t.x) * fx + (p.z - t.z) * fz > 0;
      out.push(take && front ? { ...crate, ...take, alt: push } : { ...bars, ...push, alt: take });
    }
  },
  home(g) { letGo(g); },
};
/** Stands one near a point, on the floor and clear of the walls. */
export function standOne(g: Game, x: number, z: number, y: number, yaw: number): Dolly {
  const q = { x, z }; g.walls.resolve(q, GIRTH, y, STEP, 1.5); return add(g.sim, { ...q, y: g.walls.top(q.x, q.z, y, g.ground(q.x, q.z), STEP) }, yaw);
}
