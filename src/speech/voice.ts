/**
 * Deterministic adult voice identities built from 6 compact parameters.
 * Strictly adult voices only: pitch in [88, 228] Hz, throat scale in [0.89, 1.17].
 * No real person is imitated.
 */

export interface Voice {
  /** Base fundamental frequency in Hz (strictly adult range 88..228). */
  pitch: number;
  /** Vocal tract formant scale (strictly adult range 0.89..1.17; lower = longer/deeper throat). */
  throat: number;
  /** Glottal grit, jitter, and mild subharmonic roughness (0..1). */
  roughness: number;
  /** Aspiration noise and soft spectral tilt (0..1). */
  breath: number;
  /** Speaking rate multiplier (0.84..1.16). */
  speed: number;
  /** Pitch contour expressiveness (0.35..1.0). */
  expressive: number;
}

export interface VoiceSubject {
  seed: number;
  kind?: string;
  role?: string;
  first?: string;
  quirks?: readonly string[];
}

/** Same adult female name list used in src/render/peopleLooks.ts so voice matches appearance. */
const WOMEN = new Set(
  'Rosa,Nadia,Keisha,Lena,Tasha,Mei,Carmen,Simone,Fatima,Anya,Jade,Bianca,Alicia,Sofia,Priya,Naomi,Imani,Gloria,Vera,Monique,Esme,Ines,Zora,Opal,Dee'.split(','),
);

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

/** Deterministic PRNG matching the spirit of peopleLooks.ts without importing render code. */
function rng(seed: number): () => number {
  let s = (Math.imul(seed | 0, 2654435761) ^ 0x9e3779b9) >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), s | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Clamp any Voice safely into strictly adult acoustic ranges. */
export function clampVoice(v: Voice): Voice {
  return {
    pitch: clamp(v.pitch, 88, 228),
    throat: clamp(v.throat, 0.89, 1.17),
    roughness: clamp(v.roughness, 0, 1),
    breath: clamp(v.breath, 0, 1),
    speed: clamp(v.speed, 0.84, 1.16),
    expressive: clamp(v.expressive, 0.35, 1),
  };
}

/** Derive a stable, varied adult voice from who somebody is. */
export function voiceFor(who: VoiceSubject): Voice {
  const next = rng(who.seed);
  const kind = who.kind ?? 'civ';
  const role = who.role ?? '';
  const roughRole = kind === 'goon' || kind === 'guard' || kind === 'security';
  const cop = kind === 'cop';
  const boss = roughRole && role === 'boss';

  // Mirror sex ratio & age distribution from peopleLooks.ts
  const coin = next();
  const female = who.first ? WOMEN.has(who.first) : coin < (roughRole ? 0.12 : cop ? 0.25 : 0.48);
  const age = boss ? 0.5 + next() * 0.5 : next(); // 0 = young adult (~20s), 1 = middle-aged (~50s)
  const build = (next() + next() - 1); // -1..1 (taller/heavier -> lower throat)

  let pitch = female
    ? 172 + next() * 48 - age * 14 - build * 6
    : 96 + next() * 44 - age * 8 - build * 6;
  let throat = female
    ? 1.08 + next() * 0.08 - build * 0.025
    : 0.91 + next() * 0.11 - build * 0.03;
  let roughness = 0.06 + next() * 0.18 + age * 0.14;
  let breath = 0.05 + next() * 0.18 + (female ? 0.06 : 0);
  let speed = 0.90 + next() * 0.20;
  let expressive = 0.45 + next() * 0.42;

  if (roughRole || boss) {
    pitch -= 6;
    roughness += 0.18;
    expressive -= 0.12;
  }
  if (cop) {
    expressive -= 0.15;
    roughness += 0.06;
    speed += 0.02;
  }
  if (kind === 'clerk') {
    speed += 0.03;
    breath += 0.03;
  }

  for (const q of who.quirks ?? []) {
    if (q === 'loudmouth') { expressive += 0.18; speed += 0.05; }
    else if (q === 'discreet') { expressive -= 0.12; breath += 0.12; speed -= 0.03; }
    else if (q === 'hothead') { speed += 0.06; roughness += 0.14; expressive += 0.12; }
    else if (q === 'calm') { speed -= 0.04; roughness -= 0.08; expressive -= 0.06; }
    else if (q === 'idler') { speed -= 0.08; breath += 0.05; }
    else if (q === 'grafter') { speed += 0.06; }
    else if (q === 'timid') { breath += 0.10; pitch += 5; }
    else if (q === 'brave') { roughness += 0.06; pitch -= 3; }
  }

  return clampVoice({ pitch, throat, roughness, breath, speed, expressive });
}

/** Compact cache key for a voice (rounded to avoid float jitter). */
export function voiceKey(v: Voice): string {
  return `${Math.round(v.pitch)}_${Math.round(v.throat * 100)}_${Math.round(v.roughness * 100)}_${Math.round(v.breath * 100)}_${Math.round(v.speed * 100)}_${Math.round(v.expressive * 100)}`;
}

export type PresetVoiceId = 'gravel' | 'baritone' | 'alto' | 'bright' | 'weary';

/** Five distinct named adult preset voices for the speech lab and demo recordings. */
export const PRESET_VOICES: Record<PresetVoiceId, { label: string; desc: string; voice: Voice }> = {
  gravel: {
    label: 'Gravel',
    desc: 'Low gravelly adult male',
    voice: { pitch: 98, throat: 0.93, roughness: 0.45, breath: 0.10, speed: 0.95, expressive: 0.58 },
  },
  baritone: {
    label: 'Baritone',
    desc: 'Warm steady adult male',
    voice: { pitch: 122, throat: 0.99, roughness: 0.12, breath: 0.08, speed: 1.00, expressive: 0.70 },
  },
  alto: {
    label: 'Alto',
    desc: 'Crisp alto adult female',
    voice: { pitch: 178, throat: 1.09, roughness: 0.08, breath: 0.10, speed: 1.02, expressive: 0.76 },
  },
  bright: {
    label: 'Bright',
    desc: 'Expressive adult female',
    voice: { pitch: 210, throat: 1.14, roughness: 0.05, breath: 0.18, speed: 1.06, expressive: 0.92 },
  },
  weary: {
    label: 'Weary',
    desc: 'Raspy middle-aged adult',
    voice: { pitch: 142, throat: 1.03, roughness: 0.35, breath: 0.28, speed: 0.90, expressive: 0.50 },
  },
};
