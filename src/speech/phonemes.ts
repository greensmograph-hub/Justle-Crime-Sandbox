/**
 * Acoustic targets for every ARPAbet phoneme used by the Klatt-style formant synthesizer.
 * Formant values are grounded in classic adult reference literature
 * (Peterson & Barney 1952, Hillenbrand et al. 1995, Klatt 1980), written fresh here.
 * Frequencies are in Hz for a neutral adult male vocal tract (scale via voice.throat).
 */

export type PhClass = 'vowel' | 'diphthong' | 'glide' | 'liquid' | 'nasal' | 'fricative' | 'stop' | 'affricate' | 'pause';

export interface PhonemeTarget {
  cls: PhClass;
  /** Intrinsic duration in ms (before prosody/speed scaling). */
  dur: number;
  /** Cascade formant frequencies (Hz) and bandwidths (Hz). */
  f1: number; f2: number; f3: number; f4?: number; f5?: number;
  b1: number; b2: number; b3: number; b4?: number; b5?: number;
  /** Diphthong end targets (Hz). */
  f1End?: number; f2End?: number; f3End?: number;
  /** Glottal voicing (0..1), aspiration (0..1), frication (0..1), bypass noise (0..1). */
  av: number; ah: number; af: number; ab: number;
  /** Nasal coupling strength (0..1) and pole/zero Hz. */
  nasal?: number; fnp?: number; fnz?: number;
  /** Voiced consonant flag (affects stop murmur, vowel lengthening before voiced codas). */
  voiced?: boolean;
  /** Stop/affricate closure, burst, and VOT durations (ms). */
  closureMs?: number; burstMs?: number; votMs?: number;
  /** Parallel frication/burst bands [hz, bw, gain]. */
  p1?: [number, number, number];
  p2?: [number, number, number];
  p3?: [number, number, number];
  /** Locus F2/F3 for stops (Hz) to create intelligible CV/VC formant transitions. */
  locusF2?: number; locusF3?: number;
  /** True for velar stops whose locus shifts with the neighboring vowel. */
  velar?: boolean;
  /** Extra formant transition weight (ms) for smooth coarticulation. */
  transMs?: number;
  /** Open quotient override (0.45 tense .. 0.72 breathy). */
  oq?: number;
  /** Spectral tilt boost (0 bright .. 1 soft). */
  tilt?: number;
  /** True for alveolar flap (quick voiced tap). */
  flap?: boolean;
}

const v = (dur: number, f1: number, f2: number, f3: number, b1 = 80, b2 = 122, b3 = 180, f4 = 3350, b4 = 290): PhonemeTarget => ({
  cls: 'vowel', dur, f1, f2, f3, f4, b1, b2, b3, b4, av: 1, ah: 0, af: 0, ab: 0, voiced: true, transMs: 32,
});

const diph = (
  dur: number,
  f1: number, f2: number, f3: number,
  f1End: number, f2End: number, f3End: number,
  b1 = 84, b2 = 126, b3 = 185, f4 = 3350,
): PhonemeTarget => ({
  cls: 'diphthong', dur, f1, f2, f3, f1End, f2End, f3End, b1, b2, b3, f4, b4: 295,
  av: 1, ah: 0, af: 0, ab: 0, voiced: true, transMs: 32,
});

export const PHONEMES: Record<string, PhonemeTarget> = {
  // ---- Monophthong vowels (natural adult bandwidths & vowel-dependent F4) ----
  IY: v(105, 290, 2260, 2980, 72, 118, 195, 3580), // beat
  IH: v(80,  420, 1920, 2560, 76, 122, 180, 3500), // bit
  EH: v(95,  550, 1780, 2490, 84, 126, 180, 3440), // bet
  AE: v(115, 690, 1690, 2420, 92, 134, 185, 3380), // bat
  AA: v(120, 730, 1100, 2440, 96, 124, 180, 3300), // father
  AO: v(115, 570, 870,  2420, 88, 116, 175, 3180), // bought
  AH: v(85,  620, 1220, 2420, 88, 124, 180, 3320), // but / schwa (scaled when stress=0)
  UH: v(85,  450, 1080, 2280, 80, 118, 175, 3200), // book
  UW: v(110, 320, 920,  2240, 74, 112, 175, 3140), // boot
  ER: v(115, 490, 1340, 1690, 80, 122, 155, 3180), // bird (low F3 = rhotic!)

  // ---- Diphthongs ----
  EY: diph(135, 520, 1920, 2560, 350, 2200, 2820, 80, 124, 185, 3500), // bait
  AY: diph(155, 740, 1240, 2450, 380, 2100, 2760, 92, 132, 185, 3420), // bite
  OY: diph(155, 560, 880,  2400, 370, 2060, 2700, 88, 122, 185, 3340), // boy
  OW: diph(140, 560, 960,  2380, 350, 790,  2260, 84, 116, 175, 3180), // boat
  AW: diph(155, 720, 1200, 2440, 390, 820,  2280, 92, 126, 180, 3240), // bout

  // ---- Glides & liquids ----
  W: { cls: 'glide', dur: 65, f1: 310, f2: 720, f3: 2220, b1: 65, b2: 85, b3: 150, av: 0.88, ah: 0, af: 0, ab: 0, voiced: true, transMs: 42 },
  Y: { cls: 'glide', dur: 65, f1: 280, f2: 2240, f3: 2920, b1: 60, b2: 95, b3: 155, av: 0.88, ah: 0, af: 0, ab: 0, voiced: true, transMs: 42 },
  L: { cls: 'liquid', dur: 70, f1: 390, f2: 1020, f3: 2560, b1: 65, b2: 105, b3: 150, av: 0.90, ah: 0, af: 0, ab: 0, voiced: true, transMs: 36 },
  R: { cls: 'liquid', dur: 75, f1: 420, f2: 1220, f3: 1620, b1: 70, b2: 110, b3: 125, av: 0.90, ah: 0, af: 0, ab: 0, voiced: true, transMs: 40 },

  // ---- Nasals ----
  M:  { cls: 'nasal', dur: 72, f1: 270, f2: 980,  f3: 2220, b1: 95, b2: 170, b3: 210, av: 0.72, ah: 0, af: 0, ab: 0, nasal: 0.85, fnp: 260, fnz: 950,  voiced: true, locusF2: 820,  locusF3: 2200, transMs: 28 },
  N:  { cls: 'nasal', dur: 68, f1: 280, f2: 1720, f3: 2580, b1: 95, b2: 170, b3: 210, av: 0.72, ah: 0, af: 0, ab: 0, nasal: 0.85, fnp: 280, fnz: 1450, voiced: true, locusF2: 1750, locusF3: 2600, transMs: 28 },
  NG: { cls: 'nasal', dur: 78, f1: 290, f2: 2020, f3: 2480, b1: 100, b2: 185, b3: 220, av: 0.70, ah: 0, af: 0, ab: 0, nasal: 0.9,  fnp: 290, fnz: 1900, voiced: true, locusF2: 1950, locusF3: 2450, velar: true, transMs: 28 },

  // ---- Fricatives ----
  HH: { cls: 'fricative', dur: 62, f1: 540, f2: 1500, f3: 2500, b1: 180, b2: 220, b3: 280, av: 0.0, ah: 0.72, af: 0.0, ab: 0.0, voiced: false, transMs: 24 },
  S:  { cls: 'fricative', dur: 100, f1: 320, f2: 1750, f3: 2600, b1: 200, b2: 220, b3: 260, av: 0.0, ah: 0.0, af: 0.90, ab: 0.09, voiced: false, locusF2: 1780, locusF3: 2600, p1: [4400, 620, 0.38], p2: [6100, 820, 0.92], p3: [7800, 1100, 0.52], transMs: 18 },
  Z:  { cls: 'fricative', dur: 88, f1: 280, f2: 1750, f3: 2580, b1: 130, b2: 200, b3: 240, av: 0.40, ah: 0.0, af: 0.72, ab: 0.07, voiced: true, locusF2: 1780, locusF3: 2600, p1: [4200, 650, 0.34], p2: [5900, 850, 0.86], p3: [7600, 1100, 0.48], transMs: 18 },
  SH: { cls: 'fricative', dur: 102, f1: 320, f2: 1950, f3: 2480, b1: 200, b2: 220, b3: 260, av: 0.0, ah: 0.0, af: 0.86, ab: 0.04, voiced: false, locusF2: 2000, locusF3: 2500, p1: [2450, 420, 0.80], p2: [3350, 560, 0.76], p3: [4900, 900, 0.28], transMs: 20 },
  ZH: { cls: 'fricative', dur: 82, f1: 290, f2: 1950, f3: 2480, b1: 130, b2: 200, b3: 240, av: 0.44, ah: 0.0, af: 0.62, ab: 0.03, voiced: true, locusF2: 2000, locusF3: 2500, p1: [2400, 430, 0.72], p2: [3300, 580, 0.68], p3: [4800, 900, 0.22], transMs: 20 },
  F:  { cls: 'fricative', dur: 88, f1: 340, f2: 1180, f3: 2400, b1: 200, b2: 240, b3: 280, av: 0.0, ah: 0.08, af: 0.44, ab: 0.22, voiced: false, locusF2: 1050, locusF3: 2300, p1: [1600, 750, 0.28], p2: [4100, 1200, 0.36], p3: [6800, 1500, 0.34], transMs: 20 },
  V:  { cls: 'fricative', dur: 70, f1: 290, f2: 1180, f3: 2380, b1: 130, b2: 210, b3: 250, av: 0.56, ah: 0.04, af: 0.30, ab: 0.14, voiced: true, locusF2: 1050, locusF3: 2300, p1: [1500, 720, 0.24], p2: [3900, 1100, 0.30], p3: [6500, 1400, 0.24], transMs: 20 },
  TH: { cls: 'fricative', dur: 86, f1: 340, f2: 1580, f3: 2550, b1: 200, b2: 240, b3: 280, av: 0.0, ah: 0.08, af: 0.40, ab: 0.22, voiced: false, locusF2: 1620, locusF3: 2550, p1: [1700, 800, 0.24], p2: [4600, 1300, 0.30], p3: [7200, 1500, 0.36], transMs: 20 },
  DH: { cls: 'fricative', dur: 58, f1: 300, f2: 1580, f3: 2520, b1: 120, b2: 190, b3: 240, av: 0.62, ah: 0.02, af: 0.26, ab: 0.12, voiced: true, locusF2: 1620, locusF3: 2520, p1: [1650, 750, 0.22], p2: [4300, 1200, 0.26], p3: [6900, 1400, 0.24], transMs: 20 },

  // ---- Stops (closure + burst + VOT) & alveolar flap ----
  DX: { cls: 'stop', dur: 30, f1: 240, f2: 1800, f3: 2600, b1: 120, b2: 165, b3: 220, av: 0.62, ah: 0.0, af: 0.24, ab: 0.04, voiced: true, flap: true, closureMs: 18, burstMs: 10, votMs: 0, locusF2: 1800, locusF3: 2600, p1: [2400, 700, 0.28], p2: [3500, 850, 0.36], p3: [5200, 1200, 0.16], transMs: 22 },
  P: { cls: 'stop', dur: 95, f1: 220, f2: 800,  f3: 2150, b1: 120, b2: 160, b3: 220, av: 0, ah: 0.55, af: 0.72, ab: 0.32, voiced: false, closureMs: 52, burstMs: 13, votMs: 36, locusF2: 750,  locusF3: 2150, p1: [850, 420, 0.58],  p2: [1750, 680, 0.34], p3: [3400, 1100, 0.16], transMs: 34 },
  B: { cls: 'stop', dur: 74, f1: 190, f2: 800,  f3: 2150, b1: 110, b2: 150, b3: 210, av: 0.34, ah: 0.0, af: 0.58, ab: 0.24, voiced: true, closureMs: 46, burstMs: 12, votMs: 10, locusF2: 760,  locusF3: 2150, p1: [820, 420, 0.56],  p2: [1650, 640, 0.32], p3: [3200, 1100, 0.14], transMs: 34 },
  T: { cls: 'stop', dur: 92, f1: 240, f2: 1800, f3: 2620, b1: 120, b2: 160, b3: 220, av: 0, ah: 0.58, af: 0.86, ab: 0.12, voiced: false, closureMs: 46, burstMs: 14, votMs: 38, locusF2: 1800, locusF3: 2620, p1: [2800, 650, 0.42], p2: [3900, 760, 0.82], p3: [5800, 1100, 0.52], transMs: 34 },
  D: { cls: 'stop', dur: 72, f1: 200, f2: 1800, f3: 2620, b1: 110, b2: 150, b3: 210, av: 0.36, ah: 0.0, af: 0.68, ab: 0.10, voiced: true, closureMs: 42, burstMs: 13, votMs: 12, locusF2: 1800, locusF3: 2620, p1: [2600, 620, 0.40], p2: [3650, 760, 0.76], p3: [5400, 1100, 0.42], transMs: 34 },
  K: { cls: 'stop', dur: 102, f1: 250, f2: 1700, f3: 2250, b1: 120, b2: 150, b3: 210, av: 0, ah: 0.60, af: 0.86, ab: 0.16, voiced: false, closureMs: 50, burstMs: 17, votMs: 42, locusF2: 1650, locusF3: 2200, velar: true, p1: [1650, 400, 0.78], p2: [2450, 560, 0.66], p3: [4000, 950, 0.28], transMs: 36 },
  G: { cls: 'stop', dur: 82, f1: 200, f2: 1700, f3: 2250, b1: 110, b2: 145, b3: 200, av: 0.34, ah: 0.0, af: 0.72, ab: 0.14, voiced: true, closureMs: 42, burstMs: 16, votMs: 14, locusF2: 1650, locusF3: 2200, velar: true, p1: [1600, 380, 0.78], p2: [2350, 540, 0.64], p3: [3900, 950, 0.26], transMs: 36 },

  // ---- Affricates (closure + fricative release) ----
  CH: { cls: 'affricate', dur: 116, f1: 290, f2: 1960, f3: 2500, b1: 160, b2: 200, b3: 240, av: 0, ah: 0.10, af: 0.88, ab: 0.06, voiced: false, closureMs: 42, burstMs: 68, votMs: 8, locusF2: 2000, locusF3: 2500, p1: [2500, 440, 0.84], p2: [3500, 620, 0.76], p3: [5200, 950, 0.30], transMs: 26 },
  JH: { cls: 'affricate', dur: 98,  f1: 260, f2: 1960, f3: 2500, b1: 120, b2: 185, b3: 230, av: 0.38, ah: 0.04, af: 0.68, ab: 0.04, voiced: true, closureMs: 36, burstMs: 56, votMs: 8, locusF2: 2000, locusF3: 2500, p1: [2420, 460, 0.76], p2: [3400, 620, 0.66], p3: [5000, 950, 0.24], transMs: 26 },

  // ---- Pauses & vowel-to-vowel glottal link ----
  GLOT:  { cls: 'pause', dur: 16,  f1: 450, f2: 1350, f3: 2450, b1: 140, b2: 190, b3: 230, av: 0.12, ah: 0.06, af: 0, ab: 0 },
  PAU_S: { cls: 'pause', dur: 18,  f1: 450, f2: 1350, f3: 2450, b1: 120, b2: 180, b3: 220, av: 0, ah: 0, af: 0, ab: 0 },
  PAU_C: { cls: 'pause', dur: 145, f1: 450, f2: 1350, f3: 2450, b1: 120, b2: 180, b3: 220, av: 0, ah: 0, af: 0, ab: 0 },
  PAU_P: { cls: 'pause', dur: 250, f1: 450, f2: 1350, f3: 2450, b1: 120, b2: 180, b3: 220, av: 0, ah: 0, af: 0, ab: 0 },
  PAU_E: { cls: 'pause', dur: 340, f1: 450, f2: 1350, f3: 2450, b1: 120, b2: 180, b3: 220, av: 0, ah: 0, af: 0, ab: 0 },
};

/** Is a phoneme a vowel or diphthong (syllable nucleus)? */
export const isVowel = (sym: string) => {
  const t = PHONEMES[sym];
  return t?.cls === 'vowel' || t?.cls === 'diphthong';
};
