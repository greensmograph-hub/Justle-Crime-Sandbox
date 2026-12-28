/**
 * Game juice: the small answers a job gives back. Anything that happens in the world is queued here and
 * src/render/juice.ts draws it, so later chains only have to ask for it. Nothing here changes the game.
 */
import type { Sfx } from '../audio';
import type { At } from './acoustics';
import type { Furn, Person } from '../sim/sim';
import type { Play } from './features';
import type { Game } from './game';

export type PuffKind = 'soil' | 'water' | 'leaf' | 'steam' | 'spark' | 'mist' | 'paper' | 'dust' | 'shine' | 'suds' | 'sweepings' | 'gas'
  /** Electric sparks, hot metal off a tool, one falling drop and where it lands, plaster crumbs, a cloud of wall dust, wood chips, glass and black smoke. */
  | 'zap' | 'weld' | 'drip' | 'splash' | 'crumb' | 'grit' | 'chips' | 'shards' | 'smoke';
/** `floor` is the height that falling bits land on. Without it they fall until their time is up. */
export interface Puff { x: number; y: number; z: number; kind: PuffKind; floor?: number }
/** More than this waiting means nobody is drawing them. */
const WAITING = 24;

export function puff(g: Game, at: { x: number; y: number; z: number }, kind: PuffKind, floor?: number) {
  g.puffs.push({ x: at.x, y: at.y, z: at.z, kind, floor });
  if (g.puffs.length > WAITING) g.puffs.shift();
}
/** A burst over a piece of furniture, at a height above the floor, with its sound. */
export function puffAt(g: Game, f: Furn, kind: PuffKind, up: number, sound?: Sfx, volume = 1) {
  const p = g.furnPoint(f), at = { x: p.x, y: p.y + up, z: p.z };
  puff(g, at, kind); if (sound) g.sfx(sound, volume, at);
}

/** Goods coming out of a machine. The weed chain has its own answer; the rest keep the till until their turn comes. */
export function collected(g: Game, f: Furn) {
  if (f.kind === 'oven') puffAt(g, f, 'steam', 1.05, 'shut', 0.7);
  else if (f.kind === 'dryer') puffAt(g, f, 'leaf', 1.1, 'latch', 0.8);
  // A few crumbs, and the heat sealer snapping shut.
  else if (f.kind === 'bagger') puffAt(g, f, 'leaf', 1.05, 'shut', 0.5);
  else if (f.kind === 'vaper') puffAt(g, f, 'spark', 1.1, 'latch', 0.8);
  // Moonshine: the barrel sloshes, the still lets off steam, the oak knocks, and the labelled bottles gleam.
  else if (f.kind === 'mashbarrel') puffAt(g, f, 'suds', 1.3, 'pour', 0.9);
  else if (f.kind === 'still') { puffAt(g, f, 'steam', 1.5, 'latch', 0.8); puffAt(g, f, 'shine', 0.5, 'chime', 0.5); }
  else if (f.kind === 'oakbarrel') { puffAt(g, f, 'chips', 0.95, 'latch', 0.9); puffAt(g, f, 'shine', 1.1, 'chime', 0.6); }
  else if (f.kind === 'bottler') puffAt(g, f, 'shine', 1.15, 'shut', 0.6);
  else g.sfx('cash');
}

/** One stroke of a broom or mop over a dirty spot: a small brush sound and a few specks of dust. */
export function scrubbed(g: Game, at: { x: number; y: number; z: number }, wet: boolean) {
  puff(g, at, 'dust');
  if (wet) puff(g, { x: at.x, y: at.y + 0.04, z: at.z }, 'mist');
  g.sfx(wet ? 'pour' : 'slip', 0.5, at);
}

/** A dirty spot cleared: a bright shine puff and a soft chime, with a warm finish when the whole room is spotless. */
export function cleaned(g: Game, at: { x: number; y: number; z: number }, spotless: boolean) {
  puff(g, at, 'shine');
  g.sfx('chime', spotless ? 0.85 : 0.6, at);
  if (spotless) after(g, 0.16, 'done', 0.55, at);
}

/** Running a sink tap to fill bottles: valve twist, pressurized water rush, splash droplets, and follow-up drips. */
export function faucetFill(g: Game, at: { x: number; y: number; z: number }, ok: boolean) {
  if (!ok) {
    g.sfx('tick', 0.8, at);
    after(g, 0.09, 'crank', 0.35, at);
    return;
  }
  g.sfx('faucet', 0.95, at);
  puff(g, at, 'water');
  puff(g, { x: at.x, y: at.y - 0.12, z: at.z }, 'splash');
  puff(g, { x: at.x, y: at.y + 0.05, z: at.z }, 'drip');
  g.body.kick(0.008);
  after(g, 0.26, 'pour', 0.8, at);
  after(g, 0.54, 'drip', 0.7, at);
}

/** Sounds that follow a moment later. */
const later = new WeakMap<Game, { wait: number; name: Sfx; v: number; at?: At }[]>();
function after(g: Game, wait: number, name: Sfx, v: number, at?: At) {
  const list = later.get(g) ?? []; later.set(g, list);
  if (list.length < 12) list.push({ wait, name, v, at });
}

/** Heads turning: a short bright ring. */
export function turnHeads(g: Game) { g.sfx('cash', 0.35); for (let i = 0; i < 3; i++) after(g, 0.1 + i * 0.09, 'tick', 0.5); }

/** Seconds a nod takes. */
export const NOD = 0.8;

/** Money changing hands: a bigger deal rings louder and is counted out longer. */
export function paid(g: Game, total: number, at?: At) {
  const size = Math.min(1, total / 600);
  g.sfx('cash', 0.7 + 0.7 * size, at);
  for (let i = 0, n = Math.floor(size * 7); i < n; i++) after(g, 0.14 + i * 0.07, 'tick', 0.9, at);
}

/** A sale in the street: the hand goes out, they nod, and their money comes across. */
export function handOver(g: Game, p: Person, total: number) {
  const a = g.crowd.list.find(q => q.person === p);
  if (!a) { paid(g, total); return; }
  const at = { x: a.x, y: a.y + 1.05, z: a.z };
  a.greet = 2.5; a.nod = NOD; g.hooks.reach(false); paid(g, total, at);
  g.bursts.push({ ...at, n: Math.round(Math.min(14, 3 + total / 20)), wait: 0.15 });
  if (g.bursts.length > 6) g.bursts.shift();
}

/** Somebody else's deal, out of the corner of the player's eye: two nods and a quiet till. Bills only fly when the money comes to the player. */
export function quickHand(g: Game, from: { x: number; y: number; z: number; nod?: number }, to: { nod?: number }) {
  from.nod = to.nod = NOD; g.sfx('cash', 0.35, { x: from.x, y: from.y + 1.05, z: from.z });
}

export const juicePlay: Play = {
  step(g, dt) {
    const list = later.get(g); if (!list?.length) return;
    for (let i = list.length - 1; i >= 0; i--) if ((list[i].wait -= dt) <= 0) { const s = list[i]; list.splice(i, 1); g.sfx(s.name, s.v, s.at); }
  },
};
