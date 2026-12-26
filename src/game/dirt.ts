/**
 * Cleaning tools in the player's hands. B takes out the mop or broom, then the pest sprayer, then puts them away. With
 * the left button held the mop or broom scrubs where the player is looking and grime comes away under its head, and the
 * sprayer lays a cloud that pests drop in (see game/pests.ts). The right button shows what has been missed.
 * Nothing here is saved: what has been wiped is in sim/dirt.ts.
 */
import { REACH, dirtAt, dirtOf, isDirtPlace, onPatch, patchesOf, placeAt, toolOf, wipe, wipedOf, FULL, type Patch } from '../sim/dirt';
import { tire } from '../sim/needs';
import { opened } from '../sim/pests';
import { levelAt } from '../world/interior';
import type { Play } from './features';
import type { Game } from './game';
import { pushed } from '../sim/dolly';
import { cleaned, puff, scrubbed } from './juice';

export type ToolKind = 'mop' | 'broom' | 'sprayer';
type V3 = [number, number, number];
/** A cloud of spray on its way out: from the nozzle to where it settles. */
export interface Cloud { x0: number; y0: number; z0: number; x1: number; y1: number; z1: number; t: number }
/** A damp streak the mop leaves, which dries. */
export interface Streak { x: number; y: number; z: number; n: V3; turn: number; t: number }
export interface Tool {
  kind: ToolKind;
  /** Where the working end is, or where the spray is going, and the way the surface there faces. */
  tip: { x: number; y: number; z: number }; normal: V3;
  working: boolean; /** The right button: missed spots glow. */ sense: boolean;
  /** How dirty the mop head has got, 0 to 1. */ grime: number;
}
interface State {
  tool: Tool | null; use: boolean; sense: boolean;
  phase: number; beat: number; hiss: number; fresh: number; unsaved: boolean;
  clouds: Cloud[]; streaks: Streak[];
  cache: Map<number, { key: string; patches: Patch[] }>;
}
/** Seconds a cloud lasts, and seconds it takes to get where it is going. */
export const CLOUD = { life: 2.4, flight: 0.3, start: 0.3, grow: 0.85, every: 0.09 };
export const STREAK = 4.5;

const states = new WeakMap<Game, State>();
function stateOf(g: Game): State {
  let s = states.get(g);
  if (!s) states.set(g, s = { tool: null, use: false, sense: false, phase: 0, beat: 0, hiss: 0, fresh: 0, unsaved: false, clouds: [], streaks: [], cache: new Map() });
  return s;
}
export const toolOut = (g: Game): Tool | null => states.get(g)?.tool ?? null;
export const cloudsOf = (g: Game): Cloud[] => states.get(g)?.clouds ?? [];
export const streaksOf = (g: Game): Streak[] => states.get(g)?.streaks ?? [];
/** How far round a cloud reaches right now. */
export const cloudSize = (c: Cloud) => CLOUD.start + Math.min(1, c.t) * CLOUD.grow;
export function cloudAt(c: Cloud): V3 {
  const k = Math.min(1, c.t / CLOUD.flight), e = k * (2 - k);
  return [c.x0 + (c.x1 - c.x0) * e, c.y0 + (c.y1 - c.y0) * e, c.z0 + (c.z1 - c.z0) * e];
}
/** What the mouse buttons are doing. */
export function press(g: Game, use: boolean, sense: boolean) { const s = stateOf(g); s.use = use; s.sense = sense; }

const busy = (g: Game) => !!(g.driving || g.riding || g.flung || g.fallen || g.drone.on || g.mini || g.bay || g.cuffing > 0 || g.body.swimming || g.body.climb || g.sim.state.hand || pushed(g.sim));
/** The tools the player has to hand. A sprayer needs a can, unless one is already going on this place. */
export function toolsOf(g: Game): ToolKind[] {
  const floor = toolOf(g.sim), p = g.player, r = g.roomAt(p.x, p.z, p.y), can = g.sim.state.bag.bugspray > 0 || (!!r && opened(g.sim, placeAt(g.sim, r.building, levelAt(p.y), r.lot)));
  return [...(floor ? [floor as ToolKind] : []), ...(can ? ['sprayer' as const] : [])];
}
export function takeOut(g: Game, kind: ToolKind): boolean {
  if (busy(g)) return false;
  const s = stateOf(g), p = g.player;
  s.tool = { kind, tip: { x: p.x - Math.sin(p.yaw), y: p.y, z: p.z - Math.cos(p.yaw) }, normal: [0, 1, 0], working: false, sense: false, grime: s.tool?.kind === kind ? s.tool.grime : 0 };
  s.use = false;
  g.sfx('latch', 0.6);
  return true;
}
export function putAway(g: Game) {
  const s = states.get(g);
  if (!s?.tool) return;
  s.tool = null;
  quiet(g, s);
}
/** The B key: the next tool to hand, and then empty hands. */
export function cycleTool(g: Game) {
  const have = toolsOf(g), now = toolOut(g)?.kind, next = have[now ? have.indexOf(now) + 1 : 0];
  if (next) { takeOut(g, next); return; }
  if (now) { putAway(g); return; }
  g.hooks.toast('Nothing to clean with. Corner stores and garden supplies sell mops, brooms and pest spray.', 'bad');
  g.sfx('deny');
}

/** Keeps what was done. */
function quiet(g: Game, s: State) {
  if (s.unsaved) { s.unsaved = false; g.hooks.save(); }
}

/** The patches of a place, worked out again only when something that lays them out changes. */
export function patchesFor(g: Game, place: number): Patch[] {
  const s = stateOf(g);
  let mach = 0;
  for (const f of g.sim.state.furn) if (f.lot === place) mach = (mach * 31 + f.id * 4 + (f.left > 0 ? 2 : 0) + (f.done > 0 ? 1 : 0)) | 0;
  const job = dirtOf(g.sim).jobs?.[place], key = `${g.city.seed}:${place}:${job ? `j${job.from}` : Math.floor(dirtAt(g.sim, place) * 2)}:${mach}`;
  const hit = s.cache.get(place);
  if (hit?.key === key) return hit.patches;
  const patches = patchesOf(g.sim, place);
  s.cache.set(place, { key, patches });
  return patches;
}

/** Where the player is looking, as far as `far`: how far the first wall or piece of furniture is, and the way there. */
function view(g: Game) {
  const p = g.player, x = p.x, y = p.y + g.body.eye, z = p.z, c = Math.cos(p.pitch);
  return { x, y, z, dx: -Math.sin(p.yaw) * c, dy: Math.sin(p.pitch), dz: -Math.cos(p.yaw) * c };
}
/** A spot on the floor the way the player is looking, between `near` and `far` metres out, short of any wall. Looking level, `ahead` metres out. */
function floorSpot(g: Game, v: ReturnType<typeof view>, near: number, far: number, ahead = far * 0.75) {
  const floor = g.player.y, flat = Math.hypot(v.dx, v.dz) || 1e-3, fx = v.dx / flat, fz = v.dz / flat;
  let d = v.dy < -0.05 ? ((floor - v.y) / v.dy) * flat : ahead;
  d = Math.max(near, Math.min(far, d));
  d = Math.min(d, Math.max(0.3, g.walls.ray(v.x, floor + 0.3, v.z, fx, 0, fz, d + 0.2) - 0.15));
  return { x: v.x + fx * d, y: floor + 0.02, z: v.z + fz * d, fx, fz };
}
/** The grime the player is looking straight at, if any is within reach: a wall or a web as well as the floor. */
function lookedAt(v: ReturnType<typeof view>, patches: Patch[], reach: number) {
  let best: { p: Patch; t: number } | null = null;
  for (const p of patches) {
    const facing = v.dx * p.n[0] + v.dy * p.n[1] + v.dz * p.n[2];
    if (facing > -0.05) continue;
    const t = ((p.o[0] - v.x) * p.n[0] + (p.o[1] - v.y) * p.n[1] + (p.o[2] - v.z) * p.n[2]) / facing;
    if (t < 0.2 || t > reach || (best && t >= best.t)) continue;
    const at = onPatch(p, v.x + v.dx * t, v.y + v.dy * t, v.z + v.dz * t);
    if (at.s > -0.2 && at.s < 1.2 && at.t > -0.2 && at.t < 1.2) best = { p, t };
  }
  return best;
}

const smooth = (to: { x: number; y: number; z: number }, x: number, y: number, z: number, k: number) => { to.x += (x - to.x) * k; to.y += (y - to.y) * k; to.z += (z - to.z) * k; };

function mop(g: Game, s: State, tool: Tool, kind: 'mop' | 'broom', dt: number) {
  const p = g.player, r = g.roomAt(p.x, p.z, p.y), place = r ? placeAt(g.sim, r.building, levelAt(p.y), r.lot) : null;
  const dirty = place !== null && isDirtPlace(g.sim, place) && dirtAt(g.sim, place) > 0, patches = dirty ? patchesFor(g, place) : [];
  const v = view(g), left = patches.filter(q => Math.abs(q.o[1] - p.y) < 3.6 && wipedOf(g.sim, place!, q.id) !== FULL), seen = lookedAt(v, left.filter(q => q.kind === 'wall' || q.kind === 'web'), 3.4);
  const wall = seen && seen.t < g.walls.ray(v.x, v.y, v.z, v.dx, v.dy, v.dz, seen.t + 0.3) + 0.12 ? seen : null;
  // To somebody looking straight ahead the head still shows at the foot of the view: far out, and off to the right,
  // where neither forearm is in the way.
  const floor = floorSpot(g, v, 0.75, 2.6, 2.6), level = Math.max(0, Math.min(1, (v.dy + 0.45) / 0.25));
  const aside = level && Math.max(0, Math.min(0.8 * level, g.walls.ray(floor.x, p.y + 0.3, floor.z, -floor.fz, 0, floor.fx, 1.3) - 0.35));
  if (s.use) s.phase += dt * 9;
  const swing = s.use ? Math.sin(s.phase) * 0.34 : 0, push = s.use ? Math.sin(s.phase * 0.47) * 0.14 : 0;
  let x: number, y: number, z: number;
  if (wall) {
    const n = wall.p.n, ax = -n[2], az = n[0];
    x = v.x + v.dx * wall.t + ax * swing; y = v.y + v.dy * wall.t + push * 1.6; z = v.z + v.dz * wall.t + az * swing;
    tool.normal = n;
  } else {
    const side = swing + aside;
    x = floor.x - floor.fz * side + floor.fx * push; y = floor.y; z = floor.z + floor.fx * side + floor.fz * push;
    tool.normal = [0, 1, 0];
  }
  smooth(tool.tip, x, y, z, 1 - Math.exp(-22 * dt));
  tool.working = s.use;
  tool.grime = Math.max(0, tool.grime - dt * (s.use ? 0 : 0.03));
  if (!s.use) { quiet(g, s); return; }

  const wet = kind === 'mop';
  if ((s.beat -= dt) <= 0) {
    s.beat = 0.36;
    scrubbed(g, tool.tip, wet);
    if (wet) {
      s.streaks.push({ x: tool.tip.x, y: tool.tip.y, z: tool.tip.z, n: tool.normal, turn: p.yaw, t: 0 });
      if (s.streaks.length > 48) s.streaks.shift();
    }
  }
  if (!dirty) return;
  // Only the room the head is in, so nothing comes away through a wall.
  const room = g.roomAt(tool.tip.x, tool.tip.z, p.y), here = room && g.interiors.room(room.building, tool.tip.x, p.y, tool.tip.z), index = here ? here.level.rooms.indexOf(here.room) : -1;
  const w = wipe(g.sim, place, tool.tip.x, tool.tip.y, tool.tip.z, REACH[kind], patches, q => q.level === here?.level.n && q.roomIndex === index);
  if (w.cells) {
    s.unsaved = true;
    s.fresh += w.cells;
    tool.grime = Math.min(1, tool.grime + w.cells * 0.006);
    // What the head picks up flies off it: suds from a mop, dirt from a broom.
    if (s.fresh >= 3) { s.fresh = 0; puff(g, tool.tip, wet ? 'suds' : 'sweepings'); }
  }
  if (w.spotless) {
    let n = 0;
    for (const q of patches) if (q.level === here?.level.n && n < 6) { puff(g, { x: q.o[0] + (q.a[0] + q.b[0]) / 2, y: q.o[1] + (q.a[1] + q.b[1]) / 2, z: q.o[2] + (q.a[2] + q.b[2]) / 2 }, 'shine'); n++; }
    cleaned(g, tool.tip, true);
    g.hooks.toast(`${g.sim.lotName(place)} is spotless.`, 'good');
    tire(g.sim, w.done.length);
    quiet(g, s);
    return;
  }
  if (w.done.length) {
    for (const q of w.done.slice(0, 3)) puff(g, { x: q.o[0] + (q.a[0] + q.b[0]) / 2, y: q.o[1] + (q.a[1] + q.b[1]) / 2, z: q.o[2] + (q.a[2] + q.b[2]) / 2 }, 'shine');
    cleaned(g, tool.tip, false);
    tire(g.sim, w.done.length);
  }
}

function sprayer(g: Game, s: State, tool: Tool, dt: number) {
  const v = view(g), at = floorSpot(g, v, 0.8, 2.6);
  // Aimed up, the cloud goes where the player points: at a wall or into the air.
  const d = Math.min(2.4, Math.max(0.4, g.walls.ray(v.x, v.y, v.z, v.dx, v.dy, v.dz, 2.6) - 0.15)), up = v.dy > -0.2;
  const to = up ? { x: v.x + v.dx * d, y: v.y + v.dy * d, z: v.z + v.dz * d } : { x: at.x, y: at.y + 0.2, z: at.z };
  smooth(tool.tip, to.x, to.y, to.z, 1 - Math.exp(-25 * dt));
  tool.normal = [0, 1, 0];
  tool.working = s.use;
  if (!s.use) { s.hiss = 0; return; }
  if ((s.beat -= dt) <= 0) {
    s.beat = CLOUD.every;
    const scatter = () => (Math.random() - 0.5) * 0.55;
    s.clouds.push({ x0: v.x + at.fx * 0.55 - at.fz * 0.14, y0: v.y - 0.22 + v.dy * 0.5, z0: v.z + at.fz * 0.55 + at.fx * 0.14, x1: to.x + scatter(), y1: to.y + scatter() * 0.3, z1: to.z + scatter(), t: 0 });
    if (s.clouds.length > 40) s.clouds.shift();
  }
  if ((s.hiss -= dt) <= 0) { s.hiss = 0.24; g.sfx('pour', 0.45); puff(g, tool.tip, 'gas'); }
}

export const dirtPlay: Play = {
  step(g, dt) {
    const s = stateOf(g);
    for (let i = s.clouds.length - 1; i >= 0; i--) if ((s.clouds[i].t += dt) > CLOUD.life) s.clouds.splice(i, 1);
    for (let i = s.streaks.length - 1; i >= 0; i--) if ((s.streaks[i].t += dt) > STREAK) s.streaks.splice(i, 1);
    const tool = s.tool;
    if (!tool) return;
    if (busy(g)) { putAway(g); return; }
    // A can that has run out is put down once its place is done with.
    if (!toolsOf(g).includes(tool.kind)) { putAway(g); return; }
    tool.sense = s.sense;
    if (tool.kind === 'sprayer') sprayer(g, s, tool, dt);
    else mop(g, s, tool, tool.kind, dt);
  },
  targets(g, near, out) {
    const p = g.player, r = g.roomAt(p.x, p.z, p.y), have = toolOf(g.sim);
    // With a tool already out there is nothing to offer.
    if (!r || toolOut(g)) return;
    const place = placeAt(g.sim, r.building, levelAt(p.y), r.lot);
    if (!isDirtPlace(g.sim, place) || dirtAt(g.sim, place) < 8) return;
    for (const q of patchesFor(g, place)) {
      if (q.kind === 'wall' || q.kind === 'web' || wipedOf(g.sim, place, q.id) === FULL) continue;
      const x = q.o[0] + (q.a[0] + q.b[0]) / 2, z = q.o[2] + (q.a[2] + q.b[2]) / 2, y = q.o[1];
      if (!near(x, z, 2.4) || Math.abs(p.y - y) > 1.2) continue;
      out.push({
        x, y: y + 0.05, z, reach: 2.5,
        label: have ? `Take out the ${have} (B)` : 'Dirty floor (need a broom or mop)',
        act: () => {
          if (have) takeOut(g, have);
          else { g.hooks.toast('You need a broom ($10) or mop ($18). Corner stores and garden supplies sell them.', 'bad'); g.sfx('deny'); }
        },
      });
    }
  },
  home(g) {
    const s = states.get(g);
    if (s) { putAway(g); s.clouds.length = s.streaks.length = 0; }
  },
};
