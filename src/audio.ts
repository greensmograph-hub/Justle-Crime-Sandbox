/**
 * All of the game's sound. Nothing is loaded: every effect, ambience bed and radio track is computed into a
 * buffer once, in small slices between frames, and playing it afterwards only costs a buffer read.
 */
export type Sfx = 'step' | 'punch' | 'hit' | 'shot' | 'cash' | 'pickup' | 'drop' | 'door' | 'deny' | 'siren' | 'done' | 'hurt'
  | 'latch' | 'shut' | 'chime' | 'tick' | 'pin' | 'slip' | 'snap' | 'unlock' | 'crash' | 'glass' | 'crackle' | 'horn' | 'crank' | 'pour' | 'snip' | 'note1' | 'note2' | 'note3' | 'note4'
  /** A computer: its mouse, starting up, a warning and new mail. */
  | 'click' | 'boot' | 'alert' | 'mail';
/** A machine that can be heard from across the room. */
export type Hum = 'hdd' | 'filter' | 'still' | 'tower' | 'printer';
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
  /** Muffles the street. */
  indoors?: boolean;
  /** 0 is off, otherwise a station counted from 1. Left out, station 1 plays. Only heard while driving. */
  radio?: number;
  /** How loud each machine close by is, 0 to 1. */
  hums?: Partial<Record<Hum, number>>;
}
export interface AudioOut {
  /** Call from a user gesture. */
  unlock(): void;
  /** surface only matters for 'step'. */
  play(name: Sfx, volume?: number, surface?: Surface): void;
  /** Called every frame. */
  ambience(state: AudioState): void;
  muted: boolean;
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
  const f = 2 * Math.sin(Math.PI * hz / SR);
  let l = 0, b = 0;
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
interface Plan { dur: number; f: (t: number) => number; finish: (raw: Wave) => Wave }
const plan = (dur: number, f: Plan['f'], finish: Plan['finish'] = b => close(normal(b))): Plan => ({ dur, f, finish });
/** A loop with no seam: the extra tail is cross-faded over the start. */
const loop = (dur: number, f: Plan['f'], peak: number): Plan => plan(dur + 0.5, f, raw => {
  const n = Math.floor(dur * SR), m = Math.floor(0.5 * SR), b = raw.slice(0, n);
  for (let i = 0; i < m; i++) { const k = i / m; b[i] = raw[i] * Math.sqrt(k) + raw[n + i] * Math.sqrt(1 - k); }
  return normal(b, peak);
});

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
const chimeAt = (hz: number): Recipe => ({ level: 0.22, variants: 1, bend: 0, wave: () => close(normal(make(0.7, t => bell(t, hz, 0.28) + 0.4 * bell(t, hz * 2, 0.12)))) });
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
    const b = make(1.3, t => Math.tanh(4 * f(rnd(), t) * (decay(t, 0.035) + 0.16 * decay(t, 0.22)) + 1.6 * boom(t) * decay(t, 0.09)));
    return close(normal(echo(b, [[0.09 + rnd() * 0.01, 0.3], [0.17 + rnd() * 0.02, 0.22], [0.31, 0.16], [0.47, 0.09]], 1300)));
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
  pickup: { level: 0.14, variants: 2, bend: 0.06, wave: () => {
    const f = band(1900, 0.9), up = sweep(260, 540, 0.05);
    return close(normal(make(0.17, t => f(rnd()) * 1.1 * Math.exp(-(((t - 0.045) / 0.03) ** 2)) + 0.55 * up(t) * decay(t, 0.035))));
  } },
  drop: { level: 0.3, variants: 3, bend: 0.1, wave: () => {
    const f = low(1100), thud = sweep(150, 62, 0.02), second = 0.1 + rnd() * 0.02;
    const one = (t: number) => (t < 0 ? 0 : thud(t) * decay(t, 0.035) + 0.35 * Math.sin(TAU * 420 * t) * decay(t, 0.012));
    return close(normal(make(0.32, t => one(t) + 0.35 * one(t - second) + f(rnd()) * 1.2 * (decay(t, 0.03) + 0.3 * decay(t - second, 0.02)))));
  } },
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
  tick: { level: 0.09, variants: 3, bend: 0.1, wave: () => { const f = band(3200, 3); return close(normal(make(0.05, t => f(rnd()) * decay(t, 0.006)))); } },
  pin: { level: 0.2, variants: 2, bend: 0.05, wave: () => { const f = band(2700, 3); return close(normal(make(0.16, t => f(rnd()) * decay(t, 0.006) + 0.5 * bell(t, 1650, 0.03)))); } },
  slip: { level: 0.18, variants: 2, bend: 0.08, wave: () => { const f = band(1500, 4); return close(normal(make(0.18, t => f(rnd()) * (decay(t, 0.012) + 0.7 * decay(t - 0.05, 0.01) + 0.5 * decay(t - 0.09, 0.012))))); } },
  snap: { level: 0.4, variants: 1, bend: 0.04, wave: () => { const f = band(3400, 1.5); return close(normal(make(0.35, t => f(rnd()) * 2 * decay(t, 0.01) + bell(t - 0.02, 2300, 0.07) + 0.6 * bell(t - 0.13, 3100, 0.05)))); } },
  unlock: { level: 0.3, variants: 1, bend: 0.02, wave: () => { const f = band(1300, 2), g = low(500); return close(normal(make(0.3, t => f(rnd()) * decay(t, 0.012) + (f(rnd()) * 1.6 + g(rnd()) * 3) * decay(t - 0.12, 0.02) + Math.sin(TAU * 140 * t) * decay(t - 0.12, 0.03)))); } },
  // Soil, water and heat all sound as a short rush, repeated for as long as it goes on.
  pour: { level: 0.09, variants: 4, bend: 0.12, wave: () => { const f = band(1900, 0.8), g = low(3800); return close(normal(make(0.24, t => g(f(rnd())) * Math.sin(Math.PI * Math.min(1, t / 0.24)) ** 2))); } },
  // The singing dome's four bells, far enough apart to tell by ear.
  note1: chimeAt(523), note2: chimeAt(659), note3: chimeAt(784), note4: chimeAt(1047),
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
  deny: { level: 0.1, variants: 1, bend: 0, gap: 0.1, wave: () => {
    const f = low(1500);
    return close(normal(make(0.26, t => f((t * 165) % 1 < 0.5 ? 1 : -1) * (t < 0.08 || (t > 0.12 && t < 0.24) ? 1 : 0))));
  } },
  // Sheet metal folding, then glass and trim on the road.
  crash: { level: 0.55, variants: 3, bend: 0.1, gap: 0.12, wave: () => {
    const thud = sweep(120, 38, 0.05), f = low(t => 5200 * decay(t, 0.06) + 260), a = band(740 + rnd() * 160, 6), b = band(1750 + rnd() * 300, 8), g = band(5200, 3);
    return close(normal(make(0.85, t => { const n = rnd(), bits = Math.abs(rnd()) > 0.985 ? 1 : 0; return Math.tanh(2 * thud(t) * decay(t, 0.09) + 2.2 * f(n, t) * decay(t, 0.06) + 1.5 * (a(n) + 0.6 * b(n)) * decay(t, 0.13)) + 5 * g(bits * rnd()) * decay(t - 0.08, 0.22) * (t > 0.08 ? 1 : 0); })));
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
    const b = make(2.4, t => {
      p += (640 + 620 * Math.sin(Math.PI * Math.min(1, t / 1.7))) / SR;
      return t < 1.7 ? f(Math.tanh(2 * Math.sin(TAU * p))) * Math.min(1, t * 12, (1.7 - t) * 8) : 0;
    });
    return close(normal(echo(b, [[0.13, 0.35], [0.29, 0.25], [0.52, 0.15]], 900)));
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

const BEDS = {
  /** Tyres and engines blocks away, swelling and fading. */
  city: () => {
    const a = low(170), b = low(260), c = band(620, 0.7);
    return loop(12, t => { const n = rnd(); return b(a(n)) * (5 + 1.6 * Math.sin(TAU * t / 6)) + c(n) * 0.16 * (1 + 0.8 * Math.sin(TAU * t / 4 + 1)); }, 0.8);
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
  filter: () => { const a = low(260), b = low(420); return loop(6, t => b(a(rnd())) * 4 * (1 + 0.04 * Math.sin(TAU * t / 3)) + 0.09 * Math.sin(TAU * 100 * t) + 0.03 * Math.sin(TAU * 200 * t), 0.8); },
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
type Bed = keyof typeof BEDS;
/** How loud each machine is when you stand at it. */
const HUMS: Record<Hum, number> = { hdd: 0.07, filter: 0.08, still: 0.16, tower: 0.09, printer: 0.11 };

/** Things heard now and then from streets away. day, night and dawn are how likely each one is then. */
const FAR: { day: number; night: number; dawn: number; level: number; wave: () => Plan }[] = [
  // A car going by.
  { day: 5, night: 2, dawn: 3, level: 0.1, wave: () => { const f = low(t => 250 + 900 * Math.exp(-(((t - 1.7) / 0.6) ** 2))); return plan(3.6, t => f(rnd(), t) * Math.exp(-(((t - 1.7) / 0.75) ** 2))); } },
  // Two taps on a horn.
  { day: 2, night: 0.5, dawn: 1, level: 0.035, wave: () => {
    const f = low(900), s = (t: number, hz: number) => ((t * hz) % 1) - 0.5, on = (t: number) => (t < 0.16 || (t > 0.27 && t < 0.72) ? 1 : 0), g = low(40);
    return plan(1.4, t => f(s(t, 392) + s(t, 494)) * g(on(t)), b => close(normal(echo(b, [[0.18, 0.4], [0.37, 0.25]], 700))));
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
    return plan(8, t => { p += (820 - 260 * Math.cos(TAU * t / 3.2)) * (1.02 - t * 0.006) / SR; return f(Math.tanh(1.5 * Math.sin(TAU * p))) * Math.sin(Math.PI * t / 8) ** 1.5; });
  } },
  // Freight train.
  { day: 0.2, night: 1.2, dawn: 0.8, level: 0.045, wave: () => {
    const f = low(600), g = low(5), hz = [311, 370, 415, 494];
    return plan(5, t => {
      let x = 0;
      for (const h of hz) x += ((t * h * (1 - 0.01 * decay(t, 0.2))) % 1) - 0.5;
      return f(x) * g(t < 1.3 || (t > 1.8 && t < 3.4) ? 1 : 0);
    }, b => close(normal(echo(b, [[0.33, 0.4], [0.71, 0.3]], 450))));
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
const STATIONS: Station[] = [
  // Dusty drums, electric piano and a bass, in D minor.
  { name: 'Corner Store Radio', bpm: 90, swing: 0.3, bars: 16, bar(t, b) {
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
  { name: 'Low Tide FM', bpm: 95, swing: 0.12, bars: 16, bar(t, b) {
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
  { name: 'Rooftop Pirate', bpm: 131, swing: 0.32, bars: 16, bar(t, b) {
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
];
/** For a display. Station n in AudioState.radio is entry n - 1. */
export const RADIO_STATIONS: readonly string[] = STATIONS.map(s => s.name);

// ---- Playback ----

const MAX_VOICES = 20, GEARS = [8, 15, 24, Infinity];

export function createAudio(): AudioOut {
  let ctx: AudioContext | null = null, fx: GainNode, street: BiquadFilterNode, muted = false;
  const waves = new Map<string, AudioBuffer>(), makers = new Map<string, () => Wave>(), queue: (() => void)[] = [];
  let working = false, voices = 0, gear = 0, lastUpdate = -1, nextFar = 0, lastNight = 0, dawn = 0, station = -1;
  const lastPlayed = new Map<string, number>();
  interface Loop { src: AudioBufferSourceNode; gain: GainNode }
  const loops = new Map<string, Loop>(), tracks = new Set<number>();

  /** Builds sounds for a few milliseconds at a time, leaving the rest of each frame to the game. */
  const work = () => {
    const end = performance.now() + 3;
    while (queue.length && performance.now() < end) queue.shift()!();
    if (queue.length) setTimeout(work, 12); else working = false;
  };
  const enqueue = (...jobs: (() => void)[]) => { queue.push(...jobs); if (!working) { working = true; setTimeout(work, 12); } };
  const store = (key: string, w: Wave) => { const b = ctx!.createBuffer(1, w.length, SR); b.copyToChannel(w, 0); waves.set(key, b); return b; };
  const wave = (key: string): AudioBuffer | undefined => waves.get(key) ?? (makers.has(key) ? store(key, makers.get(key)!()) : undefined);
  /** Beds and distant sounds are bigger, so they wait for the queue instead of being built on the spot. */
  const ready = (key: string) => waves.get(key);

  for (const [name, r] of Object.entries(FX)) for (let v = 0; v < r.variants; v++) makers.set(name + v, r.wave);
  for (const s of Object.keys(STEPS) as Surface[]) for (let v = 0; v < 4; v++) makers.set(s + v, () => step(s));
  /** Builds a long sound a quarter second at a time. */
  const build = (key: string, { dur, f, finish }: Plan) => {
    const raw: Wave = new Float32Array(Math.ceil(dur * SR)), piece = SR / 4 | 0;
    for (let from = 0; from < raw.length; from += piece) enqueue(() => { for (let i = from, end = Math.min(raw.length, from + piece); i < end; i++) raw[i] = f(i / SR); });
    enqueue(() => { store(key, finish(raw)); });
  };

  const shoot = (b: AudioBuffer, level: number, rate: number, to: AudioNode, pan = 0) => {
    const s = ctx!.createBufferSource(), g = ctx!.createGain();
    s.buffer = b; s.playbackRate.value = rate; g.gain.value = level; s.connect(g);
    if (pan) { const p = ctx!.createStereoPanner(); p.pan.value = pan; g.connect(p).connect(to); } else g.connect(to);
    voices++; s.onended = () => { voices--; };
    s.start();
  };
  /** Holds a loop at a level. A silent loop is stopped, so it costs nothing. */
  const hold = (key: string, level: number, to: AudioNode, rate = 1, glide = 0.12) => {
    const now = ctx!.currentTime;
    let l = loops.get(key);
    if (level <= 0) {
      if (l) { l.gain.gain.setTargetAtTime(0, now, glide); l.src.stop(now + glide * 6); loops.delete(key); }
      return;
    }
    if (!l) {
      const b = ready(key);
      if (!b) return;
      l = { src: ctx!.createBufferSource(), gain: ctx!.createGain() };
      l.src.buffer = b; l.src.loop = true; l.src.playbackRate.value = rate; l.gain.gain.value = 0;
      l.src.connect(l.gain).connect(to);
      l.src.start(now, now % b.duration); // The station kept broadcasting while you were out of the car.
      loops.set(key, l);
    }
    l.gain.gain.setTargetAtTime(level, now, glide);
    l.src.playbackRate.setTargetAtTime(rate, now, 0.09);
  };
  /** Records a station the first time somebody tunes in. */
  const record = (i: number) => {
    if (tracks.has(i)) return;
    tracks.add(i);
    const s = STATIONS[i], t = new Track(60 / s.bpm, s.bars, s.swing);
    for (let b = 0; b < s.bars; b++) s.bar(t, b);
    enqueue(...t.jobs.splice(0));
    // Small car speakers: no deep bass, and pushed a little too hard.
    const h = low(70);
    const n = t.data.length;
    for (let k = 0; k < 16; k++) enqueue(() => { for (let j = Math.floor(n * k / 16); j < Math.floor(n * (k + 1) / 16); j++) { const x = t.data[j]; t.data[j] = Math.tanh(1.25 * (x - h(x))) * 0.8; } });
    enqueue(() => { store('radio' + i, t.data); });
  };
  const awake = () => { if (ctx) void (muted || document.hidden ? ctx.suspend() : ctx.resume()); };

  return {
    get muted() { return muted; },
    set muted(m) { muted = m; awake(); },
    unlock() {
      if (ctx) { if (ctx.state !== 'running') awake(); return; }
      try {
        ctx = new AudioContext();
        // Catches a gunfight's peaks so quiet sounds can stay audible.
        const out = ctx.createDynamicsCompressor();
        out.threshold.value = -10; out.ratio.value = 6; out.attack.value = 0.002; out.release.value = 0.15; out.connect(ctx.destination);
        fx = ctx.createGain(); fx.connect(out);
        street = ctx.createBiquadFilter(); street.type = 'lowpass'; street.frequency.value = 9000; street.connect(out);
        document.addEventListener('visibilitychange', awake);
        awake();
        enqueue(...[...makers.keys()].map(k => () => { wave(k); }));
        for (const b of Object.keys(BEDS) as Bed[]) build(b, BEDS[b]());
        FAR.forEach((far, i) => build('far' + i, far.wave()));
        record(0);
      } catch { ctx = null; }
    },
    play(name, volume = 1, surface = 'concrete') {
      if (!ctx || ctx.state !== 'running' || voices >= MAX_VOICES || volume <= 0) return;
      const now = ctx.currentTime, r = name === 'step' ? null : FX[name];
      if (now - (lastPlayed.get(name) ?? -9) < (r?.gap ?? 0.03)) return;
      lastPlayed.set(name, now);
      const n = r ? r.variants : 4, bend = r ? r.bend : 0.06;
      const b = wave((r ? name : surface) + Math.floor(Math.random() * n));
      if (b) shoot(b, (r ? r.level : STEPS[surface].level) * volume, 1 + (Math.random() * 2 - 1) * bend, fx);
    },
    ambience({ speed, night, drone, driving = speed !== 0, skid = 0, indoors = false, radio = 1, hums = {} }) {
      if (!ctx || ctx.state !== 'running') return;
      const now = ctx.currentTime;
      // Twenty updates a second is smoother than an ear can tell.
      if (now - lastUpdate < 0.05) return;
      const dt = lastUpdate < 0 ? 0 : now - lastUpdate;
      lastUpdate = now;

      const v = Math.abs(speed), car = driving && !drone;
      while (gear < GEARS.length - 1 && v > GEARS[gear]) gear++;
      while (gear > 0 && v < GEARS[gear - 1] * 0.8) gear--;
      const from = gear ? GEARS[gear - 1] : 0, to = gear < GEARS.length - 1 ? GEARS[gear] : 40;
      const revs = v < 0.3 ? 0.6 : 0.8 + (gear ? 0.25 : 0) + 0.95 * Math.max(-0.2, (v - from) / (to - from));
      hold('engine', car ? 0.07 + Math.min(0.05, v * 0.0025) : 0, fx, revs);
      hold('road', car && v > 1 ? Math.min(0.09, v * 0.004) : 0, fx, 0.8 + Math.min(0.6, v * 0.02));
      hold('skid', car && skid > 0.12 ? skid * 0.13 : 0, fx, 0.86 + skid * 0.2 + Math.min(0.12, v * 0.005), 0.05);
      hold('drone', drone ? 0.05 : 0, fx, 1 + Math.min(0.35, v * 0.02));

      const on = car && STATIONS[radio - 1] ? radio - 1 : -1;
      if (on >= 0) record(on);
      if (on !== station) { if (station >= 0) hold('radio' + station, 0, fx); station = on; }
      if (on >= 0) hold('radio' + on, 0.3, fx, 1, 0.25);
      hold('static', on >= 0 && !ready('radio' + on) ? 0.05 : 0, fx, 1, 0.05);

      for (const [k, level] of Object.entries(HUMS) as [Hum, number][]) hold(k, level * (hums[k] ?? 0), fx, 1, 0.2);

      // Outside, thinned by walls or a windscreen.
      const near = indoors ? 0.45 : car ? 0.5 : 1;
      street.frequency.setTargetAtTime(indoors ? 420 : car ? 1400 : 9000, now, 0.15);
      hold('city', (0.11 - 0.055 * night) * near, street, 1, 0.5);
      hold('crickets', night > 0.35 ? 0.016 * Math.min(1, (night - 0.35) * 3) * near : 0, street, 1, 1);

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
      const b = ready('far' + i);
      if (b && voices < MAX_VOICES / 2) shoot(b, FAR[i].level * near * (0.6 + Math.random() * 0.5), 0.94 + Math.random() * 0.12, street, Math.random() * 1.6 - 0.8);
    },
  };
}
