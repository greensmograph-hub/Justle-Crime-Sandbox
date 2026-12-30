/**
 * All of the game's sound. Nothing is loaded: every effect, loop and radio track is computed into a buffer, in small
 * slices between frames, and playing it afterwards only costs a buffer read. Loops are made the first time they are
 * needed and thrown away once nobody has heard them for a while.
 *
 * This file knows nothing about the city. src/game/acoustics.ts works out how each sound reaches the player,
 * src/game/ambience.ts and hums.ts what there is to hear, and it all arrives here as plain numbers.
 */
import { CRATES, SESSIONS, type Voice } from './radioScores';

export type Sfx = 'step' | 'punch' | 'hit' | 'shot' | 'cash' | 'pickup' | 'drop' | 'door' | 'deny' | 'siren' | 'done' | 'hurt'
  | 'latch' | 'shut' | 'chime' | 'tick' | 'pin' | 'slip' | 'snap' | 'unlock' | 'crash' | 'ram' | 'bell' | 'drip' | 'glass' | 'crackle' | 'horn' | 'crank' | 'pour' | 'faucet' | 'snip' | 'chew'
  /** A computer: its mouse, starting up, a warning and new mail. */
  | 'click' | 'boot' | 'alert' | 'mail'
  /** Somebody's fingers in their mouth: trouble is coming. */
  | 'whistle'
  /** Small hard wheels and a loose steel frame. */
  | 'rattle'
  /** A storage unit's door going up its tracks, and an auctioneer's hammer. */ | 'rollup' | 'gavel'
  /** Trade work: a hammer on a nail, a hand saw through a board and a trowel drawn across plaster. */
  | 'hammer' | 'saw' | 'trowel'
  /** A bicycle: one click of the freewheel, its bell, and a playing card in the spokes. */
  | 'freewheel' | 'bikebell' | 'cards'
  /** What lives in the city besides people, and a ball on asphalt. */
  /** Racing: rubber letting go, a gear going in, the boost, and people watching. */
  | 'screech' | 'shift' | 'whoosh' | 'cheer'
  /** A storm overhead. */ | 'thunder'
  | 'coo' | 'caw' | 'gull' | 'chirp' | 'flap' | 'bark' | 'meow' | 'squeak' | 'bounce';
export type Surface = 'concrete' | 'asphalt' | 'grass' | 'dirt' | 'wood' | 'tile' | 'carpet' | 'metal';
export interface AudioState {
  /** m/s, 0 when not driving. */
  speed: number;
  /** 0 to 1. */
  night: number;
  /** Flying the drone. */
  drone: boolean;
  /** In a car, even a stopped one. Left out, a car counts as driven only while it moves. */
  driving?: boolean;
  /** 0 to 1, how hard the tyres are sliding. */
  skid?: number;
  /** 0 is off, otherwise a station counted from 1. Left out, station 1 plays. Only heard while driving. */
  radio?: number; /** How loud it plays, against a stock car's 1. */ volume?: number;
  /** Somebody else's car, with the radio turned down. */
  low?: boolean;
  /** Everything near enough to hear that keeps sounding, each with its place. */
  sources?: Source[];
  /** How loud each sound that is all round is, out in the open. */
  air?: Partial<Record<'city' | 'wind' | 'crickets' | 'rain', number>>;
  /** How much of the open air reaches the player. */
  outside?: Outside;
  /** How the place they stand in rings. */
  space?: Space;
  /** A race the player drives or watches: the revs of each engine, 0 to 1, and how loud it is. It takes the place of the car they sit in. */
  race?: { revs: number; loud: number; pan: number; skid: number }[];
  /** A crowd within earshot, from 0, nobody, to 1, all of them yelling. */
  crowd?: number;
  /** The way they face, in radians. Distant sounds keep their place when the player turns. */
  yaw?: number;
}
/** How one sound reaches the player's ears. */
export interface Heard { /** 0 to 1, on the straight way. */ gain: number; /** 0 to 1, by way of every wall. */ wet: number; /** Nothing much is left above this pitch. */ hz: number; /** -1 left, 1 right. */ pan: number; /** Seconds on the way. */ lag: number }
export interface Source { /** The same thing keeps the same id. */ id: string; loop: Loop; level: number; rate?: number; heard: Heard }
export interface Outside { gain: number; hz: number; pan: number }
export interface Space {
  kind: 'room' | 'street'; /** Seconds until a sound has died away. */ rt: number; /** How much of the ring to mix in. */ wet: number; /** Metres from a sound at which its ring is as loud as the sound itself. */ reach: number;
  /** A clear echo off the nearest wall on either hand, out of doors. */ left: { lag: number; gain: number } | null; right: { lag: number; gain: number } | null;
}
export interface AudioOut {
  /** Call from a user gesture. */
  unlock(): void;
  /** surface only matters for 'step'. Without `heard` it is right where the player is. */
  play(name: Sfx, volume?: number, surface?: Surface, heard?: Heard): void;
  /** Called every frame. */
  ambience(state: AudioState): void;
  /** The beat behind the title screen, from `renderMenuBeat`, or null to stop it. It plays once `unlock` has been called. */
  menu(beat: Float32Array<ArrayBuffer> | null): void;
  /** Seconds since the title beat began, or null while it isn't sounding. The title screen moves in time with it. */
  menuTime(): number | null;
  muted: boolean;
  /** For performance checks: megabytes held in buffers, and how many loops and rooms are sounding. */
  readonly load: { mb: number; loops: number; rings: number };
}

// ---- Signal helpers. Half-rate mono keeps memory low and sounds right for the era. ----

const SR = 22050, TAU = Math.PI * 2;
type Wave = Float32Array<ArrayBuffer>;
let seed = 0x2f6e2b1;
/** White noise, -1 to 1. Much faster than Math.random, which matters at millions of samples. */
const rnd = () => { seed ^= seed << 13; seed ^= seed >>> 17; seed ^= seed << 5; return (seed | 0) / 0x80000000; };
const decay = (t: number, time: number) => (t < 0 ? 0 : Math.exp(-t / time));
const make = (dur: number, f: (t: number) => number): Wave => {
  const b = new Float32Array(Math.ceil(dur * SR));
  for (let i = 0; i < b.length; i++) b[i] = f(i / SR);
  return b;
};
/** One-pole low pass; cutoff may move over time. */
const low = (hz: number | ((t: number) => number)): ((x: number, t?: number) => number) => {
  let y = 0, i = 0;
  const at = (f: number) => 1 - Math.exp(-TAU * f / SR);
  if (typeof hz === 'number') { const k = at(hz); return (x: number) => (y += (x - y) * k); }
  let k = 0;
  return (x: number, t = 0) => { if (i++ % 16 === 0) k = at(hz(t)); return (y += (x - y) * k); }; // Re-aimed every 0.7 ms.
};
/** Resonant band pass. */
const band = (hz: number, q: number) => {
  let f = 2 * Math.sin(Math.PI * hz / SR), l = 0, b = 0;
  // High and wide, one step per sample runs away to infinity and the sound is lost. Two half steps don't.
  if (f * f + (2 * f) / q > 3.5) { f = 2 * Math.sin(Math.PI * hz / SR / 2); return (x: number) => { for (let i = 0; i < 2; i++) { l += f * b; b += f * (x - l - b / q); } return b / q; }; }
  return (x: number) => { l += f * b; b += f * (x - l - b / q); return b / q; };
};
/** Sine that sweeps from f0 to f1, settling with the given time constant. */
const sweep = (f0: number, f1: number, time: number) => (t: number) => Math.sin(TAU * (f1 * t + (f0 - f1) * time * (1 - Math.exp(-t / time))));
const normal = (b: Wave, peak = 0.95): Wave => {
  let m = 1e-6;
  for (const x of b) m = Math.max(m, Math.abs(x));
  for (let i = 0; i < b.length; i++) b[i] *= peak / m;
  return b;
};
/** Slap back off the buildings opposite. */
const echo = (b: Wave, taps: [number, number][], hz: number): Wave => {
  const dry = b.slice();
  for (const [at, gain] of taps) {
    const f = low(hz), d = Math.round(at * SR);
    for (let i = d; i < b.length; i++) b[i] += f(dry[i - d]) * gain;
  }
  return b;
};
/** Fades a sound's last moments so it never ends on a click. */
const close = (b: Wave): Wave => {
  const n = Math.min(b.length, 220);
  for (let i = 0; i < n; i++) b[b.length - 1 - i] *= i / n;
  return b;
};
/** A long sound, described so that it can be computed a piece at a time. */
interface Plan { dur: number; f: (t: number) => number; finish: (raw: Wave) => Wave; /** Dull enough to be kept at half the rate, in half the memory. */ half?: boolean }
const plan = (dur: number, f: Plan['f'], finish: Plan['finish'] = b => close(normal(b))): Plan => ({ dur, f, finish });
/** A loop with no seam: the extra tail is cross-faded over the start. */
const loop = (dur: number, f: Plan['f'], peak: number): Plan => plan(dur + 0.5, f, raw => {
  const n = Math.floor(dur * SR), m = Math.floor(0.5 * SR), b = raw.slice(0, n);
  for (let i = 0; i < m; i++) { const k = i / m; b[i] = raw[i] * Math.sqrt(k) + raw[n + i] * Math.sqrt(1 - k); }
  return normal(b, peak);
});
const half = (p: Plan): Plan => ({ ...p, half: true });
/** Every second sample, for sounds with nothing above 4 kHz. */
const thin = (b: Wave): Wave => { const out: Wave = new Float32Array(b.length >> 1); for (let i = 0; i < out.length; i++) out[i] = (b[2 * i] + b[2 * i + 1]) / 2; return out; };

// ---- Effects ----

/** thump and body are low knock and its pitch, noise is the scuff with its brightness and length, ring is a hard tap. */
const STEPS: Record<Surface, { thump: number; body: number; noise: number; hz: number; len: number; ring: number; ringHz: number; grit: number; level: number }> = {
  concrete: { thump: 0.7, body: 95, noise: 0.6, hz: 2200, len: 0.022, ring: 0.1, ringHz: 1500, grit: 0.15, level: 0.16 },
  asphalt: { thump: 0.6, body: 80, noise: 0.7, hz: 1500, len: 0.03, ring: 0, ringHz: 900, grit: 0.4, level: 0.16 },
  grass: { thump: 0.25, body: 65, noise: 0.8, hz: 3400, len: 0.07, ring: 0, ringHz: 900, grit: 0.1, level: 0.1 },
  dirt: { thump: 0.5, body: 70, noise: 0.6, hz: 1200, len: 0.045, ring: 0, ringHz: 900, grit: 0.7, level: 0.13 },
  wood: { thump: 1, body: 135, noise: 0.3, hz: 1100, len: 0.02, ring: 0.45, ringHz: 310, grit: 0, level: 0.17 },
  tile: { thump: 0.45, body: 110, noise: 0.5, hz: 4200, len: 0.012, ring: 0.4, ringHz: 2300, grit: 0, level: 0.13 },
  carpet: { thump: 0.7, body: 75, noise: 0.35, hz: 600, len: 0.05, ring: 0, ringHz: 900, grit: 0, level: 0.1 },
  metal: { thump: 0.6, body: 120, noise: 0.3, hz: 2600, len: 0.015, ring: 0.7, ringHz: 640, grit: 0, level: 0.13 },
};
function step(surface: Surface): Wave {
  const s = STEPS[surface], v = 1 + rnd() * 0.12, toe = 0.075 + rnd() * 0.012, f = low(s.hz * v), hp = low(160), scuffTime = s.len;
  const long = surface === 'metal' ? 0.09 : 0.018;
  let crumb = 0;
  return close(normal(make(0.3, t => {
    const env = decay(t, scuffTime) + 0.45 * decay(t - toe, scuffTime * 1.3);
    const n = f(rnd()) * 2;
    if (s.grit && t < 0.16 && rnd() > 0.988) crumb = rnd() * s.grit;
    crumb *= 0.75;
    return s.thump * Math.sin(TAU * s.body * v * t) * decay(t, 0.022) + s.noise * (n - hp(n)) * env + crumb * decay(t, 0.09)
      + s.ring * (Math.sin(TAU * s.ringHz * v * t) + 0.5 * Math.sin(TAU * s.ringHz * 2.71 * v * t)) * decay(t, long);
  })));
}
/** A struck bell: two inharmonic partials. */
const bell = (t: number, hz: number, time: number) => t < 0 ? 0 : (Math.sin(TAU * hz * t) + 0.45 * Math.sin(TAU * hz * 2.76 * t) * decay(t, time / 3)) * decay(t, time);
/** Soft two-operator chime, like a pager or an early phone. */
const chime = (t: number, hz: number, time: number) => t < 0 ? 0 : Math.sin(TAU * hz * t + 1.6 * decay(t, time / 3) * Math.sin(TAU * hz * 2 * t)) * decay(t, time);

interface Recipe { level: number; variants: number; wave: () => Wave; /** Seconds before it may sound again. */ gap?: number; /** Random pitch spread. */ bend: number }
const FX: Record<Exclude<Sfx, 'step'>, Recipe> = {
  // A swing through air; the landing is 'hit'.
  punch: { level: 0.2, variants: 3, bend: 0.08, wave: () => {
    const f = band(620 + rnd() * 90, 1.6), g = low(2400);
    return close(normal(make(0.2, t => g(f(rnd())) * Math.exp(-(((t - 0.07) / 0.035) ** 2)))));
  } },
  hit: { level: 0.4, variants: 3, bend: 0.08, wave: () => {
    const body = sweep(170, 52, 0.03), f = low(t => 3500 * decay(t, 0.03) + 300);
    return close(normal(make(0.26, t => Math.tanh(1.8 * body(t) * decay(t, 0.055) + 2.4 * f(rnd(), t) * decay(t, 0.028) + 0.6 * f(rnd(), t) * decay(t - 0.03, 0.02)))));
  } },
  shot: { level: 0.8, variants: 3, bend: 0.05, wave: () => {
    const boom = sweep(210, 42, 0.035), f = low(t => 9000 * decay(t, 0.05) + 500);
    return close(normal(make(0.8, t => Math.tanh(4 * f(rnd(), t) * (decay(t, 0.035) + 0.16 * decay(t, 0.16)) + 1.6 * boom(t) * decay(t, 0.09)))));
  } },
  // Bills flicked, then the till.
  cash: { level: 0.17, variants: 2, bend: 0.02, wave: () => {
    const f = band(3600, 1.2);
    return close(normal(make(0.75, t => {
      let flick = 0;
      for (let k = 0; k < 4; k++) flick += decay(t - k * 0.035, 0.008);
      return f(rnd()) * flick * 2 + 0.7 * bell(t - 0.15, 1870, 0.1) + bell(t - 0.23, 2490, 0.2);
    })));
  } },
  // Rubber on tarmac, letting go and catching again.
  screech: { level: 0.24, variants: 2, bend: 0.06, gap: 0.2, wave: () => {
    const f = band(1250, 9), g = band(1820, 11), h = low(2400);
    return close(normal(make(0.75, t => { const n = rnd(), wob = 0.7 + 0.3 * Math.sin(TAU * 23 * t); return (f(n) * 1.3 + g(n) * 0.8 + h(n) * 0.2) * wob * Math.min(1, t * 40) * decay(Math.max(0, t - 0.25), 0.13); })));
  } },
  // A lever going home, and the drive taking up.
  shift: { level: 0.3, variants: 3, bend: 0.06, wave: () => {
    const f = band(1500, 2), thud = sweep(140, 55, 0.03);
    return close(normal(make(0.22, t => f(rnd()) * (decay(t, 0.012) + 0.7 * decay(t - 0.05, 0.01)) * 2 + 0.9 * thud(t) * decay(t, 0.05))));
  } },
  // Gas through a small hole into a hot engine.
  whoosh: { level: 0.34, variants: 1, bend: 0.03, gap: 0.5, wave: () => {
    const f = low(t => 900 + 5200 * Math.min(1, t * 5) * decay(Math.max(0, t - 0.3), 0.7)), g = low(300);
    return close(normal(make(1.9, t => { const n = f(rnd(), t); return (n - g(n)) * Math.min(1, t * 14) * decay(Math.max(0, t - 0.5), 0.45); })));
  } },
  // Two dozen people at once.
  cheer: { level: 0.3, variants: 2, bend: 0.04, gap: 1, wave: () => {
    const all = Array.from({ length: 14 }, (_, i) => ({ say: talker(120 + i * 17 + rnd() * 20, 0.95), at: Math.abs(rnd()) * 0.35 })), hiss = band(2300, 0.8), clap = band(1300, 1.1);
    return close(normal(make(2.6, t => { let n = 0; for (const v of all) { const x = v.say(); if (t > v.at) n += x * Math.min(1, (t - v.at) * 6); } return (n * 0.16 + hiss(rnd()) * 0.25 + (Math.abs(rnd()) > 0.997 ? 2.5 : 0) * clap(rnd())) * decay(Math.max(0, t - 0.9), 0.6); })));
  } },
  // Two notes with breath in them, the second sliding up and off.
  whistle: { level: 0.26, variants: 2, bend: 0.03, gap: 1, wave: () => {
    const f = band(2600, 3); let p = 0;
    return close(normal(make(0.75, t => {
      const two = t - 0.32, hz = two < 0 ? 1850 + 700 * Math.min(1, t / 0.12) : 2100 + 1300 * Math.min(1, two / 0.16), env = two < 0 ? Math.min(1, t * 50) * Math.min(1, Math.max(0, (0.26 - t) * 25)) : Math.min(1, two * 50) * decay(Math.max(0, two - 0.18), 0.05);
      p += (hz * (1 + 0.012 * Math.sin(TAU * 26 * t))) / SR; return env * (Math.sin(TAU * p) + 0.12 * Math.sin(TAU * 2 * p) + 0.35 * f(rnd()));
    })));
  } },
  pickup: { level: 0.14, variants: 2, bend: 0.06, wave: () => {
    const f = band(1900, 0.9), up = sweep(260, 540, 0.05);
    return close(normal(make(0.17, t => f(rnd()) * 1.1 * Math.exp(-(((t - 0.045) / 0.03) ** 2)) + 0.55 * up(t) * decay(t, 0.035))));
  } },
  drop: { level: 0.3, variants: 3, bend: 0.1, wave: () => {
    const f = low(1100), thud = sweep(150, 62, 0.02), second = 0.1 + rnd() * 0.02;
    const one = (t: number) => (t < 0 ? 0 : thud(t) * decay(t, 0.035) + 0.35 * Math.sin(TAU * 420 * t) * decay(t, 0.012));
    return close(normal(make(0.32, t => one(t) + 0.35 * one(t - second) + f(rnd()) * 1.2 * (decay(t, 0.03) + 0.3 * decay(t - second, 0.02)))));
  } },
  // Steel on a nail head, and the board under it taking the blow.
  hammer: { level: 0.3, variants: 4, bend: 0.07, wave: () => {
    const f = band(2900, 2), body = sweep(230, 110, 0.02), ping = 1700 + rnd() * 260;
    return close(normal(make(0.24, t => f(rnd()) * 2.2 * decay(t, 0.006) + 0.9 * body(t) * decay(t, 0.035) + 0.4 * bell(t, ping, 0.035))));
  } },
  // One stroke of the teeth through wood.
  saw: { level: 0.14, variants: 4, bend: 0.1, wave: () => {
    const f = band(1700 + rnd() * 500, 1.8), g = low(4200); let p = 0;
    return close(normal(make(0.34, t => { p += (95 + 140 * Math.sin(Math.PI * Math.min(1, t / 0.34))) / SR; return g(f(rnd())) * Math.sin(Math.PI * Math.min(1, t / 0.34)) * (0.45 + (p % 1 < 0.35 ? 1.4 : 0)); })));
  } },
  // A blade pulled over wet plaster, with grit under it.
  trowel: { level: 0.1, variants: 4, bend: 0.14, wave: () => {
    const f = band(3400, 1), g = low(900);
    return close(normal(make(0.42, t => (f(rnd()) * 0.8 + g(rnd()) * 1.6 + (rnd() > 0.992 ? 1.2 : 0)) * Math.sin(Math.PI * Math.min(1, t / 0.42)) ** 1.5)));
  } },
  // Three loose knocks of a steel frame over the grit under its wheels.
  rattle: { level: 0.07, variants: 4, bend: 0.12, wave: () => {
    const f = band(1500, 0.8), g = band(3100, 5), knocks = [0, 0.05 + rnd() * 0.025, 0.12 + rnd() * 0.03];
    return close(normal(make(0.24, t => f(rnd()) * 0.8 * Math.sin(Math.PI * Math.min(1, t / 0.24)) + knocks.reduce((n, k, i) => n + (t < k ? 0 : (1 - i * 0.25) * decay(t - k, 0.012) * (g(rnd()) * 2 + Math.sin(TAU * 610 * (t - k)))), 0))));
  } },
  // One pawl dropping into the next tooth.
  freewheel: { level: 0.05, variants: 4, bend: 0.06, wave: () => { const f = band(4600, 4); return close(normal(make(0.035, t => f(rnd()) * decay(t, 0.0035) + 0.25 * bell(t, 3900, 0.006)))); } },
  // A crack a long way up, and the rumble that rolls after it.
  thunder: { level: 0.55, variants: 2, bend: 0.1, gap: 3, wave: () => { const a = low(170), b = low(90), c = low(1400); return close(normal(make(4, t => { const n = rnd(); return (b(a(n)) * 6 * (1 + 0.6 * Math.sin(TAU * 2.3 * t) * Math.sin(TAU * 0.7 * t)) * Math.min(1, t * 12) + c(n) * 0.5 * decay(t, 0.12)) * decay(t, 1.3) * Math.min(1, (4 - t) * 2); }))); } },
  // A thumb lever bell, struck twice.
  bikebell: { level: 0.22, variants: 2, bend: 0.01, gap: 0.2, wave: () => close(normal(make(1.1, t => (bell(t, 2350, 0.28) + 0.8 * bell(t - 0.11, 2350, 0.34)) * Math.min(1, (1.1 - t) * 4)))) },
  cards: { level: 0.08, variants: 4, bend: 0.12, wave: () => { const f = band(1300, 1.4); return close(normal(make(0.045, t => f(rnd()) * decay(t, 0.009)))); } },
  // Latch, a short hinge creak, then the frame.
  door: { level: 0.3, variants: 2, bend: 0.05, wave: () => {
    const f = band(2100, 2), g = low(700), c = band(760, 5), pitch = 85 + rnd() * 12;
    return close(normal(make(0.6, t => {
      const creak = t > 0.06 && t < 0.3 ? c((t * (pitch + 60 * t)) % 1 < 0.12 ? 1 : -0.1) * Math.sin(Math.PI * (t - 0.06) / 0.24) : 0;
      const shut = t - 0.33;
      return f(rnd()) * 2.4 * (decay(t, 0.007) + 0.7 * decay(t - 0.045, 0.006)) + creak * 0.5 + (shut < 0 ? 0 : Math.sin(TAU * 78 * shut) * decay(shut, 0.06)) + g(rnd()) * 2 * decay(shut, 0.03);
    })));
  } },
  // A handle and a hinge as a door starts to move, and the frame when it shuts.
  latch: { level: 0.22, variants: 2, bend: 0.06, wave: () => {
    const f = band(2100, 2), c = band(760, 5), pitch = 80 + rnd() * 14;
    return close(normal(make(0.34, t => f(rnd()) * 2.4 * (decay(t, 0.007) + 0.6 * decay(t - 0.045, 0.006)) + (t > 0.06 ? c((t * (pitch + 60 * t)) % 1 < 0.12 ? 1 : -0.1) * Math.sin(Math.PI * (t - 0.06) / 0.28) * 0.45 : 0))));
  } },
  shut: { level: 0.26, variants: 2, bend: 0.06, wave: () => {
    const f = band(1700, 2), g = low(700);
    return close(normal(make(0.24, t => Math.sin(TAU * 78 * t) * decay(t, 0.06) + g(rnd()) * 2 * decay(t, 0.03) + f(rnd()) * decay(t - 0.03, 0.006))));
  } },
  // The bell over a shop door.
  chime: { level: 0.1, variants: 2, bend: 0.02, gap: 0.4, wave: () => close(normal(make(0.7, t => bell(t, 2090, 0.16) + 0.8 * bell(t - 0.09, 2480, 0.2) + 0.35 * bell(t - 0.19, 2090, 0.14)))) },
  rollup: { level: 0.24, variants: 2, bend: 0.05, wave: () => {
    const f = band(1900, 1.4), g = low(600), T = 0.9;
    // Slats clattering over the drum, faster as it gathers, and a bang at the top.
    return close(normal(make(1.1, t => { const run = t < T ? 1 : 0, slat = (t * (9 + 16 * t)) % 1; return run * (f(rnd()) * 2 * decay(slat / 24, 0.012) + g(rnd()) * 1.4) * Math.min(1, t * 8) + (t < T ? 0 : g(rnd()) * 4 * decay(t - T, 0.04) + 0.6 * bell(t - T, 310, 0.08)); })));
  } },
  gavel: { level: 0.34, variants: 2, bend: 0.03, wave: () => { const f = band(1100, 3), body = sweep(420, 190, 0.015); return close(normal(make(0.3, t => f(rnd()) * 2 * decay(t, 0.006) + body(t) * decay(t, 0.05) + 0.25 * bell(t, 640, 0.05)))); } },
  tick: { level: 0.09, variants: 3, bend: 0.1, wave: () => { const f = band(3200, 3); return close(normal(make(0.05, t => f(rnd()) * decay(t, 0.006)))); } },
  pin: { level: 0.2, variants: 2, bend: 0.05, wave: () => { const f = band(2700, 3); return close(normal(make(0.16, t => f(rnd()) * decay(t, 0.006) + 0.5 * bell(t, 1650, 0.03)))); } },
  slip: { level: 0.18, variants: 2, bend: 0.08, wave: () => { const f = band(1500, 4); return close(normal(make(0.18, t => f(rnd()) * (decay(t, 0.012) + 0.7 * decay(t - 0.05, 0.01) + 0.5 * decay(t - 0.09, 0.012))))); } },
  snap: { level: 0.4, variants: 1, bend: 0.04, wave: () => { const f = band(3400, 1.5); return close(normal(make(0.35, t => f(rnd()) * 2 * decay(t, 0.01) + bell(t - 0.02, 2300, 0.07) + 0.6 * bell(t - 0.13, 3100, 0.05)))); } },
  unlock: { level: 0.3, variants: 1, bend: 0.02, wave: () => { const f = band(1300, 2), g = low(500); return close(normal(make(0.3, t => f(rnd()) * decay(t, 0.012) + (f(rnd()) * 1.6 + g(rnd()) * 3) * decay(t - 0.12, 0.02) + Math.sin(TAU * 140 * t) * decay(t - 0.12, 0.03)))); } },
  // Soil, water and heat all sound as a short rush, repeated for as long as it goes on.
  pour: { level: 0.09, variants: 4, bend: 0.12, wave: () => { const f = band(1900, 0.8), g = low(3800); return close(normal(make(0.24, t => g(f(rnd())) * Math.sin(Math.PI * Math.min(1, t / 0.24)) ** 2))); } },
  // Turning a metal tap handle, followed by a pressurized splash and bottle-fill gurgle.
  faucet: { level: 0.16, variants: 3, bend: 0.08, gap: 0.42, wave: () => {
    const valve = band(2200, 3.5), rush = band(1600, 0.7), hiss = low(4200);
    return close(normal(make(0.62, t => {
      const turn = valve(rnd()) * decay(t, 0.014) * 1.4;
      const env = t < 0.05 ? 0 : Math.min(1, (t - 0.05) / 0.08) * Math.min(1, Math.max(0, (0.6 - t) / 0.12));
      const bubble = 0.25 * Math.sin(TAU * (320 + t * 420) * t) * env;
      return turn + (hiss(rush(rnd())) * 0.9 + bubble) * env;
    })));
  } },
  // A one-button mouse going down and coming back up.
  click: { level: 0.16, variants: 3, bend: 0.05, wave: () => { const f = band(2900, 2.5), g = low(900); return close(normal(make(0.11, t => f(rnd()) * (decay(t, 0.004) + 0.55 * decay(t - 0.07, 0.003)) + g(rnd()) * 2 * decay(t, 0.006)))); } },
  // A warm chord from a small speaker, with the drive waking under it.
  boot: { level: 0.12, variants: 1, bend: 0, gap: 0.5, wave: () => {
    const f = band(2400, 2), tone = (t: number, hz: number) => Math.min(1, t * 25) * decay(t, 0.45) * (Math.sin(TAU * hz * t) + 0.25 * Math.sin(TAU * hz * 3 * t));
    return close(normal(make(1.4, t => tone(t, 261.6) + 0.8 * tone(t, 392) + 0.6 * tone(t, 523.3) + 0.5 * (t > 0.3 ? tone(t - 0.3, 784) : 0) + (t < 0.6 && rnd() > 0.99 ? f(rnd()) * 6 : f(0)))));
  } },
  // Two flat square beeps.
  alert: { level: 0.1, variants: 1, bend: 0, gap: 0.3, wave: () => { const f = low(3000); return close(normal(make(0.5, t => f((t * (t < 0.2 ? 880 : 620)) % 1 < 0.5 ? 1 : -1) * (t < 0.16 || (t > 0.22 && t < 0.46) ? 1 : 0)))); } },
  // Three rising pips.
  mail: { level: 0.12, variants: 1, bend: 0, gap: 0.4, wave: () => close(normal(make(0.6, t => chime(t, 1046.5, 0.07) + chime(t - 0.1, 1318.5, 0.07) + chime(t - 0.2, 1568, 0.16)))) },
  snip: { level: 0.2, variants: 3, bend: 0.1, wave: () => { const f = band(4300, 2.5); return close(normal(make(0.12, t => f(rnd()) * (0.5 * decay(t, 0.01) + decay(t - 0.045, 0.008))))); } },
  // Three quick bites: a dry crunch that breaks into crumbs, then the soft chew closing on it.
  chew: { level: 0.3, variants: 3, bend: 0.08, gap: 0.25, wave: () => {
    const crisp = band(2600, 1.1), soft = low(650), bites = [0, 0.17 + rnd() * 0.02, 0.33 + rnd() * 0.02];
    let crumb = 0;
    return close(normal(make(0.52, t => {
      let crunch = 0, chewy = 0;
      for (const [i, at] of bites.entries()) { crunch += decay(t - at, 0.022) * (1 - i * 0.22); chewy += decay(t - at - 0.06, 0.03) * Math.min(1, Math.max(0, t - at - 0.04) * 80); }
      if (rnd() > 0.985) crumb = 1; crumb *= 0.96;
      return crisp(rnd()) * crunch * (0.6 + 2.2 * crumb) + soft(rnd()) * chewy * 2.4;
    })));
  } },
  deny: { level: 0.1, variants: 1, bend: 0, gap: 0.1, wave: () => {
    const f = low(1500);
    return close(normal(make(0.26, t => f((t * 165) % 1 < 0.5 ? 1 : -1) * (t < 0.08 || (t > 0.12 && t < 0.24) ? 1 : 0))));
  } },
  // Sheet metal folding, then glass and trim on the road.
  crash: { level: 0.55, variants: 3, bend: 0.1, gap: 0.12, wave: () => {
    const thud = sweep(120, 38, 0.05), f = low(t => 5200 * decay(t, 0.06) + 260), a = band(740 + rnd() * 160, 6), b = band(1750 + rnd() * 300, 8), g = band(5200, 3);
    return close(normal(make(0.85, t => { const n = rnd(), bits = Math.abs(rnd()) > 0.985 ? 1 : 0; return Math.tanh(2 * thud(t) * decay(t, 0.09) + 2.2 * f(n, t) * decay(t, 0.06) + 1.5 * (a(n) + 0.6 * b(n)) * decay(t, 0.13)) + 5 * g(bits * rnd()) * decay(t - 0.08, 0.22) * (t > 0.08 ? 1 : 0); })));
  } },
  // A shoulder against a locked door: the panel booms and the frame rattles.
  ram: { level: 0.5, variants: 2, bend: 0.08, wave: () => {
    const boom = sweep(130, 58, 0.03), f = low(900), g = band(1900, 3);
    return close(normal(make(0.45, t => Math.tanh(1.8 * boom(t) * decay(t, 0.07) + 2 * f(rnd()) * decay(t, 0.03)) + g(rnd()) * 0.8 * (decay(t - 0.04, 0.012) + 0.6 * decay(t - 0.09, 0.012) + 0.4 * decay(t - 0.15, 0.012)))));
  } },
  // A big bronze bell: hum, prime, minor third, fifth and octave, each dying at its own pace.
  bell: { level: 0.5, variants: 1, bend: 0, gap: 0.5, wave: () => {
    const parts = [[0.5, 0.6, 1.6], [1, 1, 1.1], [1.19, 0.8, 0.8], [1.5, 0.35, 0.5], [2, 0.7, 0.55], [2.74, 0.3, 0.28], [4.07, 0.2, 0.14]], f = low(2500);
    return close(normal(make(4.5, t => parts.reduce((n, [k, a, time]) => n + a * Math.sin(TAU * 196 * k * t) * decay(t, time), 0) * Math.min(1, t * 400, (4.5 - t) * 2) + f(rnd()) * decay(t, 0.012))));
  } },
  // Water into a puddle.
  drip: { level: 0.09, variants: 4, bend: 0.12, wave: () => {
    const hz = 700 + Math.abs(rnd()) * 700; let p = 0;
    return close(normal(make(0.16, t => { p += hz * (1 + t * 9) / SR; return Math.sin(TAU * p) * Math.min(1, t * 500) * decay(t, 0.022); })));
  } },
  // A window going, and the pieces landing.
  glass: { level: 0.34, variants: 3, bend: 0.08, gap: 0.1, wave: () => {
    const hiss = band(6200, 1.2), rings = Array.from({ length: 12 }, () => ({ at: Math.abs(rnd()) ** 1.6 * 0.42, hz: 2300 + Math.abs(rnd()) * 4200, a: 0.25 + Math.abs(rnd()) * 0.5 }));
    return close(normal(make(0.7, t => hiss(rnd()) * 2.4 * decay(t, 0.045) + rings.reduce((n, r) => n + (t < r.at ? 0 : Math.sin(TAU * r.hz * (t - r.at)) * r.a * decay(t - r.at, 0.03)), 0))));
  } },
  // A bite of flame: low air and dry pops.
  crackle: { level: 0.26, variants: 4, bend: 0.12, gap: 0.2, wave: () => {
    const air = low(420), pop = band(1500, 1.4); let p = 0;
    return close(normal(make(0.55, t => { if (Math.abs(rnd()) > 0.9985) p = 1; p *= 0.992; return (air(rnd()) * 2.2 + pop(rnd() * p) * 3) * Math.min(1, t * 12) * Math.min(1, (0.55 - t) * 8); })));
  } },
  // Animals. Most are a tone that bends, with a little breath in it.
  coo: { level: 0.09, variants: 3, bend: 0.06, gap: 0.2, wave: () => { let p = 0; const f = low(900); return close(normal(make(0.75, t => { p += (300 + 45 * Math.sin(TAU * 1.4 * t)) / SR; const e = Math.max(0, Math.sin(Math.min(1, t / 0.75) * Math.PI)); return f(Math.sin(TAU * p) * (0.7 + 0.3 * Math.sin(TAU * 26 * t)) + rnd() * 0.06) * e; }))); } },
  caw: { level: 0.15, variants: 3, bend: 0.07, gap: 0.2, wave: () => { let p = 0; const f = band(1500, 1.2); return close(normal(make(0.36, t => { p += (620 - 190 * t) / SR; return f((p % 1) * 2 - 1 + rnd() * 0.7) * Math.min(1, t * 40) * decay(t - 0.14, 0.07); }))); } },
  gull: { level: 0.14, variants: 3, bend: 0.08, gap: 0.2, wave: () => { let p = 0; const f = band(1900, 1.5); return close(normal(make(0.62, t => { p += (900 + 620 * Math.sin(Math.min(1, t / 0.6) * Math.PI) - 300 * t) / SR; return f((p % 1) * 2 - 1 + rnd() * 0.1) * Math.sin(Math.min(1, t / 0.62) * Math.PI); }))); } },
  chirp: { level: 0.05, variants: 4, bend: 0.15, gap: 0.08, wave: () => { let p = 0; return close(normal(make(0.13, t => { p += (3300 + 1500 * Math.sin(TAU * 11 * t)) / SR; return Math.sin(TAU * p) * Math.sin(Math.min(1, t / 0.13) * Math.PI); }))); } },
  flap: { level: 0.16, variants: 3, bend: 0.12, gap: 0.12, wave: () => { const f = low(1500); return close(normal(make(0.7, t => f(rnd()) * Math.max(0, Math.sin(TAU * 13 * t)) ** 2 * decay(t, 0.3)))); } },
  bark: { level: 0.26, variants: 3, bend: 0.1, gap: 0.16, wave: () => { let p = 0; const f = band(780, 1.1); return close(normal(make(0.2, t => { p += (240 + 210 * decay(t, 0.05)) / SR; return Math.tanh(2.4 * f((p % 1) * 2 - 1 + rnd() * 0.5)) * Math.min(1, t * 160) * decay(t - 0.05, 0.035); }))); } },
  meow: { level: 0.1, variants: 3, bend: 0.1, gap: 0.4, wave: () => { let p = 0; const f = band(1300, 1.3); return close(normal(make(0.62, t => { p += (520 + 260 * Math.sin(Math.min(1, t / 0.5) * Math.PI)) / SR; return f((p % 1) * 2 - 1) * Math.sin(Math.min(1, t / 0.62) * Math.PI); }))); } },
  squeak: { level: 0.05, variants: 3, bend: 0.12, gap: 0.12, wave: () => { let p = 0; return close(normal(make(0.09, t => { p += (3900 + 900 * t * 11) / SR; return Math.sin(TAU * p) * Math.sin(Math.min(1, t / 0.09) * Math.PI); }))); } },
  // A basketball: a dull thump with a ring of air in it.
  bounce: { level: 0.17, variants: 2, bend: 0.05, gap: 0.05, wave: () => { const b = sweep(190, 95, 0.02), f = low(1500); return close(normal(make(0.18, t => b(t) * decay(t, 0.035) + f(rnd()) * decay(t, 0.006)))); } },
  // Two notes a third apart, as on most cars of the time.
  horn: { level: 0.2, variants: 1, bend: 0.004, gap: 0.3, wave: () => {
    const f = low(2600), saw = (t: number, hz: number) => 1 - 2 * ((t * hz) % 1);
    return close(normal(make(0.42, t => f(saw(t, 415) + saw(t, 523)) * Math.min(1, t * 90) * Math.min(1, (0.42 - t) * 60))));
  } },
  // A starter motor turning over without catching.
  crank: { level: 0.2, variants: 2, bend: 0.05, gap: 0.28, wave: () => {
    const f = low(1300), g = band(310, 3);
    return close(normal(make(0.34, t => { const k = 0.5 + 0.5 * Math.sin(TAU * 9 * t); return f(rnd()) * k * 0.8 + g(1 - 2 * ((t * 96) % 1)) * (0.4 + k); })));
  } },
  siren: { level: 0.16, variants: 1, bend: 0.02, gap: 1.6, wave: () => {
    const f = low(1700);
    let p = 0;
    return close(normal(make(1.7, t => {
      p += (640 + 620 * Math.sin(Math.PI * Math.min(1, t / 1.7))) / SR;
      return f(Math.tanh(2 * Math.sin(TAU * p))) * Math.min(1, t * 12, (1.7 - t) * 8);
    })));
  } },
  done: { level: 0.16, variants: 1, bend: 0, gap: 0.1, wave: () =>
    close(normal(make(0.9, t => chime(t, 587.3, 0.12) + chime(t - 0.09, 740, 0.12) + chime(t - 0.18, 880, 0.12) + 0.9 * chime(t - 0.3, 1174.7, 0.22)))) },
  hurt: { level: 0.3, variants: 3, bend: 0.06, gap: 0.12, wave: () => {
    const a = band(560 + rnd() * 60, 5), b = band(1080 + rnd() * 80, 6), air = low(1800), f0 = 128 + rnd() * 14;
    let p = 0;
    return close(normal(make(0.3, t => {
      p += (f0 * (1 - t * 1.3) + 25 * decay(t, 0.03)) / SR;
      const x = (1 - 2 * (p % 1)) * 0.8 + air(rnd()) * 0.5;
      return (a(x) + 0.6 * b(x)) * Math.min(1, t * 60) * decay(t, 0.09);
    })));
  } },
};

// ---- Ambience ----

/** Somebody talking with no words in it: a voice through two moving vowels, in syllables and pauses. `busy` is how much of the time they talk. */
function talker(hz: number, busy: number): () => number {
  const vowels = [[700, 1200], [400, 1900], [500, 900], [320, 2200], [600, 1000]], f = vowels.map(([a, b]) => [band(a, 6), band(b, 8)]);
  let p = 0, left = 0, len = 1, loud = 0, v = 0, bend = 1;
  return () => {
    if (left <= 0) { len = (0.09 + Math.abs(rnd()) * 0.16) * SR; left = len; loud = Math.abs(rnd()) < busy ? 0.4 + Math.abs(rnd()) * 0.6 : 0; if (!loud) left = len *= 2; v = Math.floor(Math.abs(rnd()) * vowels.length); bend = 0.88 + Math.abs(rnd()) * 0.3; }
    const u = 1 - left-- / len; p = (p + hz * bend * (1.04 - 0.1 * u) / SR) % 1;
    const x = (p < 0.35 ? 1 - p * 5 : -0.4 + rnd() * 0.12) * Math.sin(Math.PI * u) * loud; return f[v][0](x) + 0.5 * f[v][1](x);
  };
}
const BEDS = {
  /** Tyres and engines blocks away, swelling and fading. */
  city: () => {
    const a = low(170), b = low(260), c = band(620, 0.7);
    return half(loop(12, t => { const n = rnd(); return b(a(n)) * (5 + 1.6 * Math.sin(TAU * t / 6)) + c(n) * 0.16 * (1 + 0.8 * Math.sin(TAU * t / 4 + 1)); }, 0.8));
  },
  /** Crickets, over the hum of street lamps. */
  crickets: () => loop(6, t => {
    const one = (hz: number, rate: number, at: number) => { const p = (t * rate + at) % 1; return p < 0.4 ? Math.sin(TAU * hz * t) * Math.max(0, Math.sin(TAU * p * 7.5)) ** 2 : 0; };
    return one(4150, 1.5, 0) + 0.6 * one(4480, 1.17, 0.4) + 0.35 * one(3890, 0.83, 0.7) + 0.1 * Math.sin(TAU * 120 * t) + 0.05 * Math.sin(TAU * 240 * t);
  }, 0.8),
  /** One second of a rough four-cylinder at 40 firings a second. Pitched by playback rate. */
  engine: () => {
    const f = low(1500), fire = [1, 0.72, 0.9, 0.62], n = make(1, () => rnd());
    const pulse = (t: number) => Math.sin(TAU * 88 * t) * decay(t, 0.016) + 0.45 * Math.sin(TAU * 215 * t) * decay(t, 0.007);
    return plan(2, t => {
      const k = Math.floor(t * 40), u = t - k / 40;
      return f(fire[k % 4] * pulse(u) + fire[(k + 3) % 4] * pulse(u + 1 / 40) + n[Math.round(t * SR) % SR] * 0.1 * decay(u, 0.01));
    }, b => normal(b.slice(SR, 2 * SR), 0.9));
  },
  road: () => { const a = low(900), b = low(90); return loop(3, () => { const x = a(rnd()); return x - b(x); }, 0.7); },
  /** Tyres sliding on tarmac: a wavering howl with grit under it. */
  skid: () => {
    const f = band(1150, 9), g = band(1680, 11), h = low(2200);
    return loop(2, t => { const n = rnd(), wob = 0.75 + 0.25 * Math.sin(TAU * 5 * t) * Math.sin(TAU * 1.5 * t); return (f(n) * 1.3 + g(n) * 0.8) * wob + h(n) * 0.25; }, 0.8);
  },
  /** Between stations, while the next one is being recorded. */
  static: () => { const f = band(1700, 0.6), g = low(3); return loop(2, () => f(rnd()) * (0.5 + 6 * Math.abs(g(rnd()))), 0.95); },
  /** A couple of dozen people waiting for something, and somebody clapping. */
  crowd: () => { const v = Array.from({ length: 9 }, (_, i) => talker(105 + i * 17, 0.85)), air = band(900, 0.8), clap = band(1400, 1.2); return half(loop(7, t => v.reduce((n, f) => n + f(), 0) * 0.3 + air(rnd()) * (0.5 + 0.15 * Math.sin(TAU * t / 3.5)) + (Math.abs(rnd()) > 0.9985 ? 3 : 0) * clap(rnd()), 0.8)); },
  /** The same people on their feet: shouting over each other, whooping and clapping. */
  yell: () => {
    const v = Array.from({ length: 11 }, (_, i) => talker(180 + i * 23, 0.97)), air = band(1500, 0.7), clap = band(1300, 1.1); let p = 0;
    return half(loop(6, t => { const u = (t % 2) / 0.7, up = u < 1 ? Math.sin(Math.PI * u) : 0; p = (p + (520 + 420 * u) / SR) % 1; return v.reduce((n, f) => n + f(), 0) * 0.32 + air(rnd()) * (1 + 0.3 * Math.sin(TAU * t / 1.5)) + 0.16 * up * Math.sin(TAU * p) + (Math.abs(rnd()) > 0.995 ? 2.5 : 0) * clap(rnd()); }, 0.85));
  },
  /** A desktop computer: fan air, a spindle whine and the heads chattering now and then. */
  hdd: () => {
    const a = low(700), h = band(2600, 3);
    let seek = 0, tick = 0;
    return loop(8, t => {
      if (seek <= 0 && rnd() > 0.99995) seek = 0.1 + Math.abs(rnd()) * 0.4;
      seek -= 1 / SR; if (seek > 0 && rnd() > 0.997) tick = 1; tick *= 0.985;
      return a(rnd()) * 0.7 + 0.035 * Math.sin(TAU * 120 * t) + 0.012 * Math.sin(TAU * 1975 * t) + h(rnd() * tick) * 1.4;
    }, 0.8);
  },
  /** A carbon filter's fan: a calm, low room tone. */
  filter: () => { const a = low(260), b = low(420); return half(loop(6, t => b(a(rnd())) * 4 * (1 + 0.04 * Math.sin(TAU * t / 3)) + 0.09 * Math.sin(TAU * 100 * t) + 0.03 * Math.sin(TAU * 200 * t), 0.8)); },
  /** A still on the boil: bubbles of every size over a low simmer. */
  still: () => {
    const f = low(380), live: { p: number; hz: number; t: number; size: number }[] = [];
    return loop(5, () => {
      if (rnd() > 0.9989) live.push({ p: 0, hz: 180 + Math.abs(rnd()) * 520, t: 0, size: 0.3 + Math.abs(rnd()) * 0.7 });
      let x = f(rnd()) * 0.5;
      // Each bubble's pitch rises as it reaches the top.
      for (let i = live.length - 1; i >= 0; i--) { const b = live[i]; b.t += 1 / SR; b.p += b.hz * (1 + b.t * 14) / SR; x += Math.sin(TAU * b.p) * b.size * Math.min(1, b.t * 600) * decay(b.t, 0.022); if (b.t > 0.11) live.splice(i, 1); }
      return x;
    }, 0.8);
  },
  /** A disc tower burning: discs spinning up and down, with the laser sled stepping. */
  tower: () => {
    const f = band(1500, 1.5), c = band(3800, 4);
    let p = 0;
    return loop(6, t => { p += (190 + 45 * Math.sin(TAU * t / 3)) / SR; const step = (t % 0.75) < 0.012 ? 1 : 0; return 0.16 * Math.sin(TAU * p) + 0.07 * Math.sin(TAU * p * 2) + f(rnd()) * 0.35 + c(rnd() * step) * 2.2; }, 0.8);
  },
  /** A DTG printer: the head's servo whining across and back, with a clunk as the bed steps on. */
  printer: () => {
    const f = low(2200), g = band(900, 2);
    let p = 0;
    return loop(4.8, t => {
      const u = (t % 1.2) / 1.2, moving = u < 0.82, speed = moving ? Math.min(1, u * 9, (0.82 - u) * 9) : 0, back = Math.floor(t / 1.2) % 2;
      p += ((back ? 420 : 470) * (0.45 + 0.55 * speed)) / SR;
      const whine = f(1 - 2 * (p % 1)) * speed * 0.55 + g(rnd()) * speed * 0.3, feed = u > 0.86 && u < 0.96 ? f(rnd()) * Math.sin(TAU * 70 * t) * 1.6 : 0;
      return whine + feed;
    }, 0.8);
  },
  // ---- The street ----
  /** Wind between buildings. Its strength comes from the game, gust by gust. */
  wind: () => { const f = low(t => 260 + 130 * Math.sin(TAU * t / 5) + 60 * Math.sin(TAU * t / 2 + 2)), g = band(520, 2.2), h = low(60); return half(loop(10, t => { const n = rnd(), x = f(n, t); return (x - h(x)) * 2 + g(n) * 0.16 * (1 + Math.sin(TAU * t / 3.33)); }, 0.8)); },
  /** Rain on the street: a steady wash, with single drops picked out of it. */
  rain: () => { const h = low(900), f = low(6200), d = band(2600, 3); return half(loop(8, () => { const n = rnd(), x = f(n); return (x - h(x)) * 1.2 + d(Math.abs(rnd()) > 0.995 ? rnd() * 9 : 0) * 0.6; }, 0.75)); },
  /** Leaves: thousands of small dry taps. */
  leaves: () => { const h = low(1500), f = low(5200), s = low(2); return loop(6, () => { const n = rnd(), x = f(n); return (x - h(x)) * (0.35 + 9 * Math.abs(s(rnd()))) * (Math.abs(rnd()) > 0.7 ? 1.5 : 0.6); }, 0.7); },
  /** Steam forced out through a grate. */
  hiss: () => { const h = low(1100), f = low(5600), s = low(3); return loop(4, () => { const n = rnd(), x = f(n); return (x - h(x)) * (0.8 + 5 * Math.abs(s(rnd()))); }, 0.7); },
  /** Water slapping at a quay. */
  water: () => {
    const f = low(420), g = band(950, 1.2), at = [0.3, 1.9, 2.7, 4.4, 5.8, 7.1], D = 8;
    return half(loop(D, t => { const n = rnd(); let e = 0; for (const a of at) { const u = (t - a + D) % D; e += Math.min(1, u * 5) * decay(u, 0.45); } return f(n) * (0.5 + 1.6 * e) + g(n) * e * 0.5; }, 0.8));
  },
  /** One car going along: tyres on tarmac with a quiet engine under them. */
  traffic: () => {
    const a = low(1100), b = low(140), f = low(300); let p = 0;
    return loop(4, t => { const n = a(rnd()); p = (p + 58 * (1 + 0.004 * Math.sin(TAU * t)) / SR) % 1; return (n - b(n)) * 1.1 + f(p < 0.18 ? 1 : -0.22) * 0.7; }, 0.8);
  },
  /** Steel wheels on an elevated line, over a rail joint every now and then. */
  train: () => {
    const a = low(150), b = band(780, 2), c = band(1650, 5), k = band(420, 3);
    return loop(4.8, t => { const n = rnd(), u = t % 0.8, hit = decay(u, 0.03) + 0.8 * decay(u - 0.17, 0.03); return a(n) * 5 + b(n) * 0.5 + c(n) * 0.12 * (1 + Math.sin(TAU * t / 1.6)) + k(n * hit) * 5; }, 0.85);
  },
  /** A transformer, or a tired street lamp. */
  mains: () => half(loop(2, t => Math.sin(TAU * 60 * t) + 0.9 * Math.sin(TAU * 120 * t) + 0.35 * Math.sin(TAU * 180 * t) + 0.4 * Math.sin(TAU * 240 * t) + 0.15 * Math.sin(TAU * 360 * t) + rnd() * 0.05, 0.7)),
  /** Neon and fluorescent tubes: a thin buzz with a flicker in it. */
  tube: () => { const f = band(2300, 1.4), g = low(3800), r = low(6); return loop(3, t => { const p = (t * 120) % 1; return g(f(p < 0.12 ? 1 : -0.13)) * (1 + 3 * Math.abs(r(rnd()))) + 0.12 * Math.sin(TAU * 120 * t); }, 0.7); },
  // ---- Behind the walls ----
  /** A fridge: a compressor on worn rubber feet. */
  fridge: () => { const f = low(500); return half(loop(4, t => 0.8 * Math.sin(TAU * 59 * t) + 0.5 * Math.sin(TAU * 118 * t + 0.4 * Math.sin(TAU * 1.5 * t)) + 0.22 * Math.sin(TAU * 236 * t) + f(rnd()) * 0.5, 0.7)); },
  /** A room full of people talking, too many to follow any of them. */
  murmur: () => { const v = Array.from({ length: 7 }, (_, i) => talker(i % 2 ? 195 + i * 7 : 105 + i * 6, 0.75)); return half(loop(9, () => v.reduce((n, f) => n + f(), 0), 0.8)); },
  /** Somebody playing guitar for change: four chords, picked, on steel strings. */
  busker: () => {
    const C = [[110, 165, 220, 277], [98, 147, 196, 247], [131, 165, 196, 262], [98, 123, 196, 294]], S = 0.24, strings = C.flatMap((c, i) => [0, 2, 1, 3, 2, 1, 3, 2].map((k, j) => ({ at: (i * 8 + j) * S, hz: c[k] * (j === 3 || j === 6 ? 2 : 1), a: j % 4 ? 0.6 : 1 }))), whole = C.length * 8 * S;
    return half(loop(whole, t => strings.reduce((n, s) => { const u = (t - s.at + whole) % whole; return u > 1.3 ? n : n + s.a * decay(u, 0.32) * (Math.sin(TAU * s.hz * u) + 0.5 * Math.sin(TAU * s.hz * 2 * u) * decay(u, 0.2) + 0.3 * Math.sin(TAU * s.hz * 3 * u) * decay(u, 0.1)); }, 0), 0.05));
  },
  /** A television next door: one voice at a time, through a small speaker. */
  tv: () => { const a = talker(118, 0.86), b = talker(205, 0.86), h = low(260), hiss = low(3000); return half(loop(9, t => { const x = t % 4.5 < 2.6 ? a() : b(); return x - h(x) + hiss(rnd()) * 0.03; }, 0.8)); },
  /** A washing machine: water over the drum, a load that drops, and the motor. */
  washer: () => { const f = low(700), g = low(120); return half(loop(4.8, t => { const u = (t % 1.2) / 1.2, turn = Math.sin(Math.PI * u) ** 2, n = rnd(); return f(n) * (0.25 + turn) + g(n) * 5 * decay((t + 0.35) % 1.2, 0.07) + 0.12 * Math.sin(TAU * 100 * t) * (0.4 + turn); }, 0.8)); },
  /** A sewing machine at a steady run: the needle punching through cloth thirteen times a second, over a midtone motor. */
  stitch: () => {
    const punch = band(1100, 1.6), back = band(620, 3), motor = band(420, 2), RATE = 13;
    return loop(3, t => {
      const u = (t % (1 / RATE));
      return punch(rnd()) * decay(u, 0.007) * 2.2 + back(rnd() * decay(u - 0.036, 0.009)) * 1.5 + Math.sin(TAU * 190 * u) * decay(u, 0.009) * 0.4 + motor(rnd()) * 0.22 + 0.05 * Math.sin(TAU * 240 * t);
    }, 0.8);
  },
  /** Racks of computers: more air than machine. */
  fans: () => { const f = low(2400), g = low(200), b = band(640, 3); return loop(4, t => { const n = rnd(), x = f(n); return x - g(x) * 0.6 + b(n) * 0.25 + 0.07 * Math.sin(TAU * 236 * t) + 0.05 * Math.sin(TAU * 243.5 * t) + 0.03 * Math.sin(TAU * 472 * t); }, 0.7); },
  /** A burner roaring behind an iron door. */
  boiler: () => { const f = low(230), g = low(9), h = low(1300); return half(loop(6, t => { const n = rnd(); return f(n) * (2.4 + 14 * Math.abs(g(rnd()))) + h(n) * 0.12 + 0.12 * Math.sin(TAU * 50 * t); }, 0.8)); },
  /** A generating hall. */
  turbine: () => { const f = low(180); return half(loop(6, t => f(rnd()) * 2 + 0.6 * Math.sin(TAU * 50 * t) + 0.5 * Math.sin(TAU * 100 * t) + 0.25 * Math.sin(TAU * 150.5 * t) + 0.07 * Math.sin(TAU * 787 * t) * (1 + 0.3 * Math.sin(TAU * t / 2)), 0.8)); },
  /** A big clock's works. */
  clock: () => { const f = band(1700, 5), g = band(980, 5); return loop(2, t => { const u = t % 1, n = rnd(); return (t % 2 < 1 ? f(n * decay(u, 0.01)) : g(n * decay(u, 0.012))) * 2 + 0.15 * Math.sin(TAU * 150 * u) * decay(u, 0.03); }, 0.8); },
  /** A sound system: four bars of kick, clap, hats and a bass that answers them. */
  club: () => {
    const B = 60 / 126, bass = [0, 0, 1, 0, 0, 1, 0, 1], notes = [36, 36, 39, 34], f = low(700), hats = low(6000), claps = band(1500, 1.1);
    return loop(B * 16, t => {
      const beat = t / B, u = (beat % 1) * B, bar = Math.floor(beat / 4) % 4, eighth = Math.floor(beat * 2) % 8, v = ((beat * 2) % 1) * B / 2, off = ((beat + 0.5) % 1) * B, n = rnd(), hz = 440 * 2 ** ((notes[bar] - 69) / 12);
      const kick = Math.sin(TAU * (46 * u + 95 * 0.03 * (1 - Math.exp(-u / 0.03)))) * decay(u, 0.12), clap = Math.floor(beat) % 2 ? claps(n) * decay(u, 0.05) : claps(0);
      return Math.tanh(1.5 * kick + 0.8 * clap) + (bass[eighth] ? f(((v * hz * 2) % 1) - 0.5) * decay(v, 0.11) * 1.3 : f(0)) + (n - hats(n)) * decay(off, 0.03) * 0.3;
    }, 0.9);
  },
  /** A boombox in a park: two bars of a slow, swung beat with a walking bass, a chopped chord and a scratch at the end. All of it made here. */
  jam: () => {
    const B = 60 / 92, f = low(520), snap = band(1900, 1.2), hats = low(5200), air = band(900, 2), crackle = low(3000);
    const bass = [41, -1, 41, 44, 46, -1, 44, -1, 41, -1, 41, 48, 46, 44, 39, -1], chord = [[65, 68, 72], [63, 67, 70]], hz = (n: number) => 440 * 2 ** ((n - 69) / 12);
    return loop(B * 16, t => {
      const beat = t / B, b4 = beat % 4, n = rnd(), swung = (beat * 2) % 2 < 1.16 ? ((beat * 2) % 2) / 1.16 : ((beat * 2) % 2 - 1.16) / 0.84, h = swung * B / 2;
      // Kick on one and the "and" of two, snare on two and four.
      let kick = 0; for (const k of [0, 2.5]) { const u = ((b4 - k + 4) % 4) * B; kick += Math.sin(TAU * (48 * u + 2.6 * (1 - Math.exp(-u / 0.03)))) * decay(u, 0.14); }
      const su = (((beat + 1) % 2)) * B, clap = snap(n) * decay(su, 0.07) * 1.4;
      const e = Math.floor(beat * 2) % 16, v = ((beat * 2) % 1) * B / 2, low1 = bass[e] < 0 ? f(0) : f(Math.sin(TAU * hz(bass[e] - 12) * v) + 0.4 * ((v * hz(bass[e])) % 1 - 0.5)) * decay(v, 0.22);
      const cu = ((beat + 0.5) % 2) * B, stab = chord[Math.floor(beat / 8) % 2].reduce((a, m) => a + Math.sin(TAU * hz(m) * cu), 0) * decay(cu, 0.16) * 0.14;
      const su2 = beat - 14.5, scratch = su2 > 0 && su2 < 1.4 ? air(rnd()) * Math.sin(TAU * 3.4 * su2) ** 2 * 2.2 : air(0);
      return Math.tanh(1.6 * kick + clap) + low1 * 1.1 + stab + (n - hats(n)) * decay(h, 0.025) * 0.35 + scratch * 0.5 + crackle(rnd() > 0.985 ? rnd() : 0) * 0.3;
    }, 0.9);
  },
  /** Four small rotors, never quite in tune. */
  drone: () => {
    const f = low(2600), p = [0, 0, 0, 0], hz = [182, 187, 193, 199];
    return loop(3, t => {
      let x = 0;
      for (let k = 0; k < 4; k++) { p[k] = (p[k] + hz[k] * (1 + 0.006 * Math.sin(TAU * (0.7 + k * 0.4) * t)) / SR) % 1; x += p[k] - 0.5 + 0.4 * Math.sin(TAU * p[k] * 6); }
      return f(x + rnd() * 0.3);
    }, 0.8);
  },
};
export const LOOPS = Object.keys(BEDS) as (keyof typeof BEDS)[];
export type Loop = keyof typeof BEDS | 'radio0' | 'radio1' | 'radio2' | 'radio3' | 'radio4' | 'radio5' | 'radio6';

/** Things heard now and then from streets away. day, night and dawn are how likely each one is then. */
const FAR: { day: number; night: number; dawn: number; level: number; wave: () => Plan }[] = [
  // A car going by.
  { day: 5, night: 2, dawn: 3, level: 0.1, wave: () => { const f = low(t => 250 + 900 * Math.exp(-(((t - 1.7) / 0.6) ** 2))); return half(plan(3.6, t => f(rnd(), t) * Math.exp(-(((t - 1.7) / 0.75) ** 2)))); } },
  // Two taps on a horn.
  { day: 2, night: 0.5, dawn: 1, level: 0.035, wave: () => {
    const f = low(900), s = (t: number, hz: number) => ((t * hz) % 1) - 0.5, on = (t: number) => (t < 0.16 || (t > 0.27 && t < 0.72) ? 1 : 0), g = low(40);
    return half(plan(1.4, t => f(s(t, 392) + s(t, 494)) * g(on(t)), b => close(normal(echo(b, [[0.18, 0.4], [0.37, 0.25]], 700)))));
  } },
  // Birds.
  { day: 2, night: 0, dawn: 9, level: 0.035, wave: () => {
    let p = 0;
    return plan(1.5, t => {
      const k = Math.floor(t / 0.17), u = (t % 0.17) / 0.11;
      p += (3100 + 500 * ((k * 5) % 3) + 900 * Math.sin(Math.PI * u) * (k % 2 ? 1 : -0.6)) / SR;
      return u < 1 && k !== 3 && k < 8 ? Math.sin(TAU * p) * Math.sin(Math.PI * u) : 0;
    });
  } },
  // A dog two streets over.
  { day: 1, night: 2.5, dawn: 1, level: 0.05, wave: () => {
    const a = band(700, 3), b = band(1250, 4), f = low(1500), at = [0, 0.34, 0.95, 1.27];
    let p = 0;
    return plan(2, t => {
      let e = 0, u = 1;
      for (const s of at) if (t >= s) { u = t - s; e = Math.min(1, u * 90) * decay(u, 0.05); }
      p = (p + (230 + 190 * decay(u, 0.05)) / SR) % 1;
      const x = (p - 0.5) * e + rnd() * 0.25 * e;
      return f(a(x) + b(x));
    }, b => close(normal(echo(b, [[0.21, 0.35], [0.4, 0.2]], 800))));
  } },
  // A patrol car somewhere else.
  { day: 0.6, night: 2, dawn: 0.5, level: 0.03, wave: () => {
    const f = low(650);
    let p = 0;
    return half(plan(8, t => { p += (820 - 260 * Math.cos(TAU * t / 3.2)) * (1.02 - t * 0.006) / SR; return f(Math.tanh(1.5 * Math.sin(TAU * p))) * Math.sin(Math.PI * t / 8) ** 1.5; }));
  } },
  // Freight train.
  { day: 0.2, night: 1.2, dawn: 0.8, level: 0.045, wave: () => {
    const f = low(600), g = low(5), hz = [311, 370, 415, 494];
    return half(plan(5, t => {
      let x = 0;
      for (const h of hz) x += ((t * h * (1 - 0.01 * decay(t, 0.2))) % 1) - 0.5;
      return f(x) * g(t < 1.3 || (t > 1.8 && t < 3.4) ? 1 : 0);
    }, b => close(normal(echo(b, [[0.33, 0.4], [0.71, 0.3]], 450)))));
  } },
  // A ship's horn off the harbour.
  { day: 0.3, night: 1.2, dawn: 2, level: 0.05, wave: () => {
    const f = low(420), g = low(4);
    return half(plan(5, t => f(((t * 87) % 1) - 0.5 + 0.7 * (((t * 131) % 1) - 0.5)) * g(t < 2.4 ? 1 : 0), b => close(normal(echo(b, [[0.6, 0.35], [1.3, 0.25]], 300)))));
  } },
];

// ---- Radio. Original music, written as chords and patterns and rendered a note at a time. ----

const midi = (n: number) => 440 * 2 ** ((n - 69) / 12);
const kick = () => { const p = sweep(150, 47, 0.028); return make(0.32, t => Math.tanh(1.7 * p(t) * decay(t, 0.09)) + rnd() * 0.25 * decay(t, 0.003)); };
const snare = () => { const f = low(5200), h = low(500); return make(0.28, t => { const n = f(rnd()); return (n - h(n)) * 1.3 * decay(t, 0.055) + 0.6 * Math.sin(TAU * 188 * t) * decay(t, 0.035); }); };
const clap = () => { const f = band(1500, 1.1); return make(0.26, t => f(rnd()) * 2.2 * (decay(t % 0.011, 0.005) * (t < 0.033 ? 1 : 0) + decay(t - 0.033, 0.05))); };
const hat = (time: number) => () => { const h = low(6000); return make(time * 5, t => { const n = rnd(); return (n - h(n)) * decay(t, time); }); };

const HAT = { shut: hat(0.012), open: hat(0.05) };

/** Writes into a track, wrapping past the end so the tail of the last bar rings over the first. */
class Track {
  readonly data: Wave;
  /** Notes waiting to be rendered. */
  readonly jobs: (() => void)[] = [];
  private kit = new Map<() => Wave, Wave>();
  constructor(readonly beat: number, readonly bars: number, readonly swing: number) { this.data = new Float32Array(Math.round(bars * 4 * beat * SR)); }
  /** Seconds at a bar and sixteenth. Swing holds back every second sixteenth. */
  at(bar: number, six: number) { return (bar * 4 + six / 4 + (Math.floor(six) % 2 ? this.swing / 4 : 0)) * this.beat; }
  add(at: number, dur: number, f: (t: number) => number) {
    const s = Math.round(at * SR), n = Math.round(dur * SR), d = this.data;
    this.jobs.push(() => { for (let i = 0; i < n; i++) d[(s + i) % d.length] += f(i / SR) * Math.min(1, (n - i) / 130); });
  }
  hit(bar: number, sixes: number[], drum: () => Wave, vol: number) {
    let w = this.kit.get(drum);
    if (!w) this.kit.set(drum, w = drum());
    for (const six of sixes) this.sample(this.at(bar, six), w, vol * (1 + rnd() * 0.12));
  }
  private sample(at: number, w: Wave, vol: number) {
    const s = Math.round(at * SR), d = this.data;
    this.jobs.push(() => { for (let i = 0; i < w.length; i++) d[(s + i) % d.length] += w[i] * vol; });
  }
  /** Electric piano. */
  keys(at: number, dur: number, note: number, vol: number) {
    const w = TAU * midi(note);
    this.add(at, dur, t => vol * Math.min(1, t * 200) * decay(t, 0.9) * (1 + 0.18 * Math.sin(TAU * 5 * t)) * Math.sin(w * t + 1.3 * decay(t, 0.25) * Math.sin(w * t)));
  }
  /** Round finger bass. */
  bass(at: number, dur: number, note: number, vol: number) {
    const w = TAU * midi(note);
    this.add(at, dur, t => vol * Math.min(1, t * 150) * decay(t, 0.6) * Math.tanh(1.5 * Math.sin(w * t) + 0.5 * Math.sin(2 * w * t) * decay(t, 0.12)));
  }
  /** Synth bass with a closing filter. */
  funk(at: number, dur: number, note: number, vol: number) {
    const hz = midi(note), a = low(t => 220 + 1500 * decay(t, 0.09)), b = low(900);
    this.add(at, dur, t => vol * Math.min(1, t * 200) * 1.7 * b(a(((t * hz) % 1) - 0.5 + 0.5 * (((t * hz * 1.006) % 1) - 0.5), t)));
  }
  /** Thin whistling lead that slides in from the note before. */
  whine(at: number, dur: number, from: number, note: number, vol: number) {
    const f0 = midi(from), f1 = midi(note);
    let p = 0;
    this.add(at, dur, t => {
      p += (f1 + (f0 - f1) * decay(t, 0.035)) * (1 + 0.006 * Math.sin(TAU * 5.6 * t) * Math.min(1, t * 3)) / SR;
      return vol * Math.min(1, t * 80, (dur - t) * 30) * (Math.sin(TAU * p) + 0.22 * Math.sin(TAU * 2 * p));
    });
  }
  organ(at: number, dur: number, note: number, vol: number) {
    const w = TAU * midi(note);
    this.add(at, dur, t => vol * Math.min(1, t * 300) * decay(t, 0.16) * (Math.sin(w * t) + 0.6 * Math.sin(2 * w * t) + 0.35 * Math.sin(3 * w * t)));
  }
  pluck(at: number, note: number, vol: number) { const hz = midi(note); this.add(at, 0.7, t => vol * chime(t, hz, 0.16)); }
}

interface Station { name: string; bpm: number; swing: number; bars: number; bar(t: Track, bar: number): void }
/** [sixteenth, length in sixteenths, note] */
type Line = [number, number, number][];
const DUST: { root: number; chord: number[]; lead: Line }[] = [
  { root: 38, chord: [53, 57, 60, 64], lead: [[2, 2, 74], [4, 2, 77], [7, 3, 76], [12, 4, 72]] },
  { root: 34, chord: [53, 57, 60, 62], lead: [[2, 2, 74], [6, 2, 72], [8, 5, 69]] },
  { root: 31, chord: [53, 58, 62, 69], lead: [[2, 2, 70], [4, 2, 74], [7, 3, 77], [12, 3, 74]] },
  { root: 33, chord: [55, 61, 65, 70], lead: [[2, 3, 73], [6, 2, 76], [10, 5, 69]] },
];
const TIDE: { root: number; chord: number[]; lead: Line }[] = [
  { root: 31, chord: [58, 62, 65], lead: [[0, 6, 86], [6, 2, 89], [8, 6, 87], [14, 2, 86]] },
  { root: 31, chord: [58, 62, 67], lead: [[0, 4, 82], [4, 4, 84], [8, 7, 79]] },
  { root: 36, chord: [58, 63, 67], lead: [[0, 6, 87], [6, 2, 86], [8, 4, 84], [12, 4, 82]] },
  { root: 38, chord: [57, 60, 66], lead: [[0, 6, 81], [6, 4, 84], [10, 6, 78]] },
];
const ROOF: { root: number; chord: number[]; lead: Line }[] = [
  { root: 33, chord: [60, 64, 67, 71], lead: [[0, 2, 76], [3, 2, 79], [6, 2, 81], [11, 2, 79]] },
  { root: 29, chord: [60, 64, 65, 69], lead: [[0, 2, 76], [3, 2, 72], [10, 2, 74]] },
  { root: 38, chord: [60, 65, 69, 76], lead: [[0, 2, 77], [3, 2, 76], [6, 2, 74], [11, 2, 72]] },
  { root: 28, chord: [59, 62, 68, 71], lead: [[0, 2, 71], [3, 2, 74], [6, 2, 76], [10, 2, 80]] },
];
// Each station has a pocket of its own. The three records vary the comping,
// bass phrasing and lead voice as well as the written changes and hook.
type Style = keyof typeof CRATES;
const rotationSize = (style: Style) => SESSIONS[style].length + CRATES[style].length + 1;
const BACKBEAT = [4, 12], EIGHTHS = [0, 2, 4, 6, 8, 10, 12, 14], OFF = [2, 6, 10, 14];
const BASS: Line[] = [
  [[0, 5, 0], [6, 2, 7], [9, 4, 0], [14, 2, 12]],
  [[0, 3, 0], [3, 2, 12], [7, 3, 7], [11, 4, 0]],
  [[0, 6, 0], [7, 1, 7], [8, 3, 12], [13, 2, 7]],
];

// A second rhythm section. Drum hits are made once per track by Track.hit.
const rim = () => make(0.14, t => (Math.sin(TAU * 478 * t) + 0.57 * Math.sin(TAU * 847 * t)) * decay(t, 0.024) + rnd() * decay(t, 0.008));
const shaker = () => {
  const h = low(4100);
  return make(0.13, t => { const n = rnd(); return (n - h(n)) * Math.min(1, 150 * t) * decay(t, 0.026); });
};
const tom = () => { const p = sweep(205, 106, 0.024); return make(0.36, t => p(t) * decay(t, 0.081)); };
const thump = () => {
  const p = sweep(181, 54, 0.019);
  return make(0.43, t => Math.tanh(1.85 * p(t) * decay(t, 0.105)) + rnd() * 0.3 * decay(t, 0.005));
};

// Frequencies in radians per second. A note owns its phase and envelope,
// so a render job can run on any idle frame without changing its sound.
function playVoice(t: Track, voice: Voice, at: number, length: number, note: number, level: number) {
  const w = TAU * midi(note), sin = Math.sin;
  const strike = (ratio: number, ring: number, click: number) => {
    t.add(at, length + ring, s => level * Math.min(1, 800 * s) * decay(s, ring) *
      (sin(w * s) + 0.54 * sin(w * ratio * s) * decay(s, click) + 0.24 * sin(w * 6.17 * s) * decay(s, 0.018)));
  };
  switch (voice) {
    case 'marimba': return strike(4.02, 0.124, 0.035);
    case 'steel': return strike(2.71, 0.21, 0.14);
    case 'vibes':
      t.add(at, length + 0.5, s => level * Math.min(1, s * 480) * decay(s, 0.44) *
        (0.83 + 0.17 * sin(TAU * 5.2 * s)) * (sin(w * s) + 0.39 * sin(3.99 * w * s) * decay(s, 0.094)));
      return;
    case 'strings':
      t.add(at, length, s => level * Math.min(1, 7 * s, (length - s) * 8) *
        (0.52 * sin(w * 0.995 * s) + 0.5 * sin(w * 1.005 * s) + 0.26 * sin(2 * w * s) + 0.14 * sin(3.004 * w * s)));
      return;
    case 'clav':
      t.add(at, length, s => level * Math.min(1, 700 * s) * decay(s, 0.125) *
        Math.tanh(1.6 * sin(w * s) + sin(3 * w * s) + 0.65 * sin(5 * w * s)));
      return;
    case 'guitar':
      t.add(at, length, s => {
        const x = w * s + 0.18 * sin(TAU * 5 * s);
        return level * Math.min(1, 600 * s) * decay(s, 0.53) *
          Math.tanh(1.9 * sin(x) + 0.86 * sin(2.006 * x) + 0.62 * sin(3 * x) + 0.6 * decay(s, 0.044) * sin(5 * x));
      });
      return;
    case 'pulse':
      t.add(at, length, s => {
        const x = w * s, width = 1.4 + 0.65 * sin(TAU * 2.4 * s);
        return level * Math.min(1, 260 * s) * (sin(x) + 0.43 * sin(2 * x + width) + 0.25 * sin(3 * x + 2 * width));
      });
      return;
    case 'brass':
    case 'reed': {
      const horn = voice === 'brass';
      t.add(at, length, s => {
        const x = w * (s + 0.0011 * decay(s, 0.038)) + 0.32 * sin(TAU * 5.6 * s) * Math.min(1, s * 4);
        const swell = Math.min(1, s * (horn ? 32 : 19), (length - s) * 24);
        return level * swell * (sin(x) + (horn ? 0.64 * sin(2 * x) * decay(s, 0.22) : 0.31 * sin(3 * x)) + 0.14 * sin(5 * x));
      });
    }
  }
}

function playSession(t: Track, b: number, style: Style, take: number) {
  const song = SESSIONS[style][take], odd = b % 2, bar = b % 4;
  const [root, ...chord] = song.chords[bar], next = song.chords[(bar + 1) % 4][0];
  const step = t.beat / 4, at = (s: number) => t.at(b, s);
  const lounge = style === 'jazz' || style === 'velvet', club = style === 'pulse', rock = style === 'rock';
  const breakBar = b === 11, fill = bar === 3, full = b >= 12;
  t.hit(b, breakBar ? [0] : song.kicks[odd], thump, lounge ? 0.47 : club ? 0.8 : 0.69);
  t.hit(b, breakBar ? [4] : BACKBEAT, lounge ? rim : rock || style === 'dust' ? crack : clap, lounge ? 0.255 : 0.49);
  if (!breakBar) {
    t.hit(b, style === 'jazz' ? [0, 4, 7, 8, 12, 15] : EIGHTHS, shaker, lounge ? 0.132 : 0.17);
    t.hit(b, club || style === 'garage' ? OFF : [6, 14], HAT.open, lounge ? 0.075 : 0.15);
    if (style === 'garage' || style === 'funk') t.hit(b, odd ? [3, 9, 13] : [1, 7, 11], rim, 0.127);
  }
  if (fill) t.hit(b, breakBar ? [8, 10, 11, 14] : [13, 15], tom, lounge ? 0.15 : 0.31);

  const groove = club ? [1, 3, 6, 7, 9, 11, 14, 15] : style === 'jazz' ? [0, 4, 8, 12] : song.kicks[odd];
  for (const [i, s] of groove.entries()) {
    if (breakBar && s > 0) break;
    const walk = [root, chord[0] - 12, root + 7, next - 1];
    const n = style === 'jazz' ? walk[i] : root + (i === 0 ? 0 : [7, 0, 12, 0][(i + take + odd) % 4]);
    const len = Math.min((groove[i + 1] ?? 16) - s, club ? 1.2 : 5) * step * 0.91;
    // A short pitch fall gives the octave bass a percussive attack.
    const w = TAU * midi(n);
    t.add(at(s), len, u => {
      const x = w * (u - 0.002 * decay(u, 0.02));
      return (club ? 0.38 : 0.32) * Math.min(1, u * 210) * decay(u, 0.62) *
        (Math.sin(x) + 0.53 * Math.sin(2 * x) + (style === 'funk' ? 0.45 : 0.22) * Math.sin(4 * x) * decay(u, 0.13));
    });
  }

  const pad = song.rhythm === 'strings', strum = song.rhythm === 'guitar';
  const accents = pad ? [0] : rock ? [0, 6, 8, 11, 14] : club ? [2, 6, 10, 14] :
    [[0, 7, 11], [2, 6, 12], [0, 5, 10, 14]][take];
  for (const s of accents) {
    if (breakBar && s > 0 || b === 0 && s > 7) break;
    const dur = step * (pad ? 15 : strum && s % 4 === 0 ? 4 : lounge ? 3.6 : 1.64);
    chord.forEach((n, i) => playVoice(t, song.rhythm, at(s) + (strum ? 0.012 * i : 0), dur, n, pad ? 0.093 : 0.081));
  }

  // Hook, two bars of instrumental replies, then a stripped-down bridge.
  if (breakBar || b < 2) return;
  if (bar < 2 && b !== 8 && b !== 9) {
    for (const [s, len, n] of song.hook[odd]) {
      playVoice(t, song.lead, at(s), len * step * 0.93, n, 0.154);
      if (full && s < 13) playVoice(t, song.lead, at(s + 3), len * step * 0.72, n, 0.044);
    }
  } else {
    const reply = [[0, 3, 9, 12], [2, 6, 7, 11], [1, 5, 10, 13]][take];
    reply.forEach((s, i) => {
      const n = chord[(i + bar + take) % chord.length] + 12;
      playVoice(t, full || b < 8 ? song.lead : song.rhythm, at(s), step * (i === 3 ? 2.5 : 1.75), n, 0.124);
    });
  }
}

function playScore(t: Track, b: number, style: Style, take: number) {
  const song = CRATES[style][take], odd = b % 2, phrase = b % 4;
  const [root, ...voicing] = song.chords[phrase], next = song.chords[(b + 1) % 4][0];
  const at = (s: number) => t.at(b, s), step = t.beat / 4;
  const breakBar = b === 7, fill = phrase === 3, chorus = b >= 12;
  const stab = (steps: number[], voice: 'keys' | 'organ', length: number, level: number) => {
    for (const s of steps) for (const n of voicing) t[voice](at(s), length * step, n, level);
  };
  const lowLine = (voice: 'bass' | 'funk', notes: Line, level: number) => {
    for (const [s, len, interval] of notes) {
      if (breakBar && s >= 6 || fill && s >= 13) continue;
      t[voice](at(s), len * step * 0.9, root + interval, level);
    }
    if (fill && !breakBar) t[voice](at(14), step * 1.8, next - 1, level * 0.8);
  };

  const soft = style === 'jazz', club = style === 'pulse';
  const back = style === 'dust' || style === 'rock' || soft ? snare : clap;
  t.hit(b, breakBar ? [0] : song.kicks[odd], kick, soft ? 0.44 : club ? 0.85 : 0.73);
  t.hit(b, breakBar ? [4] : BACKBEAT, back, soft ? 0.21 : style === 'velvet' ? 0.36 : 0.49);
  if (fill) t.hit(b, breakBar ? [10, 12, 13, 15] : [14, 15], back, soft ? 0.12 : 0.25);
  if (!breakBar) {
    t.hit(b, soft ? [0, 4, 7, 8, 12, 15] : EIGHTHS, HAT.shut, soft ? 0.12 : 0.16);
    t.hit(b, [[3, 11], [1, 7, 13], [5, 9, 15]][take], HAT.shut, 0.09);
    t.hit(b, club || style === 'garage' ? OFF : odd ? [6, 14] : [14], HAT.open, club ? 0.21 : 0.12);
  }

  switch (style) {
    case 'dust':
      lowLine('bass', BASS[take], 0.36);
      stab([[0, 7, 10], [2, 8], [0, 5, 11]][take], 'keys', odd ? 2 : 4, 0.115);
      t.hit(b, odd ? [3, 10] : [7], snare, 0.105);
      if (breakBar || b === 15) t.hit(b, [12], scratch, 0.27);
      break;
    case 'funk':
      lowLine('funk', BASS[take], 0.42);
      stab([[2, 6, 11, 14], [0, 3, 9], [3, 7, 10, 15]][take], 'organ', 1.3, 0.074);
      if (chorus) stab([0], 'keys', 8, 0.056);
      break;
    case 'garage':
      lowLine('bass', odd ? BASS[take] : [[0, 3, 0], [6, 4, 0], [11, 3, 12]], 0.43);
      stab([[3, 6, 11], [0, 5, 10], [2, 7, 13]][take], 'organ', 2.2, 0.09);
      t.hit(b, [3, 7, 9, 15], snare, 0.11);
      break;
    case 'velvet':
      lowLine('bass', BASS[take], 0.355);
      stab([0], 'keys', 12, 0.108);
      stab([9 + take], 'keys', 5, 0.067);
      if (odd) t.pluck(at(6), voicing[3] + 12, 0.066);
      break;
    case 'pulse': {
      const seq = [[0, 12, 0, 7, 0, 0, 12, 7], [12, 0, 7, 0, 12, 0, 0, 7], [0, 7, 12, 0, 7, 0, 12, 12]][take];
      for (let s = 0; s < (breakBar ? 4 : 16); s++) {
        if (s % 4 === 0 || (b < 4 && s % 2)) continue;
        t.funk(at(s), step * (chorus ? 0.92 : 0.69), root + seq[(s + odd * 3) % 8], 0.35);
      }
      stab(odd ? [2, 10] : [0, 6, 13], 'organ', 1.7, 0.071);
      break;
    }
    case 'rock':
      lowLine('bass', BASS[take], 0.34);
      // Stagger the strings and reverse direction on the upstrokes.
      for (const s of [[0, 6, 8, 14], [0, 3, 8, 11], [0, 4, 7, 10, 14]][take]) {
        voicing.forEach((n, i) => t.pluck(at(s) + (s % 4 ? 2 - i : i) * 0.012, n, s % 4 ? 0.066 : 0.105));
      }
      if (chorus) stab([0, 8], 'organ', 6, 0.075);
      break;
    case 'jazz':
      [root, voicing[0] - 12, root + 7, next + (odd ? 1 : -1)].forEach((n, q) => t.bass(at(q * 4), t.beat * 0.9, n, 0.31));
      stab([[0, 7, 12], [2, 8, 15], [0, 6, 11]][take], 'keys', 4.5, 0.095);
      break;
  }

  // Leave space for the rhythm section, then answer the written two-bar
  // phrase with a shorter figure drawn from the changing upper voices.
  if (b < 4 || breakBar || b >= 8 && b < 10) return;
  const glide = style === 'funk' || style === 'velvet' || soft && take === 2;
  const line: Line = phrase < 2 ? song.hook[odd] : [
    [2, 3, voicing[odd ? 1 : 2] + 12], [7, 2, voicing[0] + 12], [10, 3, voicing[odd ? 2 : 1] + 12],
  ];
  let last = line[0][2] - 2;
  for (const [s, len, note] of line) {
    if (glide) t.whine(at(s), len * step, last, note, style === 'funk' ? 0.12 : 0.091);
    else if (club || take === 1) t.keys(at(s), len * step, note, 0.16);
    else t.pluck(at(s), note, 0.143);
    if ((style === 'garage' || chorus && take === 2) && s < 13) t.pluck(at(s + 3), note, 0.046);
    last = note;
  }
}

const STATIONS: (Station & { style: Style })[] = [
  // Dusty drums, electric piano and a bass, in D minor.
  { style: 'dust', name: 'Corner Store Radio', bpm: 90, swing: 0.3, bars: 16, bar(t, b) {
    const c = DUST[b % 4], b2 = b >= 8, out = b === 7 || b === 15;
    t.hit(b, b % 2 ? [0, 7, 10] : [0, 2, 10], kick, 0.75);
    t.hit(b, out ? [4, 12, 14, 15] : [4, 12], snare, 0.55);
    t.hit(b, [0, 2, 4, 6, 8, 10, 12, 14], HAT.shut, 0.2);
    t.hit(b, [7, 15], HAT.open, 0.12);
    for (const n of c.chord) { t.keys(t.at(b, 0), 1.6, n, 0.11); t.keys(t.at(b, 10), 0.8, n, 0.07); }
    for (const [s, l, n] of [[0, 3, 0], [3, 2, 0], [6, 2, 7], [10, 3, 0], [14, 2, b % 2 ? 10 : 5]]) t.bass(t.at(b, s), l * t.beat / 4, c.root + n, 0.34);
    if (b2) for (const [s, , n] of c.lead) t.pluck(t.at(b, s), n, 0.13);
    t.add(t.at(b, 0), 4 * t.beat, () => (rnd() > 0.9994 ? rnd() * 0.25 : rnd() * 0.004)); // Worn vinyl.
  } },
  // Slow and sunlit: synth bass, claps and a whistling lead, in G minor.
  { style: 'funk', name: 'Low Tide FM', bpm: 95, swing: 0.12, bars: 16, bar(t, b) {
    const c = TIDE[b % 4];
    t.hit(b, b % 2 ? [0, 6, 9] : [0, 3, 8, 10], kick, 0.7);
    t.hit(b, [4, 12], clap, 0.5);
    t.hit(b, [0, 1, 2, 3, 4, 5, 6, 8, 9, 10, 11, 12, 13, 14], HAT.shut, 0.13);
    t.hit(b, [7, 15], HAT.open, 0.13);
    for (const [s, l, n] of [[0, 3, 0], [3, 1, 12], [4, 2, 0], [7, 2, 10], [10, 2, 12], [12, 2, 7], [14, 2, 10]]) t.funk(t.at(b, s), l * t.beat / 4 * 0.92, c.root + n, 0.42);
    for (const s of [2, 6, 10, 14]) for (const n of c.chord) t.organ(t.at(b, s), 0.16, n, 0.05);
    if (b >= 4 && b < 8 || b >= 12) {
      let last = c.lead[0][2] - 2;
      for (const [s, l, n] of c.lead) { t.whine(t.at(b, s), l * t.beat / 4, last, n, 0.13); last = n; }
    }
  } },
  // Pirate radio off a tower block: skipping drums, organ stabs and sub bass, in A minor.
  { style: 'garage', name: 'Rooftop Pirate', bpm: 131, swing: 0.32, bars: 16, bar(t, b) {
    const c = ROOF[(b >> 1) % 4], odd = b % 2;
    if (b !== 7) t.hit(b, odd ? [0, 7, 10] : [0, 10], kick, 0.75);
    t.hit(b, b === 15 ? [4, 9, 12, 14, 15] : [4, 12], clap, 0.45);
    t.hit(b, [7, 9, 15], snare, 0.1);
    t.hit(b, [0, 1, 3, 4, 5, 7, 8, 9, 11, 12, 13, 15], HAT.shut, 0.15);
    t.hit(b, [2, 6, 10, 14], HAT.open, 0.2);
    for (const s of odd ? [3, 6, 11] : [0, 3, 10]) for (const n of c.chord) t.organ(t.at(b, s), 0.3, n, 0.085);
    for (const [s, l, n] of odd ? [[2, 3, 0], [7, 2, 12], [10, 4, 7]] : [[0, 3, 0], [6, 3, 0], [11, 4, 12]]) t.bass(t.at(b, s), l * t.beat / 4, c.root + n, 0.42);
    if (b >= 8 && !odd) for (const [s, , n] of c.lead) { t.pluck(t.at(b, s), n, 0.14); t.pluck(t.at(b, s + 3), n, 0.05); }
  } },
  // Late-90s R&B: lush electric piano 7th chords, deep bass, and silky gliding lead, in F minor.
  { style: 'velvet', name: 'Velvet 99.5 (R&B)', bpm: 84, swing: 0.24, bars: 16, bar(t, b) {
    const chords = [
      { root: 41, chord: [53, 56, 60, 63], lead: [[0, 3, 72], [4, 2, 75], [8, 4, 72], [13, 3, 70]] },
      { root: 37, chord: [49, 53, 56, 60], lead: [[0, 4, 68], [6, 2, 70], [10, 4, 72], [14, 2, 70]] },
      { root: 34, chord: [46, 49, 53, 56], lead: [[0, 3, 68], [4, 3, 65], [9, 4, 68], [14, 2, 70]] },
      { root: 36, chord: [48, 52, 55, 58], lead: [[0, 4, 72], [6, 3, 70], [10, 3, 67], [14, 2, 68]] },
    ];
    const c = chords[b % 4];
    t.hit(b, b % 2 ? [0, 7, 10] : [0, 3, 10], kick, 0.72);
    t.hit(b, [4, 12], clap, 0.44);
    t.hit(b, [0, 2, 4, 6, 8, 10, 12, 14], HAT.shut, 0.14);
    t.hit(b, [14], HAT.open, 0.1);
    for (const n of c.chord) { t.keys(t.at(b, 0), 2.1, n, 0.1); t.keys(t.at(b, 9), 1.0, n, 0.065); }
    for (const [s, l, n] of [[0, 4, 0], [6, 2, 7], [10, 4, 0], [14, 2, 5]]) t.bass(t.at(b, s), l * t.beat / 4, c.root + n, 0.36);
    if (b >= 8) {
      let last = c.lead[0][2] - 2;
      for (const [s, l, n] of c.lead) { t.whine(t.at(b, s), l * t.beat / 4, last, n, 0.095); last = n; }
    }
  } },
  // Warehouse Techno: relentless four-on-the-floor kick, acid 16th bass, and dark synth stabs, in C minor.
  { style: 'pulse', name: 'Pulse 138 (Techno)', bpm: 138, swing: 0, bars: 16, bar(t, b) {
    const roots = [36, 36, 39, 34], root = roots[(b >> 2) % 4], drop = b === 7 || b === 15;
    if (!drop) t.hit(b, [0, 4, 8, 12], kick, 0.85);
    t.hit(b, drop ? [4, 12, 14, 15] : [4, 12], clap, 0.42);
    t.hit(b, [2, 6, 10, 14], HAT.open, 0.22);
    t.hit(b, [0, 1, 3, 4, 5, 7, 8, 9, 11, 12, 13, 15], HAT.shut, 0.12);
    const pat = [0, 0, 12, 0, 7, 0, 10, 0, 0, 3, 12, 0, 7, 10, 0, 3];
    for (let s = 0; s < 16; s++) if (s % 2 === 0 || b >= 4) t.funk(t.at(b, s), t.beat / 4 * 0.72, root + pat[s], 0.36);
    if (b >= 8 && !drop) for (const s of [0, 6, 11]) for (const n of [root + 24, root + 27, root + 31]) t.organ(t.at(b, s), 0.18, n, 0.065);
  } },
  // Easy Rock: warm organ pad, bright plucked guitar arpeggios, and steady backbeat, in G major.
  { style: 'rock', name: 'Coastline 104 (Rock)', bpm: 108, swing: 0.06, bars: 16, bar(t, b) {
    const prog = [
      { root: 43, chord: [55, 59, 62, 67], arp: [67, 71, 74, 71, 67, 71, 74, 79] },
      { root: 38, chord: [50, 54, 57, 62], arp: [62, 66, 69, 66, 62, 66, 69, 74] },
      { root: 40, chord: [52, 55, 59, 64], arp: [64, 67, 71, 67, 64, 67, 71, 76] },
      { root: 36, chord: [48, 52, 55, 60], arp: [60, 64, 67, 64, 60, 64, 67, 72] },
    ];
    const c = prog[b % 4];
    t.hit(b, b % 2 ? [0, 8, 10] : [0, 6, 8], kick, 0.72);
    t.hit(b, [4, 12], snare, 0.56);
    t.hit(b, [0, 2, 4, 6, 8, 10, 12, 14], HAT.shut, 0.18);
    if (b % 4 === 3) t.hit(b, [14], HAT.open, 0.14);
    for (const n of c.chord) t.organ(t.at(b, 0), 1.9, n, 0.05);
    for (const [s, l, n] of [[0, 4, 0], [4, 2, 7], [6, 2, 0], [8, 4, 0], [12, 2, 7], [14, 2, 5]]) t.bass(t.at(b, s), l * t.beat / 4, c.root + n, 0.34);
    for (let i = 0; i < 8; i++) t.pluck(t.at(b, i * 2), c.arp[i], b >= 8 ? 0.13 : 0.09);
  } },
  // Smooth Jazz: swung ride, walking bass, lush Rhodes chords, and cool melodic phrases, in Eb major.
  { style: 'jazz', name: 'Blue Note (Smooth Jazz)', bpm: 96, swing: 0.34, bars: 16, bar(t, b) {
    const jazz = [
      { root: 39, walk: [0, 4, 7, 10], chord: [51, 55, 58, 62], solo: [[2, 3, 70], [7, 2, 74], [11, 3, 75]] },
      { root: 36, walk: [0, 3, 7, 10], chord: [48, 51, 55, 58], solo: [[0, 3, 72], [6, 2, 70], [10, 4, 67]] },
      { root: 41, walk: [0, 3, 7, 5], chord: [53, 56, 60, 63], solo: [[2, 2, 68], [6, 3, 72], [12, 3, 70]] },
      { root: 34, walk: [0, 4, 7, 9], chord: [46, 50, 53, 56], solo: [[0, 4, 74], [8, 2, 72], [12, 3, 70]] },
    ];
    const c = jazz[b % 4];
    t.hit(b, [0, 10], kick, 0.48);
    t.hit(b, [4, 12], snare, 0.22);
    t.hit(b, [0, 4, 7, 8, 12, 15], HAT.shut, 0.16);
    t.hit(b, [6, 14], HAT.open, 0.08);
    for (let q = 0; q < 4; q++) t.bass(t.at(b, q * 4), t.beat * 0.92, c.root + c.walk[q], 0.32);
    for (const n of c.chord) { t.keys(t.at(b, 0), 1.6, n, 0.095); t.keys(t.at(b, 10), 0.7, n, 0.06); }
    if (b >= 4) for (const [s, l, n] of c.solo) {
      if (b >= 12) t.whine(t.at(b, s), l * t.beat / 4, n - 2, n, 0.085);
      else t.pluck(t.at(b, s), n, 0.11);
    }
  } },
];
// ---- The title screen. A 90s boom bap loop of the game's own, in C minor, with nothing sampled. ----

const BOOM: { root: number; chord: number[] }[] = [
  { root: 36, chord: [55, 58, 62, 63] },
  { root: 32, chord: [55, 56, 60, 63] },
  { root: 29, chord: [56, 60, 63, 67] },
  { root: 31, chord: [53, 56, 59, 62] },
];
const HOOK: Line = [[0, 2, 79], [3, 2, 75], [6, 4, 72], [11, 2, 74], [14, 2, 75]];
const boom = () => { const p = sweep(130, 43, 0.035); return make(0.55, t => Math.tanh(2.2 * p(t) * decay(t, 0.17)) + rnd() * 0.3 * decay(t, 0.003)); };
const crack = () => { const f = band(1900, 0.8), h = low(900); return make(0.3, t => { const n = rnd(); return (n - h(n)) * 0.7 * decay(t, 0.07) + f(n) * decay(t, 0.05) + 0.7 * Math.sin(TAU * 196 * t) * decay(t, 0.04); }); };
/** A record pushed back and forth under the needle. */
const scratch = () => { const f = low(3200); let p = 0; return make(0.34, t => { const speed = Math.sin(TAU * 6 * t); p += (90 + 520 * Math.abs(speed)) / SR; return f((p % 1) * 2 - 1 + rnd() * 0.5) * Math.abs(speed) * (speed > 0 ? 1 : 0.7); }); };

/** Sixteen bars. The snare drops out for the last beat of each half, and the hook comes in for the second four of each. */
const MENU_BEAT: Station = { name: 'Justle World', bpm: 92, swing: 0.36, bars: 16, bar(t, b) {
  const c = BOOM[b % 4], fill = b % 8 === 7, hook = b % 8 >= 4;
  t.hit(b, fill ? [0, 3, 10] : b % 2 ? [0, 7, 9, 10] : [0, 3, 10], boom, 0.8);
  t.hit(b, fill ? [4, 12, 15] : [4, 12], crack, 0.62);
  t.hit(b, [0, 2, 4, 6, 8, 10, 12, 14], HAT.shut, 0.2);
  t.hit(b, b % 2 ? [15] : [7], HAT.open, 0.11);
  for (const n of c.chord) { t.keys(t.at(b, 0), 1.5, n, 0.075); t.keys(t.at(b, 11), 0.5, n, 0.05); }
  for (const [s, l, n] of [[0, 3, 0], [3, 2, 0], [7, 3, 12], [10, 4, 0], [14, 2, b % 2 ? 10 : 7]]) t.bass(t.at(b, s), l * t.beat / 4, c.root + n, 0.4);
  if (hook) for (const [s, , n] of HOOK) t.pluck(t.at(b, s), b % 4 === 3 ? n - 1 : n, 0.1);
  if (b % 4 === 3) t.hit(b, fill ? [8, 10, 13] : [13, 15], scratch, 0.22);
  t.add(t.at(b, 0), 4 * t.beat, () => (rnd() > 0.9994 ? rnd() * 0.22 : rnd() * 0.004)); // Worn vinyl.
} };

/** The whole loop at once, about a second's work. main.ts has a worker do it, so loading never waits. */
export function renderMenuBeat(): Float32Array<ArrayBuffer> {
  const t = cut(MENU_BEAT);
  for (const job of t.jobs) job();
  for (let i = 0; i < t.data.length; i++) t.data[i] = Math.tanh(0.8 * t.data[i]) * 0.95;
  return t.data;
}
/** A station's bars, as a list of small jobs and the buffer they fill. */
function cut(s: Station) {
  const t = new Track(60 / s.bpm, s.bars, s.swing);
  for (let b = 0; b < s.bars; b++) s.bar(t, b);
  return t;
}

/** For a display. Station n in AudioState.radio is entry n - 1. */
export const RADIO_STATIONS: readonly string[] = STATIONS.map(s => s.name);
/** Picks a random radio station loop deterministically per source (building/boombox/jukebox), rotating every 2 in-game hours. */
export function pickRadio(seed: number, id: number, day: number, hour: number): Loop {
  const x = Math.sin(seed * 0.001 + id * 127.1 + day * 31.7 + Math.floor(hour / 2) * 17.3) * 43758.5453;
  const n = Math.floor((x - Math.floor(x)) * STATIONS.length);
  return `radio${n}` as Loop;
}

// ---- Playback ----

const MAX_VOICES = 20, GEARS = [8, 15, 24, Infinity];
/** Megabytes of loops, tracks and rings to keep, and how many seconds one has to go unheard before it may be thrown out. */
const KEEP_MB = 10, KEEP_FOR = 30;
/** How far off each effect is still at full strength, in metres. Where it can't be heard at all is REACH times that. */
const CARRY: Partial<Record<Sfx, number>> = { shot: 12, whistle: 9, siren: 20, horn: 9, crash: 9, ram: 6, bell: 16, glass: 5, crackle: 3, hammer: 3.2, saw: 2.4, drop: 2.5, hurt: 3, step: 1.6, drip: 1.5, rattle: 1.8, bikebell: 5, bark: 5, caw: 6, gull: 7, coo: 2, chirp: 2.6 }, REACH = 14;
export const carry = (n: Sfx) => { const ref = CARRY[n] ?? 2.2; return { ref, reach: Math.min(260, ref * REACH) }; };
/** Signals from the game itself. They come from nowhere, so no room rings with them. */
const PLAIN = new Set<Sfx>(['thunder', 'deny', 'done', 'alert', 'mail', 'boot', 'click']);
/** Rings are kept for these lengths, in seconds, and a place gets the nearest. */
const RINGS = [0.25, 0.4, 0.65, 1, 1.5, 2.3, 3.6];
export const ringFor = (s: Space) => RINGS.reduce((a, b) => (Math.abs(Math.log(b / s.rt)) < Math.abs(Math.log(a / s.rt)) ? b : a));

/** `open` makes the context, so that a test can bring its own. */
export function createAudio(open = () => new AudioContext()): AudioOut {
  let ctx: AudioContext | null = null, master: AudioNode | null = null, fx: GainNode, world: GainNode, body: GainNode, verb: GainNode, street: BiquadFilterNode, streetPan: StereoPannerNode, muted = false;
  const waves = new Map<string, AudioBuffer>(), makers = new Map<string, () => Wave>(), urgent: (() => void)[][] = [], queue: (() => void)[][] = [], later: (() => void)[] = [];
  const pending = new Map<string, (() => void)[]>();
  let working = false, voices = 0, gear = 0, lastUpdate = -1, nextFar = 0, lastNight = 0, dawn = 0, station = -1, swept = 0;
  const lastPlayed = new Map<string, number>();

  // ---- Making sounds ----
  /** Builds sounds in whatever is left of each frame. Browsers that can't tell get a few milliseconds at a time. */
  const work = (idle?: IdleDeadline) => {
    const fast = urgent.length > 0;
    const budget = fast ? 8 : (idle && !idle.didTimeout ? Math.max(1, Math.min(8, idle.timeRemaining() - 1)) : 3);
    const end = performance.now() + budget;
    while ((urgent.length || queue.length || later.length) && performance.now() < end) {
      // Active car radio renders ahead of background loops so it never stalls on static.
      const q = urgent.length ? urgent[0] : queue.reduce((a, b) => (b.length < a.length ? b : a), queue[0] ?? later);
      const job = q.shift()!;
      try { job(); } catch { q.length = 0; }
      if (!q.length) {
        if (q === urgent[0]) urgent.shift();
        else if (q !== later) { const idx = queue.indexOf(q); if (idx >= 0) queue.splice(idx, 1); }
      }
    }
    if (urgent.length || queue.length || later.length) next(); else working = false;
  };
  const next = () => {
    if (urgent.length) setTimeout(work, 4);
    else if (typeof requestIdleCallback === 'function') requestIdleCallback(work, { timeout: 25 });
    else setTimeout(work, 12);
  };
  /** One sound's jobs, in order. */
  const enqueue = (jobs: (() => void)[], priority = false) => {
    if (jobs.length) (priority ? urgent : queue).push(jobs);
    if (!working) { working = true; next(); }
  };
  const store = (key: string, w: Wave, rate = SR) => { pending.delete(key); const b = ctx!.createBuffer(1, w.length, rate); b.copyToChannel(w, 0); waves.set(key, b); return b; };
  const wave = (key: string): AudioBuffer | undefined => waves.get(key) ?? (makers.has(key) ? store(key, makers.get(key)!()) : undefined);
  for (const [name, r] of Object.entries(FX)) for (let v = 0; v < r.variants; v++) makers.set(name + v, r.wave);
  for (const s of Object.keys(STEPS) as Surface[]) for (let v = 0; v < 4; v++) makers.set(s + v, () => step(s));

  /** Builds a long sound a sixteenth of a second at a time. */
  const build = (key: string, { dur, f, finish, half }: Plan) => {
    const raw: Wave = new Float32Array(Math.ceil(dur * SR)), piece = SR / 16 | 0, jobs: (() => void)[] = [];
    for (let from = 0; from < raw.length; from += piece) jobs.push(() => { for (let i = from, end = Math.min(raw.length, from + piece); i < end; i++) raw[i] = f(i / SR); });
    jobs.push(() => { const w = finish(raw); store(key, half ? thin(w) : w, half ? SR / 2 : SR); }); enqueue(jobs);
  };
  /** Alternate sessions, then play the original record. Only render a
   * station while someone can hear it, cueing the next cut near the end. */
  const record = (key: string, station: typeof STATIONS[number], index: number, priority = false) => {
    const t = cut(index === rotationSize(station.style) - 1 ? station : {
      ...station, bar: (track, bar) => (index % 2 ? playScore : playSession)(track, bar, station.style, index >> 1),
    });
    const jobs = t.jobs.splice(0);
    // Small car speakers: no deep bass, and pushed a little too hard.
    const h = low(70), n = t.data.length;
    for (let k = 0; k < 16; k++) jobs.push(() => { for (let j = Math.floor(n * k / 16); j < Math.floor(n * (k + 1) / 16); j++) { const x = t.data[j]; t.data[j] = Math.tanh(1.25 * (x - h(x))) * 0.8; } });
    jobs.push(() => { store(key, t.data); });
    pending.set(key, jobs);
    enqueue(jobs, priority);
  };
  /**
   * The ring of a place, as its answer to one sharp click: noise that dies away, high notes twice as fast as low ones,
   * after a few first echoes. A street answers later, off buildings further away. Each ear gets its own.
   */
  const ring = (key: string, rt: number, outdoors: boolean) => {
    const rate = ctx!.sampleRate, n = Math.ceil(rt * 0.75 * rate), b = ctx!.createBuffer(2, n, rate), from = outdoors ? 0.022 : 0.003, rise = outdoors ? 0.05 : 0.004, k = 1 - Math.exp(-TAU * 2200 / rate), jobs: (() => void)[] = [];
    for (const side of [0, 1]) {
      const d: Wave = new Float32Array(n); let l = 0, power = 0;
      for (let at = 0; at < n; at += 8192) jobs.push(() => {
        for (let i = at, end = Math.min(n, at + 8192); i < end; i++) {
          const t = i / rate - from, x = rnd(); l += (x - l) * k;
          if (t > 0) { d[i] += (l * 2.2 * decay(t, rt / 6.9) + (x - l) * 0.6 * decay(t, rt / 13.8)) * Math.min(1, t / rise); }
        }
      });
      jobs.push(() => {
        for (let e = 0; e < (outdoors ? 5 : 9); e++) { const t = from + (outdoors ? 0.03 + Math.abs(rnd()) * 0.14 : Math.abs(rnd()) * 0.028 * Math.min(1.6, rt + 0.5)), i = Math.floor(t * rate); for (let q = 0; q < 24 && i + q < n; q++) d[i + q] += rnd() * 1.6 * decay(t, rt / 5) * (1 - q / 24); }
        for (const x of d) power += x * x; const g = 1 / Math.sqrt(power || 1); for (let i = 0; i < n; i++) d[i] *= g * Math.min(1, (n - i) / 2000);
        b.copyToChannel(d, side); if (side) waves.set(key, b);
      });
    }
    enqueue(jobs);
  };
  /** Loops, tracks and rings: what is being made, and when each was last wanted. */
  const wanted = new Map<string, number>();
  /** A big sound if it is there. If it isn't, it goes on the list, and will be there in a moment. */
  const ready = (key: string, priority = false): AudioBuffer | undefined => {
    if (key.startsWith('radio')) {
      const station = STATIONS[+key.slice(5)], now = ctx!.currentTime;
      const duration = Math.round(station.bars * 4 * 60 / station.bpm * SR) / SR;
      const sizeRot = rotationSize(station.style);
      const cue = (slot: number, high: boolean) => {
        const index = slot % sizeRot, id = key + '/' + index;
        if (!wanted.has(id)) record(id, station, index, high);
        else if (high && !waves.has(id)) {
          // Promote an already-queued cut ahead of background shop radios.
          const jobs = pending.get(id), idx = jobs ? queue.indexOf(jobs) : -1;
          if (idx >= 0) { queue.splice(idx, 1); urgent.push(jobs!); }
        }
        wanted.set(id, now);
        return waves.get(id);
      };
      const slot = Math.floor(now / duration), current = cue(slot, priority);
      if (current && now % duration > duration - 10) cue(slot + 1, false);
      if (current) return current;
      // If another cut from the same station is already rendered, play it immediately instead of static while this slot renders.
      for (let k = 0; k < sizeRot; k++) {
        const fallback = waves.get(key + '/' + k);
        if (fallback) { wanted.set(key + '/' + k, now); return fallback; }
      }
      return undefined;
    }
    if (!wanted.has(key)) {
      if (key.startsWith('far')) build(key, FAR[+key.slice(3)].wave());
      else if (key.startsWith('ring')) ring(key, +key.slice(5), key[4] === 's'); else build(key, BEDS[key as keyof typeof BEDS]());
    }
    wanted.set(key, ctx!.currentTime); return waves.get(key);
  };
  const size = (b: AudioBuffer) => (b.length * b.numberOfChannels * 4) / 1048576;
  /** Throws out what has gone unheard the longest, once there is too much. */
  const sweep = (now: number) => {
    if (now < swept) return; swept = now + 5;
    const big = [...wanted].filter(([k]) => waves.has(k)).sort((a, b) => a[1] - b[1]); let mb = big.reduce((n, [k]) => n + size(waves.get(k)!), 0);
    for (const [k, at] of big) { if (mb < KEEP_MB || now - at < KEEP_FOR) return; mb -= size(waves.get(k)!); waves.delete(k); wanted.delete(k); }
  };

  // ---- Playing them ----
  const aimed = new WeakMap<AudioParam, number>();
  /** Glides a setting to a value, unless it is as good as there. */
  const aim = (p: AudioParam, v: number, time: number) => { const was = aimed.get(p); if (was !== undefined && Math.abs(v - was) <= Math.abs(was) * 0.01) return; aimed.set(p, v); p.setTargetAtTime(v, ctx!.currentTime, time); };
  const lowpass = (hz: number) => { const f = ctx!.createBiquadFilter(); f.type = 'lowpass'; f.Q.value = 0.5; f.frequency.value = hz; return f; };
  const gain = (v: number, to?: AudioNode) => { const g = ctx!.createGain(); g.gain.value = v; if (to) g.connect(to); return g; };
  const shoot = (b: AudioBuffer, level: number, rate: number, to: AudioNode, h?: Pick<Heard, 'pan'> & Partial<Heard>) => {
    const s = ctx!.createBufferSource(), g = gain(level * (h?.gain ?? 1)), used: AudioNode[] = [s, g];
    s.buffer = b; s.playbackRate.value = rate;
    let from: AudioNode = s; if (h?.hz && h.hz < 9000) { const f = lowpass(h.hz); from.connect(f); used.push(f); from = f; }
    from.connect(g);
    if (h?.wet) { const w = gain(level * h.wet, verb); from.connect(w); used.push(w); }
    if (h?.pan) { const p = ctx!.createStereoPanner(); p.pan.value = h.pan; g.connect(p).connect(to); used.push(p); } else g.connect(to);
    voices++; s.onended = () => { voices--; for (const n of used) n.disconnect(); };
    s.start(ctx!.currentTime + (h?.lag ?? 0));
  };
  interface Held { src: AudioBufferSourceNode; gain: GainNode; pan?: StereoPannerNode }
  const loops = new Map<string, Held>();
  const letGo = (nodes: AudioNode[], src: AudioBufferSourceNode, time: number) => { src.onended = () => { for (const n of nodes) n.disconnect(); }; src.stop(ctx!.currentTime + time); };
  /** Holds a loop at a level. A silent loop is stopped, so it costs nothing. `as` tells two uses of one loop apart. */
  const hold = (key: string, level: number, to: AudioNode, rate = 1, glide = 0.12, as = key, pan = 0, priority = false) => {
    const now = ctx!.currentTime; let l = loops.get(as);
    if (level <= 0) {
      if (l) { l.gain.gain.setTargetAtTime(0, now, glide); letGo([l.src, l.gain, ...(l.pan ? [l.pan] : [])], l.src, glide * 6); loops.delete(as); }
      return;
    }
    const b = ready(key, priority);
    // Keep the outgoing record playing if a busy frame delayed its successor.
    if (l && b && l.src.buffer !== b) {
      l.gain.gain.setTargetAtTime(0, now, 0.025);
      letGo([l.src, l.gain], l.src, 0.15);
      l = undefined;
      glide = 0.025;
    }
    if (!l) {
      if (!b) return;
      l = { src: ctx!.createBufferSource(), gain: gain(0) };
      l.src.buffer = b; l.src.loop = true; l.src.playbackRate.value = rate; l.src.connect(l.gain);
      if (pan) { l.pan = ctx!.createStereoPanner(); l.pan.pan.value = pan; l.gain.connect(l.pan).connect(to); } else l.gain.connect(to);
      l.src.start(now, (now + (pan > 0 ? b.duration * 0.43 : 0)) % b.duration); // The station kept broadcasting while you were out of the car.
      loops.set(as, l);
    }
    aim(l.gain.gain, level, glide); aim(l.src.playbackRate, rate, 0.09);
  };

  /** One thing in the city that keeps sounding. */
  interface Voice { loop: Loop; src: AudioBufferSourceNode; far: BiquadFilterNode; dry: GainNode; wet: GainNode; pan: StereoPannerNode }
  const placed = new Map<string, Voice>();
  const place = (sources: Source[]) => {
    const seen = new Set<string>();
    for (const s of sources) {
      const b = ready(s.loop), h = s.heard; let v = placed.get(s.id);
      if (v && (v.loop !== s.loop || b && v.src.buffer !== b)) { drop(s.id, v); v = undefined; }
      if (!b && !v) continue;
      seen.add(s.id);
      if (!v) {
        v = { loop: s.loop, src: ctx!.createBufferSource(), far: lowpass(h.hz), dry: gain(0), wet: gain(0, verb), pan: ctx!.createStereoPanner() };
        v.src.buffer = b!; v.src.loop = true; v.src.playbackRate.value = s.rate ?? 1; v.pan.pan.value = h.pan;
        v.src.connect(v.far); v.far.connect(v.dry).connect(v.pan).connect(world); v.far.connect(v.wet);
        // Radios follow the broadcast clock. Machines run independently.
        v.src.start(0, s.loop.startsWith('radio') ? ctx!.currentTime % b!.duration : Math.random() * b!.duration); placed.set(s.id, v);
      }
      aim(v.dry.gain, s.level * h.gain, 0.08); aim(v.wet.gain, s.level * h.wet, 0.12); aim(v.far.frequency, h.hz, 0.1); aim(v.pan.pan, h.pan, 0.06); aim(v.src.playbackRate, s.rate ?? 1, 0.08);
    }
    for (const [id, v] of placed) if (!seen.has(id)) drop(id, v);
  };
  const drop = (id: string, v: Voice) => { const now = ctx!.currentTime; for (const g of [v.dry, v.wet]) g.gain.setTargetAtTime(0, now, 0.12); letGo([v.src, v.far, v.dry, v.wet, v.pan], v.src, 0.8); placed.delete(id); };

  // ---- The place around the player ----
  interface Room { key: string; node: ConvolverNode; gain: GainNode }
  let room: Room | null = null, leaving = 0, here: Space = { kind: 'street', rt: 0.9, wet: 0, reach: 2, left: null, right: null };
  interface Slap { delay: DelayNode; gain: GainNode; lag: number; until: number } let slaps: Slap[] = [];
  /** Crossfades from the ring of one place to that of the next. At most two sound at once. */
  const enter = (s: Space, now: number) => {
    here = s; const key = `ring${s.kind[0]}${ringFor(s)}`;
    if (room?.key !== key && now > leaving) {
      const b = ready(key);
      if (b) {
        const node = ctx!.createConvolver(), g = gain(0, world), old = room; node.normalize = false; node.buffer = b; verb.connect(node); node.connect(g);
        g.gain.setTargetAtTime(1, now, 0.12); room = { key, node, gain: g }; leaving = now + 0.7;
        if (old) { old.gain.gain.setTargetAtTime(0, now, 0.12); setTimeout(() => { verb.disconnect(old.node); old.node.disconnect(); old.gain.disconnect(); }, 800); }
      }
    } else if (room) wanted.set(room.key, now);
    // An echo off the wall on either hand. Moving a delay bends its pitch, so it goes quiet before it moves.
    [s.left, s.right].forEach((w, i) => {
      const q = slaps[i]; if (now < q.until) return;
      if (w && Math.abs(w.lag - q.lag) > 0.004) { q.gain.gain.setTargetAtTime(0, now, 0.02); q.delay.delayTime.setValueAtTime(w.lag, now + 0.1); q.gain.gain.setTargetAtTime(w.gain, now + 0.11, 0.03); aimed.delete(q.gain.gain); q.lag = w.lag; q.until = now + 0.2; } else aim(q.gain.gain, w ? w.gain : 0, 0.08);
    });
  };
  // ---- The title screen ----
  let beat: Float32Array<ArrayBuffer> | null = null, title: { src: AudioBufferSourceNode; gain: GainNode; at: number } | null = null;
  const startTitle = () => {
    if (!beat || title) return;
    const b = ctx!.createBuffer(1, beat.length, SR), src = ctx!.createBufferSource(), g = gain(0, master!);
    b.copyToChannel(beat, 0); src.buffer = b; src.loop = true; src.connect(g); src.start();
    g.gain.setTargetAtTime(0.6, ctx!.currentTime, 0.15); title = { src, gain: g, at: ctx!.currentTime };
  };
  /** Effects are made when first played if need be, so they give way to whatever loops the place asks for. They wait for the title screen to be left, so as not to slow the loading there. */
  let effects = false;
  const makeEffects = () => { if (effects) return; effects = true; later.push(...[...makers.keys()].map(k => () => { wave(k); })); enqueue([]); };
  const awake = () => { if (ctx) void (muted || document.hidden ? ctx.suspend() : ctx.resume()); };

  return {
    get muted() { return muted; },
    set muted(m) { muted = m; awake(); },
    get load() { let mb = 0; for (const b of waves.values()) mb += size(b); return { mb, loops: loops.size + placed.size, rings: room ? 1 : 0 }; },
    unlock() {
      if (ctx) { if (ctx.state !== 'running') awake(); return; }
      try {
        ctx = open();
        // Catches a gunfight's peaks so quiet sounds can stay audible.
        const out = ctx.createDynamicsCompressor();
        out.threshold.value = -10; out.ratio.value = 6; out.attack.value = 0.002; out.release.value = 0.15; out.connect(ctx.destination);
        fx = gain(1, out); world = gain(1, out);
        master = out;
        // Everything that should ring goes in here once, in mono, whichever way it came.
        verb = gain(1); verb.channelCount = 1; verb.channelCountMode = 'explicit';
        slaps = [-0.8, 0.8].map(side => { const delay = ctx!.createDelay(0.5), g = gain(0), p = ctx!.createStereoPanner(); p.pan.value = side; verb.connect(delay); delay.connect(lowpass(2600)).connect(g).connect(p).connect(world); return { delay, gain: g, lag: 0, until: 0 }; });
        // The player's own car and drone: heard as they are, and a little off the walls.
        body = gain(1, fx); body.connect(gain(0.1, verb));
        streetPan = ctx.createStereoPanner(); streetPan.connect(world); street = lowpass(9000); street.connect(streetPan);
        document.addEventListener('visibilitychange', awake);
        awake();
        if (beat) startTitle(); else makeEffects();
      } catch { ctx = null; }
    },
    menu(samples) {
      beat = samples;
      if (!ctx) return;
      if (beat) return startTitle();
      if (title) { const { src, gain: g } = title; g.gain.setTargetAtTime(0, ctx.currentTime, 0.2); src.onended = () => { src.disconnect(); g.disconnect(); }; src.stop(ctx.currentTime + 1.2); title = null; }
      makeEffects();
    },
    menuTime() { return title && ctx!.state === 'running' ? ctx!.currentTime - title.at : null; },
    play(name, volume = 1, surface = 'concrete', heard) {
      if (!ctx || ctx.state !== 'running' || voices >= MAX_VOICES || volume <= 0) return;
      const now = ctx.currentTime, r = name === 'step' ? null : FX[name], level = (r ? r.level : STEPS[surface].level) * volume, key = heard ? name + '@' : name;
      // Too faint to be worth playing.
      if (heard && level * (heard.gain + heard.wet) < 0.0015) return;
      if (now - (lastPlayed.get(key) ?? -9) < (r?.gap ?? 0.03)) return;
      lastPlayed.set(key, now);
      const n = r ? r.variants : 4, bend = r ? r.bend : 0.06, b = wave((r ? name : surface) + Math.floor(Math.random() * n));
      if (b) shoot(b, level, 1 + (Math.random() * 2 - 1) * bend, heard ? world : fx, heard ?? { pan: 0, wet: PLAIN.has(name) ? 0 : here.wet / Math.max(1, here.reach) });
    },
    ambience({ speed, night, drone, driving = speed !== 0, skid = 0, radio = 1, volume = 1, low = false, sources = [], air = {}, outside = { gain: 1, hz: 11000, pan: 0 }, space, yaw = 0, race, crowd = 0 }) {
      if (!ctx || ctx.state !== 'running') return;
      const now = ctx.currentTime;
      // Twenty updates a second is smoother than an ear can tell.
      if (now - lastUpdate < 0.05) return;
      const dt = lastUpdate < 0 ? 0 : now - lastUpdate;
      lastUpdate = now; sweep(now); if (space) enter(space, now);

      const v = Math.abs(speed), car = driving && !drone;
      while (gear < GEARS.length - 1 && v > GEARS[gear]) gear++;
      while (gear > 0 && v < GEARS[gear - 1] * 0.8) gear--;
      const from = gear ? GEARS[gear - 1] : 0, to = gear < GEARS.length - 1 ? GEARS[gear] : 40;
      const revs = v < 0.3 ? 0.6 : 0.8 + (gear ? 0.25 : 0) + 0.95 * Math.max(-0.2, (v - from) / (to - from));
      const own = race?.[0], other = race?.[1];
      hold('engine', own ? 0.15 * own.loud : car ? 0.07 + Math.min(0.05, v * 0.0025) : 0, body, own ? 0.55 + own.revs * 1.75 : revs, own ? 0.04 : 0.12);
      hold('engine', other ? 0.1 * other.loud : 0, body, other ? 0.5 + other.revs * 1.55 : 1, 0.05, 'engine2', other?.pan ?? 0.4);
      hold('road', car && v > 1 ? Math.min(0.09, v * 0.004) : 0, body, 0.8 + Math.min(0.6, v * 0.02));
      hold('skid', own ? own.skid * 0.13 : car && skid > 0.12 ? skid * 0.13 : 0, body, 0.86 + skid * 0.2 + Math.min(0.12, v * 0.005), 0.05);
      // People standing about, and over that the yelling, which only comes in once they are worked up.
      hold('crowd', crowd > 0.02 ? 0.03 + crowd * 0.1 : 0, body, 0.94 + crowd * 0.12, 0.15);
      hold('yell', Math.max(0, crowd - 0.4) * 0.34, body, 0.96 + crowd * 0.08, 0.12);
      hold('drone', drone ? 0.05 : 0, body, 1 + Math.min(0.35, v * 0.02));

      const on = car && STATIONS[radio - 1] ? radio - 1 : -1;
      if (on !== station) { if (station >= 0) hold('radio' + station, 0, fx); station = on; }
      if (on >= 0) hold('radio' + on, (low ? 0.1 : 0.3) * volume, fx, 1, 0.25, 'radio' + on, 0, true);
      hold('static', on >= 0 && !loops.has('radio' + on) && volume > 0 ? 0.05 : 0, fx, 1, 0.05);

      place(sources);

      // The open air, as much of it as gets in here. The city comes from both sides at once, so it sounds wide.
      const near = outside.gain;
      aim(street.frequency, Math.min(outside.hz, 9000), 0.12); aim(streetPan.pan, outside.pan, 0.12);
      for (const k of ['city', 'wind', 'crickets', 'rain'] as const) {
        const level = air[k] ?? 0, n = level * near > 0.0004 ? level * near : 0;
        if (k !== 'crickets') { hold(k, n * 0.75, street, 1, 0.4, k + 'l', -0.75); hold(k, n * 0.75, street, 0.97, 0.4, k + 'r', 0.75); } else hold(k, n, street, 1, 0.8);
      }

      // Night lifting means dawn, which lingers for about half a minute.
      dawn = night < lastNight - 1e-5 ? 1 : Math.max(0, dawn - dt / 30);
      lastNight = night;
      if (now < nextFar) return;
      const wait = nextFar === 0;
      nextFar = now + (4 + Math.random() * 9) * (1 + night * 0.6);
      if (wait) return;
      const odds = FAR.map(f => (f.day * (1 - night) + f.night * night) * (1 - dawn) + f.dawn * dawn);
      let pick = Math.random() * odds.reduce((a, b) => a + b, 0), i = 0;
      while (i < odds.length - 1 && (pick -= odds[i]) > 0) i++;
      // Somewhere in the city, in a direction of its own. The first time, it is only made ready.
      const b = ready('far' + i), way = Math.random() * Math.PI * 2;
      if (b && voices < MAX_VOICES / 2) shoot(b, FAR[i].level * near * (0.6 + Math.random() * 0.5), 0.94 + Math.random() * 0.12, street, { pan: Math.sin(way + yaw) * 0.8 });
    },
  };
}
