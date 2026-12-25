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
  boiler: [step('valves', 'wrench', 'wrench', 1.05, 'steam'), step('pressure', 'wrench', 'wrench', 0.85, 'steam'), step('pilot', 'torch', 'wipe', 0.45, 'weld')],
  fuses: [step('pull', 'pliers', 'pry', 1.35, 'zap'), step('wires', 'driver', 'turn', 1.3, 'zap')],
  door: [step('lift', 'crowbar', 'pry', 0.95, 'chips'), step('screws', 'driver', 'turn', 1.15, 'weld'), step('latch', 'hammer', 'strike', 1.05, 'chips', { sound: 'hammer' })],
  flood: [step('seek', 'mop', 'sweep', 0, 'splash'), step('crank', 'wrench', 'wrench', 0.5, 'drip'), step('pump', 'pump', 'pump', 0.85, 'splash')],
  holes: [step('pull', 'crowbar', 'pry', 1.2, 'crumb'), step('spread', 'trowel', 'wipe', 1.2, 'grit', { sound: 'trowel' })],
  stairs: [step('pull', 'crowbar', 'pry', 0.3, 'chips'), step('spread', 'saw', 'saw', 0.74, 'chips', { sound: 'saw', end: 'snap' }), step('screws', 'hammer', 'strike', 0.3, 'chips', { sound: 'hammer' })],
  leak: [step('seek', 'torch', 'wipe', 0.2, 'drip'), step('spread', 'trowel', 'wipe', 0.12, 'splash', { sound: 'trowel' })],
  vent: [step('lift', 'wrench', 'wrench', 0.55, 'weld'), step('screws', 'driver', 'turn', 0.45, 'weld')],
  storage: [step('pull', 'saw', 'saw', 0.95, 'weld', { sound: 'saw' }), step('screws', 'hammer', 'strike', 1.0, 'weld', { sound: 'hammer' })],
  walls: [step('pull', 'crowbar', 'pry', 1.3, 'crumb'), step('spread', 'trowel', 'wipe', 1.3, 'grit', { sound: 'trowel' }), step('wipe', 'roller', 'roll', 1.35, 'splash')],
  floor: [step('pull', 'crowbar', 'pry', 0.15, 'chips'), step('screws', 'hammer', 'strike', 0.15, 'chips', { sound: 'hammer' })],
  clean: [step('mop', 'mop', 'sweep', 0, 'splash', { sound: 'pour', end: 'chime' }), step('broom', 'broom', 'sweep', 0, 'grit', { sound: 'slip', end: 'chime' })],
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
const hand = (x: number, y: number, z: number, w = 1): Reach => ({ x, y, z, w });
const TAU = Math.PI * 2;

/** Where the hands and the end of the tool are, `u` of the way through a stroke, for work `h` up and OFF ahead. */
export function stroke(m: Motion, u: number, h: number, t: number): { tip: V3; right: Reach; left: Reach | null; roll: number } {
  const z = -OFF;
  switch (m) {
    case 'strike': { // swung back slowly, brought down fast
      const a = u < 0.6 ? 1.15 * ease(u / 0.6) : u < 0.74 ? 1.15 * (1 - ((u - 0.6) / 0.14) ** 2) : 0.1 * Math.sin(((u - 0.74) / 0.26) * Math.PI), L = 0.24;
      const g: V3 = [0.1, h + 0.11 * a, z + L + 0.05 * a];
      return { tip: [g[0] - 0.03, g[1] + Math.sin(a) * L, g[2] - Math.cos(a) * L], right: hand(...g), left: hand(-0.1, h - 0.02, z + 0.08), roll: 0 };
    }
    case 'turn': { const L = 0.22, push = 0.02 * Math.sin(Math.PI * u); return { tip: [0.08, h, z - push * 0.5], right: hand(0.08, h, z + L - push), left: hand(-0.14, h - 0.04, z + 0.08), roll: (Math.floor(t / EVERY.turn) + ease(u / 0.7)) * Math.PI }; }
    case 'wrench': { // hauled round, then ratcheted back
      const a = u < 0.72 ? -0.6 + 1.25 * ease(u / 0.72) : 0.65 - 1.25 * ease((u - 0.72) / 0.28), L = 0.28, x = -0.05;
      return { tip: [x, h, z], right: hand(x + Math.cos(a) * L, h - Math.sin(a) * L, z + 0.16), left: hand(x - 0.16, h + 0.02, z + 0.16), roll: 0 };
    }
    case 'pry': { // leant on until something gives
      const pull = u < 0.82 ? ease(u / 0.82) : 1 - ease((u - 0.82) / 0.18), p = -0.15 + 0.75 * pull, L = 0.4, shake = u > 0.45 && u < 0.82 ? Math.sin(t * 47) * 0.008 : 0;
      const g: V3 = [0.12 + shake, h - Math.sin(p) * L, z + Math.cos(p) * L];
      return { tip: [0.04, h, z], right: hand(...g), left: hand(0.09, g[1] + Math.sin(p) * 0.17, g[2] - Math.cos(p) * 0.17), roll: 0 };
    }
    case 'saw': { const s = Math.sin(u * TAU) * 0.15, dy = -0.45, dz = -0.89, L = 0.34; return { tip: [0.1, h + dy * s, z + dz * s - 0.04], right: hand(0.12, h - dy * (L - s), z - 0.04 - dz * (L - s)), left: hand(-0.18, h - 0.03, z + 0.06), roll: 0 }; }
    case 'wipe': { const a = (t / EVERY.wipe) * TAU, x = 0.06 + Math.sin(a * 0.5) * 0.24, y = h + Math.sin(a) * 0.1; return { tip: [x, y, z], right: hand(x + 0.04, y - 0.02, z + (h < 0.4 ? 0.3 : 0.12)), left: null, roll: Math.sin(a) * 0.4 }; }
    case 'roll': { // up and down the wall on a long handle
      const y = h + Math.sin(u * TAU) * 0.42, x = 0.08 + Math.sin(t * 0.7) * 0.18, g: V3 = [0.14, h - 0.28 + Math.sin(u * TAU) * 0.18, z + 0.42];
      return { tip: [x, y, z], right: hand(...g), left: hand(g[0] + (x - g[0]) * 0.34 - 0.1, g[1] + (y - g[1]) * 0.34, g[2] + (z - g[2]) * 0.34), roll: 0 };
    }
    case 'sweep': { // the head swings from side to side on the floor, the hands follow it
      const x = Math.sin(u * TAU) * 0.38, far = -SWEEP_OFF - 0.08 + Math.cos(u * TAU * 2) * 0.07, on = (k: number): Reach => hand(x + (0.08 - x) * k, 0.05 + 1.2 * k, far + (-0.1 - far) * k);
      return { tip: [x, 0.02, far], right: on(0.72), left: on(0.92), roll: 0 };
    }
    case 'pump': { const y = h + Math.sin(u * TAU) * 0.17; return { tip: [0.04, y, z], right: hand(0.16, y, z + 0.18), left: hand(-0.08, y, z + 0.18), roll: 0 }; }
  }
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
  // Stood back, the hands come down off the work.
  const ease0 = resting ? Math.max(0, 1 - (at - SPELL) / 0.4) : Math.min(1, at / 0.4);
  J.reach = [{ ...m.right, w: m.right.w * ease0 }, m.left && { ...m.left, w: ease0 }];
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
