import { Rng, hashSeed, dist2, wrapAngle } from '../core/rng';
import { groundHeight } from '../world/city';
import type { Critter, Critters } from '../world/variety';
import type { Play } from './features';
import type { Game } from './game';
import { walkers } from './life';

/**
 * Pigeons, gulls, sparrows, crows, rats, cats and dogs. They live where the city was laid out to have them, come to life
 * near the player, and mind their own business until something gets too close. Drawn by src/render/creatures.ts.
 */
export interface Beast {
  kind: Critter; x: number; y: number; z: number; yaw: number; /** 0 to 1, always the same for the same animal: colour and size. */ tint: number;
  mode: 'rest' | 'go' | 'fly' | 'land' | 'gone'; t: number; hx: number; hz: number; tx: number; ty: number; tz: number; /** Metres walked, or seconds flown, for the legs and wings. */ step: number; speed: number;
}
interface Pack { id: number; at: Critters; list: Beast[]; call: number }
interface Live { packs: Pack[]; look: number; /** Dogs on a lead, by whoever holds it. */ leads: Map<object, Beast>; petted: number }
const games = new WeakMap<Game, Live>(), live = (g: Game) => { let s = games.get(g); if (!s) games.set(g, s = { packs: [], look: 0, leads: new Map(), petted: -99 }); return s; };
const NEAR = 55, FAR = 72, MOST = 56;
export const BIRDS = new Set<Critter>(['pigeons', 'gulls', 'sparrows', 'crows']);
/** How far each strays from home, how fast it goes, and how close is too close. */
const WAYS: Record<Critter, { roam: number; pace: number; run: number; shy: number; call: 'coo' | 'gull' | 'chirp' | 'caw' | 'squeak' | 'meow' | 'bark' }> = {
  pigeons: { roam: 2.6, pace: 0.5, run: 7, shy: 2.6, call: 'coo' }, gulls: { roam: 5, pace: 0.6, run: 8, shy: 4.5, call: 'gull' }, sparrows: { roam: 2.2, pace: 1.1, run: 7, shy: 3.4, call: 'chirp' }, crows: { roam: 4, pace: 0.7, run: 7.5, shy: 4.5, call: 'caw' },
  rats: { roam: 2.4, pace: 1.7, run: 5, shy: 4, call: 'squeak' }, cat: { roam: 4.5, pace: 0.8, run: 5.5, shy: 1.3, call: 'meow' }, dog: { roam: 1.6, pace: 0.9, run: 3, shy: 0, call: 'bark' },
};
/** Rats come out after dark, and birds sleep. */
const about = (k: Critter, hour: number) => (k === 'rats' ? hour > 18.5 || hour < 7 : k === 'cat' || k === 'dog' ? true : hour > 5.5 && hour < 20.5);

function beast(g: Game, kind: Critter, x: number, z: number, r: Rng): Beast { return { kind, x, y: groundHeight(g.city, x, z), z, yaw: r.next() * 6.28, tint: r.next(), mode: 'rest', t: r.next() * 4, hx: x, hz: z, tx: x, ty: 0, tz: z, step: r.next() * 9, speed: 0 }; }
function spawn(g: Game, id: number, at: Critters): Pack {
  const r = new Rng(hashSeed(`${g.city.seed}:beast:${id}`)), list: Beast[] = [], w = WAYS[at.kind];
  for (let i = 0; i < at.n; i++) { const q = { x: at.x + (r.next() - 0.5) * w.roam * 1.6 * (at.n > 1 ? 1 : 0), z: at.z + (r.next() - 0.5) * w.roam * 1.6 * (at.n > 1 ? 1 : 0) }; g.walls.resolve(q, 0.2, 0.15); const b = beast(g, at.kind, q.x, q.z, r); if (at.kind === 'gulls' && i % 2) up(b, 9 + r.next() * 5, 20 + r.next() * 20); list.push(b); }
  return { id, at, list, call: r.next() * 8 };
}
function up(b: Beast, high: number, stay: number) { b.mode = 'fly'; b.t = stay; b.ty = high; }
/** Everything with wings or sense within earshot of a bang clears off. */
export function startle(g: Game, from: { x: number; z: number }, far: number) { for (const p of games.get(g)?.packs ?? []) for (const b of p.list) if (dist2(b.x, b.z, from.x, from.z) < far * far) scare(g, b, from, far > 8); }
function scare(g: Game, b: Beast, from: { x: number; z: number }, loud = false) {
  if (b.mode === 'gone' || b.mode === 'fly') return; const d = Math.hypot(b.x - from.x, b.z - from.z) || 1, dx = (b.x - from.x) / d, dz = (b.z - from.z) / d;
  if (BIRDS.has(b.kind)) { up(b, 5 + b.tint * 6, 7 + b.tint * 9 + (loud ? 8 : 0)); b.yaw = Math.atan2(-dx, -dz) + (b.tint - 0.5) * 1.6; b.speed = 3; if (b.tint < 0.3) g.sfx('flap', 0.7, b); return; }
  if (b.kind === 'dog') { if (loud) { b.t = 2; g.sfx('bark', 1, b); } return; }
  b.mode = 'go'; b.t = b.kind === 'rats' ? 1.6 : 2.5; b.tx = b.x + dx * 9; b.tz = b.z + dz * 9; b.speed = WAYS[b.kind].run; if (b.kind === 'rats' && b.tint < 0.4) g.sfx('squeak', 0.8, b);
}
function move(g: Game, b: Beast, dt: number, shy: (b: Beast) => { x: number; z: number } | null) {
  const w = WAYS[b.kind]; b.t -= dt;
  if (b.mode === 'gone') { if (b.t <= 0 && !shy(b)) { b.mode = 'rest'; b.x = b.hx; b.z = b.hz; b.t = 2; } return; }
  if (b.mode === 'fly') {
    // Up and round in a wide circle over home, and down again once it is quiet.
    b.step += dt; const cx = b.x - b.hx, cz = b.z - b.hz, d = Math.hypot(cx, cz), want = d > 7 ? Math.atan2(cx, cz) + 1.1 : b.yaw + 0.5 * dt * 30; b.yaw += wrapAngle(want - b.yaw) * Math.min(1, dt * 1.6); b.speed += (w.run - b.speed) * dt * 2;
    b.x -= Math.sin(b.yaw) * b.speed * dt; b.z -= Math.cos(b.yaw) * b.speed * dt; b.y += Math.max(-2, Math.min(4, b.ty - b.y)) * dt * 1.3; if (b.t <= 0) { if (shy({ ...b, x: b.hx, z: b.hz })) b.t = 4; else { b.mode = 'land'; b.t = 0; } } return;
  }
  if (b.mode === 'land') {
    b.step += dt; const dx = b.hx - b.x, dz = b.hz - b.z, d = Math.hypot(dx, dz), y = groundHeight(g.city, b.hx, b.hz), v = Math.min(w.run, 1.2 + d); b.yaw += wrapAngle(Math.atan2(-dx, -dz) - b.yaw) * Math.min(1, dt * 5); const m = Math.min(d, v * dt); if (d > 0.01) { b.x += (dx / d) * m; b.z += (dz / d) * m; }
    b.y += (y - b.y) * Math.min(1, dt * v / Math.max(0.6, d)); if (d < 0.25 && b.y - y < 0.12) { b.y = y; b.mode = 'rest'; b.t = 1 + b.tint * 3; } return;
  }
  const s = shy(b); if (s) { scare(g, b, s); if (b.mode !== 'go') return; }
  if (b.mode === 'rest') {
    b.speed = 0; if (b.t > 0) return; b.mode = 'go'; const a = Math.random() * 6.28, r = Math.random() * w.roam; b.tx = b.hx + Math.cos(a) * r; b.tz = b.hz + Math.sin(a) * r; b.t = 5; b.speed = w.pace; return;
  }
  const dx = b.tx - b.x, dz = b.tz - b.z, d = Math.hypot(dx, dz), m = Math.min(d, b.speed * dt); if (d > 0.01) { b.yaw += wrapAngle(Math.atan2(-dx, -dz) - b.yaw) * Math.min(1, dt * 9); b.x += (dx / d) * m; b.z += (dz / d) * m; b.step += m; }
  const hit = g.walls.resolve(b, 0.16, b.y); b.y = groundHeight(g.city, b.x, b.z);
  if (d < 0.08 || hit || b.t <= 0) { if (b.speed > w.pace && b.kind === 'rats') { b.mode = 'gone'; b.t = 15; } else { b.mode = 'rest'; b.t = (b.kind === 'cat' || b.kind === 'dog' ? 4 : 0.5) + Math.random() * (b.kind === 'cat' ? 9 : b.kind === 'rats' ? 1.4 : 3); } }
}
/** Every animal to draw, and for those on a lead who holds it. */
export function* beasts(g: Game): Generator<[Beast, { x: number; y: number; z: number; yaw: number } | null]> { const l = games.get(g); if (!l) return; for (const p of l.packs) for (const b of p.list) if (b.mode !== 'gone') yield [b, null]; for (const [who, b] of l.leads) yield [b, who as never]; }

type Extras = (g: Game) => Map<number, Critters>;
let extras: Extras = () => new Map();
/** Strays that come and go with the look of a block, by an id above those of the city's own. */
export const moreBeasts = (f: Extras) => { extras = f; };
export const animalPlay: Play = {
  step(g, dt) {
    const l = live(g), more = extras(g), p = g.player, hour = g.sim.state.hour, away = (q: { x: number; z: number }) => Math.sqrt(dist2(q.x, q.z, p.x, p.z));
    if ((l.look -= dt) <= 0) {
      l.look = 0.7; l.packs = l.packs.filter(k => away(k.at) < FAR && (about(k.at.kind, hour) || away(k.at) < 25) && (k.id < 1e6 || more.has(k.id))); const on = new Set(l.packs.map(k => k.id)); let n = l.packs.reduce((t, k) => t + k.list.length, 0);
      for (const { c, id } of [...(g.city.life?.animals ?? []).entries(), ...more].map(([id, c]) => ({ c, id, d: away(c) })).filter(q => q.d < NEAR && !on.has(q.id) && about(q.c.kind, hour)).sort((a, b) => a.d - b.d)) { if (n + c.n > MOST + 10) break; l.packs.push(spawn(g, id, c)); n += c.n; }
    }
    const v = Math.hypot(g.body.vx ?? 0, g.body.vz ?? 0), cars = g.traffic.cars.filter(c => Math.abs(c.speed) > 2.5 && away(c) < 60), loud = g.drone.on || g.driving ? 0 : g.body.crouched ? 0.55 : v > 4 ? 1.7 : 1;
    const shy = (b: Beast) => { const w = WAYS[b.kind].shy; if (!w) return null; if (Math.abs(p.y - b.y) < 2.5 && dist2(b.x, b.z, p.x, p.z) < (w * loud) ** 2) return p; for (const c of cars) if (dist2(b.x, b.z, c.x, c.z) < 20) return c; return null; };
    for (const k of l.packs) {
      for (const b of k.list) move(g, b, dt, shy);
      if ((k.call -= dt) <= 0) { const q = k.list[Math.floor(Math.random() * k.list.length)]; k.call = (k.at.kind === 'dog' ? 9 : k.at.kind === 'sparrows' ? 3 : 7) + Math.random() * 12; if (q && q.mode !== 'gone' && away(q) < 45) { g.sfx(WAYS[k.at.kind].call, 1, q); if (k.at.kind === 'dog' && away(q) < 8) { q.yaw = Math.atan2(-(p.x - q.x), -(p.z - q.z)); k.call = 2.5; } } }
    }
    // Dogs keep to their owner's side.
    const out = walkers(g), was = l.leads; l.leads = new Map(); for (const a of out) {
      const x = a.x - Math.sin(a.yaw) * 0.9 - Math.cos(a.yaw) * 0.55, z = a.z - Math.cos(a.yaw) * 0.9 + Math.sin(a.yaw) * 0.55, b = was.get(a) ?? { ...beast(g, 'dog', x, z, new Rng(a.look)) }; const dx = x - b.x, dz = z - b.z, d = Math.hypot(dx, dz), m = d > 4 ? d : Math.min(d, dt * Math.max(0.5, d * 3)); if (d > 0.02) { b.x += (dx / d) * m; b.z += (dz / d) * m; b.yaw += wrapAngle(Math.atan2(-dx, -dz) - b.yaw) * Math.min(1, dt * 5); }
      b.mode = m > 0.2 * dt ? 'go' : 'rest'; b.t = 0; b.step += m; b.y = groundHeight(g.city, b.x, b.z); l.leads.set(a, b);
    }
  },
  targets(g, near, out) {
    const l = games.get(g); if (!l || g.driving) return;
    for (const [b] of beasts(g)) if ((b.kind === 'cat' || b.kind === 'dog') && near(b.x, b.z, 2)) out.push({ x: b.x, y: b.y + 0.4, z: b.z, label: `Pet the ${b.kind}`, act: () => { b.mode = 'rest'; b.t = 4; b.yaw = Math.atan2(-(g.player.x - b.x), -(g.player.z - b.z)); g.hooks.strike(); g.sfx(b.kind === 'cat' ? 'meow' : 'bark', 0.7, b); g.hooks.toast(b.kind === 'cat' ? (b.tint < 0.5 ? 'It leans into your hand and pretends not to.' : 'It allows this. For now.') : b.tint < 0.5 ? 'Tail going like a propeller.' : 'You have a friend for life.', 'good'); } });
  },
};
