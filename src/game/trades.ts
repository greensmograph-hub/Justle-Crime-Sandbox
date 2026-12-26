/**
 * What somebody at a repair does with their hands. Each job goes through the stages of its repair game (handyRules.ts), one
 * after another, each with its own tool, movement and sounds, so that a worker is seen to do what the player would.
 * Nothing here changes the game: the work itself is done by src/sim/repairs.ts as time passes.
 */
import type { Sfx } from '../audio';
import type { Reach } from '../render/peopleMotion';
import type { Trade } from '../render/people';
import { RIGHT, WORK } from '../ui/handy';
import type { FaultKind } from '../world/damage';
import type { Stage } from './handyRules';
import { puff, type PuffKind } from './juice';
import type { Game } from './game';

export type ToolId = 'hammer' | 'driver' | 'wrench' | 'crowbar' | 'saw' | 'cloth' | 'trowel' | 'torch' | 'roller' | 'mop' | 'broom' | 'pump' | 'pliers';
/** The things that stand about while a job is on. */
export type Kit = 'box' | 'lamp' | 'horse' | 'bucket' | 'tub' | 'boards';
export type V3 = [number, number, number];
/** A worker's hands and what is in them. Points are from between their feet: x to their right, y up, -z ahead. */
export interface Job extends Trade {
  tool: ToolId; /** Where the working end of the tool is. */ tip: V3; /** How far the tool is turned round its own length. */ roll: number;
  /** How far along the whole job is, 0 to 1, and what stands about. */ done: number; kit: readonly Kit[];
}
type Motion = 'strike' | 'turn' | 'wrench' | 'pry' | 'saw' | 'wipe' | 'roll' | 'sweep' | 'pump';
export interface Step {
  stage: Stage | 'mop' | 'broom'; tool: ToolId; motion: Motion; clip: Trade['clip']; low?: boolean;
  /** Height of the work, and seconds for one stroke. */ h: number; every: number; sound: Sfx; end: Sfx; bit: PuffKind;
}
const CLIP: Record<Motion, Trade['clip']> = { strike: 'hammer', turn: 'screwdrive', wrench: 'wrench', pry: 'pryNail', saw: 'saw', wipe: 'wipeWall', roll: 'paintWall', sweep: 'mop', pump: 'saw' };
const EVERY: Record<Motion, number> = { strike: 0.7, turn: 0.8, wrench: 1.4, pry: 1.8, saw: 0.55, wipe: 1.1, roll: 1.3, sweep: 1.5, pump: 0.9 };
/** A height under this is worked at from a squat. */
const LOW = 0.7;
function step(stage: Step['stage'], tool: ToolId, motion: Motion, h: number, bit: PuffKind, more: Partial<Step> = {}): Step {
  const play = WORK[stage] ?? RIGHT[stage] ?? 'tick', low = motion !== 'sweep' && h < LOW;
  return { stage, tool, motion, h, bit, clip: motion === 'sweep' && tool === 'broom' ? 'sweep' : CLIP[motion], low, every: EVERY[motion], sound: play, end: RIGHT[stage] ?? 'pickup', ...more };
}
export const TRADES: Record<FaultKind | 'walls' | 'floor' | 'clean', readonly Step[]> = {
  windows: [step('pry', 'crowbar', 'pry', 1.4, 'chips'), step('screws', 'hammer', 'strike', 1.35, 'chips', { sound: 'hammer' }), step('wipe', 'cloth', 'wipe', 1.35, 'splash')],
  boiler: [step('valves', 'wrench', 'wrench', 1.05, 'steam'), step('pressure', 'wrench', 'wrench', 1.1, 'steam'), step('pilot', 'torch', 'wipe', 0.45, 'weld')],
  fuses: [step('pull', 'pliers', 'pry', 1.35, 'zap'), step('wires', 'driver', 'turn', 1.3, 'zap')],
  door: [step('lift', 'crowbar', 'pry', 1.08, 'chips'), step('screws', 'driver', 'turn', 1.15, 'weld'), step('latch', 'hammer', 'strike', 1.05, 'chips', { sound: 'hammer' })],
  flood: [step('seek', 'mop', 'sweep', 0, 'splash'), step('crank', 'wrench', 'wrench', 0.5, 'drip'), step('pump', 'pump', 'pump', 1.02, 'splash')],
  holes: [step('pull', 'crowbar', 'pry', 1.2, 'crumb'), step('spread', 'trowel', 'wipe', 1.2, 'grit', { sound: 'trowel' })],
  stairs: [step('pull', 'crowbar', 'pry', 0.3, 'chips'), step('spread', 'saw', 'saw', 0.82, 'chips', { sound: 'saw', end: 'snap' }), step('screws', 'hammer', 'strike', 0.3, 'chips', { sound: 'hammer' })],
  leak: [step('seek', 'torch', 'wipe', 0.2, 'drip'), step('spread', 'trowel', 'wipe', 0.12, 'splash', { sound: 'trowel' })],
  vent: [step('lift', 'wrench', 'wrench', 0.55, 'weld'), step('screws', 'driver', 'turn', 0.45, 'weld')],
  storage: [step('pull', 'saw', 'saw', 0.95, 'weld', { sound: 'saw' }), step('screws', 'hammer', 'strike', 1.07, 'weld', { sound: 'hammer' })],
  walls: [step('pull', 'crowbar', 'pry', 1.3, 'crumb'), step('spread', 'trowel', 'wipe', 1.3, 'grit', { sound: 'trowel' }), step('wipe', 'roller', 'roll', 1.35, 'splash')],
  floor: [step('pull', 'crowbar', 'pry', 0.15, 'chips'), step('screws', 'hammer', 'strike', 0.15, 'chips', { sound: 'hammer' })],
  clean: [step('mop', 'mop', 'sweep', 0, 'splash', { sound: 'pour', end: 'chime' }), step('broom', 'broom', 'sweep', 0, 'sweepings', { sound: 'slip', end: 'chime' })],
};
const KIT: Record<keyof typeof TRADES, readonly Kit[]> = {
  windows: ['box', 'lamp', 'boards'], boiler: ['box', 'lamp'], fuses: ['box', 'lamp'], door: ['box', 'boards'], flood: ['bucket', 'lamp'], holes: ['tub', 'lamp'],
  stairs: ['horse', 'box'], leak: ['tub', 'box'], vent: ['box'], storage: ['horse', 'box', 'lamp'], walls: ['tub', 'lamp'], floor: ['boards', 'box'], clean: ['bucket'],
};
/** Seconds at one stage, and then stood back looking at it. */
export const SPELL = 9, REST = 1.6;
/** How far off the work somebody stands, and off a patch of floor they are cleaning. */
export const OFF = 0.6, SWEEP_OFF = 0.85;
/** Nobody further off than this is heard or throws anything up. */
const HEARD = 32;

export interface Busy { job: Job; /** Seconds at it, and strokes made. */ t: number; strokes: number; stage: number }
export const busy = (): Busy => ({ job: { clip: 'hammer', t: 0, low: false, reach: [null, null], look: 0, tool: 'hammer', tip: [0, 1, -OFF], roll: 0, done: 0, kit: [] }, t: 0, strokes: 0, stage: 0 });

const ease = (k: number) => { const t = Math.max(0, Math.min(1, k)); return t * t * (3 - 2 * t); };
const hand = (x: number, y: number, z: number, d?: V3, close?: number): Reach => ({ x, y, z, w: 1, d, close });
const TAU = Math.PI * 2;
/** Upright, for a hand that carries a saw by its grip. */
const UPRIGHT: V3 = [0, 0.89, -0.45], AHEAD: V3 = [0, -0.45, -0.89];
const toward = (from: V3, to: V3): V3 => [to[0] - from[0], to[1] - from[1], to[2] - from[2]];

/**
 * Where the hands and the end of the tool are, `u` of the way through a stroke, for work `h` up and OFF ahead. A hand with a
 * direction is closed round a handle. The second hand of a tool held in both is placed by `second`.
 */
export function stroke(m: Motion, u: number, h: number, t: number): { tip: V3; right: Reach; left: Reach | null; roll: number } {
  const z = -OFF;
  switch (m) {
    case 'strike': { // swung back slowly, brought down fast
      const a = u < 0.6 ? 1.15 * ease(u / 0.6) : u < 0.74 ? 1.15 * (1 - ((u - 0.6) / 0.14) ** 2) : 0.1 * Math.sin(((u - 0.74) / 0.26) * Math.PI), L = 0.22, tilt = h < 0.5 ? -0.5 : 0.7;
      const g: V3 = [0.1, h - Math.sin(tilt) * L + 0.11 * a, z + Math.cos(tilt) * L + 0.05 * a], d: V3 = [-0.12, Math.sin(tilt + a), -Math.cos(tilt + a)];
      return { tip: [g[0] + d[0] * L, g[1] + d[1] * L, g[2] + d[2] * L], right: hand(...g, d), left: hand(-0.1, h - 0.02, z + 0.08), roll: 0 };
    }
    case 'turn': { const L = 0.2, push = 0.02 * Math.sin(Math.PI * u); return { tip: [0.08, h, z - push * 0.5], right: hand(0.08, h, z + L - push, [0, 0, -1]), left: hand(-0.14, h - 0.04, z + 0.08), roll: (Math.floor(t / EVERY.turn) + ease(u / 0.7)) * Math.PI }; }
    case 'wrench': { // hauled round, then ratcheted back
      const a = u < 0.72 ? -0.6 + 1.25 * ease(u / 0.72) : 0.65 - 1.25 * ease((u - 0.72) / 0.28), L = 0.27, x = -0.05;
      const g: V3 = [x + Math.cos(a) * L, h - Math.sin(a) * L, z + 0.18], tip: V3 = [x, h, z];
      return { tip, right: hand(...g, toward(g, tip)), left: hand(x - 0.16, h + 0.02, z + 0.16), roll: 0 };
    }
    case 'pry': { // leant on until something gives
      const pull = u < 0.82 ? ease(u / 0.82) : 1 - ease((u - 0.82) / 0.18), p = -0.15 + 0.75 * pull, L = 0.4, shake = u > 0.45 && u < 0.82 ? Math.sin(t * 47) * 0.008 : 0;
      // Down at the floor or a stair the bar comes up out of the work to the hands, not down to them.
      const rise = h < 0.5 ? Math.sin(0.6 + p * 0.5) : -Math.sin(p), flat = Math.sqrt(1 - rise * rise), g: V3 = [0.12 + shake, h + rise * L, z + flat * L], tip: V3 = [0.04, h, z];
      return { tip, right: hand(...g, toward(g, tip)), left: hand(0.08, h + rise * L * 0.5, z + flat * L * 0.5), roll: 0 };
    }
    case 'saw': { const s = Math.sin(u * TAU) * 0.15, L = 0.34, [, dy, dz] = AHEAD; return { tip: [0.1, h + dy * s, z + dz * s - 0.04], right: hand(0.12, h - dy * (L - s), z - 0.04 - dz * (L - s), UPRIGHT), left: hand(-0.18, h - 0.03, z + 0.06), roll: 0 }; }
    case 'wipe': { const a = (t / EVERY.wipe) * TAU, x = 0.06 + Math.sin(a * 0.5) * 0.24, y = h + Math.sin(a) * 0.1, g: V3 = [x + 0.04, Math.max(0.3, y - 0.02), z + (h < 0.4 ? 0.22 : 0.14)], tip: V3 = [x, y, z]; return { tip, right: hand(...g, toward(g, tip)), left: null, roll: Math.sin(a) * 0.4 }; }
    case 'roll': { // up and down the wall on a long handle
      const y = h + Math.sin(u * TAU) * 0.3, x = 0.0 + Math.sin(t * 0.7) * 0.14, g: V3 = [0.05, h - 0.29 + Math.sin(u * TAU) * 0.13, z + 0.43], tip: V3 = [x, y, z];
      return { tip, right: hand(...g, toward(g, tip)), left: null, roll: 0 };
    }
    case 'sweep': { // the head swings from side to side on the floor, the hands follow it
      const x = Math.sin(u * TAU) * 0.3, far = -SWEEP_OFF - 0.08 + Math.cos(u * TAU * 2) * 0.07, k = 0.73;
      const g: V3 = [x + (0.1 - x) * k, 0.11 + 1.14 * k, far + (-0.1 - far) * k];
      return { tip: [x, 0.02, far], right: hand(...g), left: null, roll: 0 };
    }
    case 'pump': { // both on the bar over the barrel
      const y = h + Math.sin(u * TAU) * 0.15, at = z + 0.18; return { tip: [0.04, y, at], right: hand(0.17, y, at, [-1, 0, 0]), left: hand(-0.09, y, at, [1, 0, 0]), roll: 0 }; }
  }
}
/** Where the hands are while they are stood back, with whatever they carry. */
const carry = (tool: ToolId, low: boolean): { at: V3; d: V3 } => tool === 'mop' || tool === 'broom' ? { at: [0.18, 1, -0.3], d: [0, 1, 0] }
  : { at: [0.22, low ? 0.74 : 1.04, -0.24], d: BOTH[tool] ? [-0.72, 0.69, -0.05] : tool === 'saw' ? UPRIGHT : AHEAD };
/** How thick each tool is where the hand goes round it, in metres: as its model in render/trades.ts has it. */
export const HANDLE: Record<ToolId, number> = { hammer: 0.019, driver: 0.0225, wrench: 0.018, crowbar: 0.0125, saw: 0.017, cloth: 0.024, trowel: 0.015, torch: 0.022, roller: 0.0145, mop: 0.0145, broom: 0.0145, pump: 0.018, pliers: 0.021 };
/** How far up the handle from the right hand the left one goes, on the tools held in both. */
const BOTH: Partial<Record<ToolId, number>> = { crowbar: 0.18, roller: 0.26, mop: 0.27, broom: 0.27 };
/**
 * Sets both hands of a stroke, `k` of the way from carrying the tool to working with it. The second hand of a tool held in both
 * is put on the same handle as the first, so that neither can come off it.
 */
function grasp(m: ReturnType<typeof stroke>, tool: ToolId, low: boolean, k: number): [Reach, Reach | null] {
  const c = carry(tool, low), r = m.right, pole = tool === 'mop' || tool === 'broom', thick = HANDLE[tool];
  if (tool === 'pump') return [{ ...r, w: k, r: thick }, m.left && { ...m.left, w: k, r: thick }];
  const at: V3 = [c.at[0] + (r.x - c.at[0]) * k, c.at[1] + (r.y - c.at[1]) * k, c.at[2] + (r.z - c.at[2]) * k];
  // A mop's handle runs from the head on the floor through the hands, and the others the way the tool points.
  let d: V3 = pole ? toward([m.tip[0], 0.11, m.tip[2]], at) : r.d ? [c.d[0] + (r.d[0] - c.d[0]) * k, c.d[1] + (r.d[1] - c.d[1]) * k, c.d[2] + (r.d[2] - c.d[2]) * k] : c.d;
  const long = Math.hypot(...d) || 1; d = [d[0] / long, d[1] / long, d[2] / long];
  const right = { ...hand(...at, d), r: thick }, up = BOTH[tool];
  if (up) return [right, { ...hand(at[0] + d[0] * up, at[1] + d[1] * up, at[2] + d[2] * up, d), r: thick }];
  // A free hand braces on the work or pinches what is being fixed to it.
  return [right, m.left && { ...m.left, w: k, close: 0.35 }];
}
/** The part of a stroke at which it lands. */
const LANDS: Record<Motion, number> = { strike: 0.74, turn: 0.55, wrench: 0.66, pry: 0.82, saw: 0.3, wipe: 0.5, roll: 0.3, sweep: 0.3, pump: 0.75 };

/** A point of the worker's own, in the world. */
export function toWorld(a: { x: number; y: number; z: number; yaw: number }, p: V3 | readonly number[]) {
  const c = Math.cos(a.yaw), s = Math.sin(a.yaw);
  return { x: a.x + c * p[0] + s * p[2], y: a.y + p[1], z: a.z + c * p[2] - s * p[0] };
}

/**
 * Moves one worker on by `dt` seconds at a trade: sets where their hands are, and at the end of each stroke makes the noise
 * and throws up whatever the tool throws up.
 */
export function ply(g: Game, a: { x: number; y: number; z: number; yaw: number }, b: Busy, trade: keyof typeof TRADES, done: number, dt: number) {
  const steps = TRADES[trade], was = b.t; b.t += dt;
  const turn = SPELL + REST, round = Math.floor(b.t / turn), at = b.t - round * turn, q = steps[round % steps.length];
  const resting = at >= SPELL, u = (Math.min(at, SPELL) / q.every) % 1, m = stroke(q.motion, resting ? 0 : u, q.h, b.t), J = b.job;
  Object.assign(J, { clip: q.clip, low: !!q.low, tool: q.tool, tip: m.tip, roll: m.roll, done, kit: KIT[trade], t: resting ? J.t : b.t });
  // Stood back, they bring the tool down to their side without letting go of it.
  const k = resting ? 1 - ease((at - SPELL) / 0.4) : ease(at / 0.4);
  J.reach = grasp(m, q.tool, !!q.low, k);
  J.look = Math.atan2(1.55 - Math.max(0.1, q.h) - (q.low ? 0.6 : 0), OFF);
  const near = Math.hypot(a.x - g.player.x, a.z - g.player.z) < HEARD && Math.abs(a.y - g.player.y) < 4;
  if (!near) return;
  const tip = toWorld(a, m.tip), floor = a.y + 0.02;
  // The stage is finished: the sound the game makes for getting it right, and a glint on the work.
  if (was < round * turn + SPELL && b.t >= round * turn + SPELL) { g.sfx(q.end, 0.5, tip); puff(g, tip, 'shine'); return; }
  if (resting) return;
  const last = ((Math.max(0, Math.min(SPELL, was - round * turn)) / q.every) + 1 - LANDS[q.motion]) | 0, now = ((at / q.every) + 1 - LANDS[q.motion]) | 0;
  if (now <= last) return;
  b.strokes++;
  const big = b.strokes % 4 === 0;
  g.sfx(q.sound, big ? 0.8 : 0.55, tip);
  puff(g, tip, q.bit, floor);
  // Every fourth one bites harder.
  if (big) { puff(g, tip, q.motion === 'sweep' ? 'shine' : q.bit, floor); if (q.motion === 'strike') puff(g, tip, 'weld', floor); if (q.motion === 'pry') g.sfx('snap', 0.35, tip); }
  else if (q.motion === 'saw' || q.motion === 'strike') puff(g, { x: tip.x, y: floor + 0.01, z: tip.z }, 'grit', floor);
}
