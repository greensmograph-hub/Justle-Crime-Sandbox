import { textToPhonemes, type UtteranceTokens } from './g2p';
import { PHONEMES, isVowel } from './phonemes';
import { MOODS, planProsody, type Mood, type TimedPhone } from './prosody';
import type { Voice } from './voice';

/**
 * From-scratch Klatt-style cascade/parallel formant synthesizer.
 * - Sample rate: 22050 Hz mono (matches src/audio.ts).
 * - Control rate: 5 ms frames (110 samples/frame) with smooth coarticulation gliding.
 * - Glottal source: Rosenberg asymmetric pulse with jitter, shimmer, breath aspiration, and spectral tilt.
 * - Cascade vocal tract: 5 second-order resonators + optional nasal pole/zero.
 * - Parallel branch: 3 second-order bandpass resonators + bypass for frication and stop bursts.
 * - Also computes a 20 Hz Uint8Array speech envelope for lightweight head/mouth animation.
 */

export const SPEECH_SR = 22050;
export const ENV_HZ = 20;
const FRAME_MS = 5;
const FRAME_SAMPLES = Math.round((SPEECH_SR * FRAME_MS) / 1000); // 110
const TWO_PI = Math.PI * 2;
const MAX_HZ = SPEECH_SR * 0.44; // ~9700 Hz, strictly safe below Nyquist

export interface SynthesisResult {
  pcm: Float32Array<ArrayBuffer>;
  env: Uint8Array<ArrayBuffer>;
  sampleRate: number;
  durationMs: number;
  phonemes: UtteranceTokens;
}

interface Frame {
  f1: number; f2: number; f3: number; f4: number; f5: number;
  b1: number; b2: number; b3: number; b4: number; b5: number;
  f0: number;
  av: number; ah: number; af: number; ab: number;
  nasal: number; fnp: number; fnz: number;
  p1f: number; p1b: number; p1a: number;
  p2f: number; p2b: number; p2a: number;
  p3f: number; p3b: number; p3a: number;
  amp: number;
  tilt: number;
  isStopClosure: boolean;
}

/** Fast deterministic xorshift32 noise generator (-1..1). */
function makeNoise(seed: number) {
  let s = seed | 0 || 0x13579bdf;
  return () => {
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    return (s | 0) / 0x80000000;
  };
}

/** Clamp resonator frequency and bandwidth for guaranteed filter stability. */
const clampHz = (f: number) => (f < 50 ? 50 : f > MAX_HZ ? MAX_HZ : f);
const clampBw = (b: number) => (b < 30 ? 30 : b > 3000 ? 3000 : b);

/** Second-order Klatt digital resonator: y[n] = a*x[n] + b*y[n-1] + c*y[n-2]. */
class Resonator {
  private a = 1; private b = 0; private c = 0;
  private y1 = 0; private y2 = 0;
  set(hz: number, bw: number) {
    const f = clampHz(hz), w = clampBw(bw);
    const r = Math.exp(-Math.PI * w / SPEECH_SR);
    this.c = -r * r;
    this.b = 2 * r * Math.cos((TWO_PI * f) / SPEECH_SR);
    this.a = 1 - this.b - this.c;
  }
  step(x: number): number {
    const y = this.a * x + this.b * this.y1 + this.c * this.y2;
    this.y2 = this.y1;
    this.y1 = y;
    return y;
  }
  reset() { this.y1 = 0; this.y2 = 0; }
}

/** Second-order parallel bandpass resonator (gain normalized at center frequency). */
class BandResonator {
  private a = 0; private b = 0; private c = 0;
  private y1 = 0; private y2 = 0;
  set(hz: number, bw: number) {
    const f = clampHz(hz), w = clampBw(bw);
    const r = Math.exp(-Math.PI * w / SPEECH_SR);
    this.c = -r * r;
    this.b = 2 * r * Math.cos((TWO_PI * f) / SPEECH_SR);
    this.a = (1 - r) * 1.4;
  }
  step(x: number): number {
    const y = this.a * x + this.b * this.y1 + this.c * this.y2;
    this.y2 = this.y1;
    this.y1 = y;
    return y;
  }
  reset() { this.y1 = 0; this.y2 = 0; }
}

/** Second-order nasal anti-resonator (FIR notch zero). */
class AntiResonator {
  private a = 1; private b = 0; private c = 0;
  private x1 = 0; private x2 = 0;
  set(hz: number, bw: number) {
    const f = clampHz(hz), w = clampBw(bw);
    const r = Math.exp(-Math.PI * w / SPEECH_SR);
    const rc = -r * r;
    const rb = 2 * r * Math.cos((TWO_PI * f) / SPEECH_SR);
    const inv = 1 / Math.max(0.05, 1 - rb - rc);
    this.a = inv;
    this.b = -rb * inv;
    this.c = -rc * inv;
  }
  step(x: number): number {
    const y = this.a * x + this.b * this.x1 + this.c * this.x2;
    this.x2 = this.x1;
    this.x1 = x;
    return y;
  }
  reset() { this.x1 = 0; this.x2 = 0; }
}

/** Compute velar stop locus adjusted by neighboring vowel frontness. */
function velarLocus(nextF2: number, nextF3: number): [number, number] {
  if (nextF2 > 1800) return [Math.min(2550, nextF2 * 1.04), Math.max(2100, nextF3 * 0.94)];
  if (nextF2 < 1200) return [Math.max(1150, nextF2 * 1.18), 2250];
  return [1750, 2280];
}

/** Build the 5 ms frame sequence with stop closures/bursts/VOT and smooth coarticulation gliding. */
function buildFrames(timed: TimedPhone[], voice: Voice, mood: Mood): Frame[] {
  const mp = MOODS[mood];
  const throat = voice.throat;
  const burstScale = 1 - mp.slur * 0.40;
  const frames: Frame[] = [];

  for (let i = 0; i < timed.length; i++) {
    const tp = timed[i];
    const t = PHONEMES[tp.sym];
    if (!t) continue;

    const totalFrames = Math.max(1, Math.round(tp.durMs / FRAME_MS));

    // Default parallel band helpers
    const p1 = t.p1 ?? [1500, 700, 0];
    const p2 = t.p2 ?? [3200, 800, 0];
    const p3 = t.p3 ?? [5800, 1000, 0];

    // Effective formant targets scaled by throat length
    const scaleF = (hz: number) => clampHz(hz * throat);
    const scaleB = (bw: number) => clampBw(bw * (0.9 + 0.1 * throat));

    let baseF2 = t.f2, baseF3 = t.f3;
    if (t.velar) {
      [baseF2, baseF3] = velarLocus(tp.nextF2, tp.nextF3);
    }

    // Reduced schwa shifts toward neutral central tract
    let baseF1 = t.f1;
    if (tp.sym === 'AH' && tp.stress === 0) {
      baseF1 = 500; baseF2 = 1480; baseF3 = 2480;
    }

    const f4 = scaleF(t.f4 ?? 3350);
    const f5 = scaleF(t.f5 ?? 4400);
    const b4 = scaleB(t.b4 ?? 260);
    const b5 = scaleB(t.b5 ?? 360);

    // Stop / affricate sub-phase framing: closure -> burst -> VOT aspiration
    if (t.cls === 'stop' || t.cls === 'affricate') {
      const cF = Math.max(2, Math.round(((t.closureMs ?? 45) / (t.dur || 95)) * totalFrames));
      const bF = Math.max(1, Math.round(((t.burstMs ?? 12) / (t.dur || 95)) * totalFrames));
      const vF = Math.max(0, totalFrames - cF - bF);
      const isAff = t.cls === 'affricate';
      const [lf2, lf3] = t.velar ? velarLocus(tp.nextF2, tp.nextF3) : [t.locusF2 ?? baseF2, t.locusF3 ?? baseF3];

      // Voiceless stops at the end of a word soften slightly
      const finalWeak = !tp.beforeVowel ? 0.78 : 1.0;

      for (let k = 0; k < totalFrames; k++) {
        const u = totalFrames > 1 ? k / (totalFrames - 1) : 0;
        const f0 = u < 0.5 ? tp.f0Start + (tp.f0Mid - tp.f0Start) * (u * 2) : tp.f0Mid + (tp.f0End - tp.f0Mid) * ((u - 0.5) * 2);

        if (k < cF) {
          // Closure: silence for voiceless, low murmur for voiced
          frames.push({
            f1: scaleF(190), f2: scaleF(lf2), f3: scaleF(lf3), f4, f5,
            b1: 110, b2: 150, b3: 210, b4, b5,
            f0,
            av: t.voiced ? 0.34 : 0,
            ah: 0, af: 0, ab: 0,
            nasal: 0, fnp: 280, fnz: 900,
            p1f: scaleF(p1[0]), p1b: p1[1], p1a: 0,
            p2f: scaleF(p2[0]), p2b: p2[1], p2a: 0,
            p3f: scaleF(p3[0]), p3b: p3[1], p3a: 0,
            amp: tp.amp,
            tilt: 0.4,
            isStopClosure: true,
          });
        } else if (k < cF + bF) {
          // Burst / affricate frication release
          const bk = (k - cF) / Math.max(1, bF);
          const envB = isAff ? Math.sin(Math.min(1, bk * 1.15) * Math.PI * 0.85) : Math.exp(-bk * 2.1);
          const fGain = t.af * (0.45 + 0.55 * envB) * burstScale * finalWeak;
          frames.push({
            f1: scaleF(t.f1), f2: scaleF(lf2), f3: scaleF(lf3), f4, f5,
            b1: scaleB(t.b1), b2: scaleB(t.b2), b3: scaleB(t.b3), b4, b5,
            f0,
            av: t.voiced ? (isAff ? 0.36 : 0.25) : 0,
            ah: t.voiced ? 0 : (isAff ? 0.14 : 0.24) * envB,
            af: fGain,
            ab: t.ab * envB * burstScale * finalWeak,
            nasal: 0, fnp: 280, fnz: 900,
            p1f: scaleF(p1[0]), p1b: p1[1], p1a: p1[2] * fGain,
            p2f: scaleF(p2[0]), p2b: p2[1], p2a: p2[2] * fGain,
            p3f: scaleF(p3[0]), p3b: p3[1], p3a: p3[2] * fGain,
            amp: tp.amp,
            tilt: 0.2,
            isStopClosure: false,
          });
        } else {
          // VOT / aspiration transition into following vowel
          const vk = (k - cF - bF) / Math.max(1, vF);
          frames.push({
            f1: scaleF(baseF1 + (t.voiced ? 80 : 120) * vk),
            f2: scaleF(lf2 + (tp.nextF2 - lf2) * vk * 0.65),
            f3: scaleF(lf3 + (tp.nextF3 - lf3) * vk * 0.55),
            f4, f5,
            b1: scaleB(150), b2: scaleB(180), b3: scaleB(220), b4, b5,
            f0,
            av: t.voiced ? 0.45 + 0.45 * vk : 0.12 * vk,
            ah: t.voiced ? 0.06 * (1 - vk) : t.ah * (1 - 0.55 * vk) * finalWeak,
            af: t.af * 0.12 * (1 - vk),
            ab: 0,
            nasal: 0, fnp: 280, fnz: 900,
            p1f: scaleF(p1[0]), p1b: p1[1], p1a: p1[2] * 0.1 * (1 - vk),
            p2f: scaleF(p2[0]), p2b: p2[1], p2a: p2[2] * 0.1 * (1 - vk),
            p3f: scaleF(p3[0]), p3b: p3[1], p3a: p3[2] * 0.1 * (1 - vk),
            amp: tp.amp,
            tilt: 0.25,
            isStopClosure: false,
          });
        }
      }
      continue;
    }

    // Standard vowel, diphthong, glide, liquid, nasal, fricative, or pause
    for (let k = 0; k < totalFrames; k++) {
      const u = totalFrames > 1 ? k / (totalFrames - 1) : 0;
      let f1 = baseF1, f2 = baseF2, f3 = baseF3;

      if (t.cls === 'diphthong' && t.f1End !== undefined && t.f2End !== undefined && t.f3End !== undefined) {
        // Hold start briefly, glide smoothly across the middle 65%, settle near end
        const g = Math.max(0, Math.min(1, (u - 0.16) / 0.66));
        const s = 0.5 - 0.5 * Math.cos(Math.PI * g);
        f1 = baseF1 + (t.f1End - baseF1) * s;
        f2 = baseF2 + (t.f2End - baseF2) * s;
        f3 = baseF3 + (t.f3End - baseF3) * s;
      }

      const f0 = u < 0.5 ? tp.f0Start + (tp.f0Mid - tp.f0Start) * (u * 2) : tp.f0Mid + (tp.f0End - tp.f0Mid) * ((u - 0.5) * 2);

      // Gentle onset/offset envelope for fricatives so they don't click
      let fGain = t.af;
      if (t.cls === 'fricative') {
        const edge = Math.min(1, (k + 0.5) / 2.2, (totalFrames - k - 0.5) / 2.2);
        fGain *= 0.45 + 0.55 * edge;
      }

      // HH adopts the following vowel's formants so aspiration sounds natural
      if (tp.sym === 'HH' && tp.beforeVowel) {
        f2 = tp.nextF2;
        f3 = tp.nextF3;
      }

      frames.push({
        f1: scaleF(f1), f2: scaleF(f2), f3: scaleF(f3), f4, f5,
        b1: scaleB(t.b1), b2: scaleB(t.b2), b3: scaleB(t.b3), b4, b5,
        f0,
        av: t.av,
        ah: t.ah,
        af: fGain,
        ab: t.ab * (t.cls === 'fricative' ? (0.5 + 0.5 * Math.min(1, (k + 0.5) / 2)) : 1),
        nasal: t.nasal ?? 0,
        fnp: scaleF(t.fnp ?? 270),
        fnz: scaleF(t.fnz ?? 1100),
        p1f: scaleF(p1[0]), p1b: p1[1], p1a: p1[2] * fGain,
        p2f: scaleF(p2[0]), p2b: p2[1], p2a: p2[2] * fGain,
        p3f: scaleF(p3[0]), p3b: p3[1], p3a: p3[2] * fGain,
        amp: tp.amp,
        tilt: (t.tilt ?? (isVowel(tp.sym) ? 0.16 : 0.35)),
        isStopClosure: false,
      });
    }
  }

  // Smooth coarticulation gliding across neighboring frames (zero-phase forward/backward filter)
  // This is what makes formant synthesis intelligible!
  const smoothCoeff = Math.min(0.68, 0.34 + mp.slur * 0.28);
  const smoothKeys: ('f1' | 'f2' | 'f3' | 'av' | 'nasal')[] = ['f1', 'f2', 'f3', 'av', 'nasal'];
  for (const key of smoothKeys) {
    const a = key === 'av' ? 0.28 : key === 'nasal' ? 0.35 : smoothCoeff;
    const inv = 1 - a;
    // Forward pass (skip hard jumps across stop closures for av so closures stay crisp!)
    for (let i = 1; i < frames.length; i++) {
      if (key === 'av' && (frames[i].isStopClosure || frames[i - 1].isStopClosure)) continue;
      if (frames[i].amp === 0 || frames[i - 1].amp === 0) continue;
      frames[i][key] = frames[i - 1][key] * a + frames[i][key] * inv;
    }
    // Backward pass
    for (let i = frames.length - 2; i >= 0; i--) {
      if (key === 'av' && (frames[i].isStopClosure || frames[i + 1].isStopClosure)) continue;
      if (frames[i].amp === 0 || frames[i + 1].amp === 0) continue;
      frames[i][key] = frames[i + 1][key] * a + frames[i][key] * inv;
    }
  }

  return frames;
}

/**
 * Rosenberg asymmetric glottal pulse (smooth open phase, sharp closing slope).
 * Returns derivative-like excitation so harmonics roll off naturally like a real voice.
 */
function glottalPulse(phase: number, oq: number): number {
  const cp = oq * 0.72; // peak opening point
  if (phase < cp) {
    const x = phase / cp;
    return 0.5 * (1 - Math.cos(Math.PI * x)) - 0.12;
  }
  if (phase < oq) {
    const x = (phase - cp) / Math.max(0.05, oq - cp);
    return Math.cos(Math.PI * 0.5 * x) - 0.12;
  }
  return -0.12;
}

/** Synthesize a line of text into a 22050 Hz mono PCM buffer and a 20 Hz amplitude envelope. */
export function synthesize(text: string, voice: Voice, mood: Mood = 'calm'): SynthesisResult {
  const ut = textToPhonemes(text);
  const timed = planProsody(ut, voice, mood);
  const frames = buildFrames(timed, voice, mood);

  const totalSamples = Math.max(1, frames.length * FRAME_SAMPLES);
  const pcm: Float32Array<ArrayBuffer> = new Float32Array(totalSamples);
  const envLen = Math.max(1, Math.ceil((totalSamples / SPEECH_SR) * ENV_HZ));
  const env: Uint8Array<ArrayBuffer> = new Uint8Array(envLen);

  if (!frames.length) {
    return { pcm, env, sampleRate: SPEECH_SR, durationMs: 0, phonemes: ut };
  }

  const mp = MOODS[mood];
  const roughness = Math.min(1, voice.roughness + mp.rough);
  const breath = Math.min(1, voice.breath + mp.breath);
  const jitterAmt = 0.004 + roughness * 0.022 + mp.jitter * 0.028;
  const shimmerAmt = 0.02 + roughness * 0.08;
  const oqBase = Math.max(0.46, Math.min(0.72, 0.55 + breath * 0.14 - mp.bright * 0.08));

  // Deterministic seed per text+voice so identical lines sound consistent
  let seed = 0x51a7b3;
  for (let i = 0; i < text.length; i++) seed = (Math.imul(seed, 31) + text.charCodeAt(i)) | 0;
  const rnd = makeNoise(seed);

  // Cascade resonators (F1..F5 + nasal pole/zero)
  const r1 = new Resonator(), r2 = new Resonator(), r3 = new Resonator(), r4 = new Resonator(), r5 = new Resonator();
  const rnp = new Resonator(), rnz = new AntiResonator();
  // Parallel frication/burst resonators
  const pr1 = new BandResonator(), pr2 = new BandResonator(), pr3 = new BandResonator();

  // State for glottal oscillator, spectral tilt, DC blocker, and subtle shimmer/jitter
  let phase = 0;
  let prevGlot = 0;
  let cycleJitter = 1;
  let cycleShimmer = 1;
  let periodCount = 0;
  let tiltY = 0;
  let dcX = 0, dcY = 0;
  let envAcc = 0, envCount = 0, envIdx = 0;
  const envStep = Math.round(SPEECH_SR / ENV_HZ);
  let maxPeak = 1e-5;

  for (let fi = 0; fi < frames.length; fi++) {
    const f = frames[fi];
    const start = fi * FRAME_SAMPLES;

    r1.set(f.f1, f.b1);
    r2.set(f.f2, f.b2);
    r3.set(f.f3, f.b3);
    r4.set(f.f4, f.b4);
    r5.set(f.f5, f.b5);
    if (f.nasal > 0.02) {
      rnp.set(f.fnp, 120);
      rnz.set(f.fnz, 180);
    }
    pr1.set(f.p1f, f.p1b);
    pr2.set(f.p2f, f.p2b);
    pr3.set(f.p3f, f.p3b);

    // 1-pole spectral tilt lowpass (higher cutoff = brighter voice)
    const tiltHz = Math.max(900, Math.min(7200, 3400 + mp.bright * 2200 - breath * 1400 - f.tilt * 600));
    const tiltK = 1 - Math.exp((-TWO_PI * tiltHz) / SPEECH_SR);

    // Wobble for drunk / scared
    const frameTime = (fi * FRAME_MS) / 1000;
    const wobble = mp.wobble > 0 ? 1 + mp.wobble * Math.sin(TWO_PI * 1.8 * frameTime + Math.sin(frameTime * 5.3) * 0.4) : 1;

    for (let s = 0; s < FRAME_SAMPLES; s++) {
      const idx = start + s;
      const n = rnd();

      // Glottal pitch phase step with per-period jitter
      const f0Now = Math.max(68, f.f0 * wobble * cycleJitter);
      phase += f0Now / SPEECH_SR;
      if (phase >= 1) {
        phase -= 1;
        periodCount++;
        cycleJitter = 1 + n * jitterAmt;
        // Mild diplophonia / subharmonic roughness for gritty adult voices
        const sub = roughness > 0.25 && (periodCount & 1) ? 1 - (roughness - 0.25) * 0.16 : 1;
        cycleShimmer = (1 + rnd() * shimmerAmt) * sub;
      }

      // Differentiated Rosenberg glottal excitation
      const rawGlot = glottalPulse(phase, oqBase);
      const dGlot = (rawGlot - prevGlot) * 2.8;
      prevGlot = rawGlot;
      // Blend warm low-frequency glottal body + smooth differentiated closing impulse
      let voiced = (dGlot * 0.72 + rawGlot * 0.30) * cycleShimmer;
      tiltY += (voiced - tiltY) * tiltK;
      voiced = tiltY * f.av;

      // Breath aspiration (fused subtly with glottal open phase)
      const aspAmt = f.ah + (f.av > 0.15 ? breath * 0.24 * f.av : 0);
      const asp = n * aspAmt * (0.65 + 0.35 * Math.sin(Math.PI * Math.min(1, phase / oqBase)));

      // Cascade vocal tract
      let cas = voiced + asp;
      if (f.nasal > 0.02) {
        const nasalSig = rnp.step(rnz.step(cas));
        cas = cas * (1 - f.nasal * 0.72) + nasalSig * (f.nasal * 0.95);
      }
      cas = r5.step(r4.step(r3.step(r2.step(r1.step(cas)))));

      // Parallel frication & stop burst branch
      let par = 0;
      if (f.af > 0.004 || f.ab > 0.004) {
        par = (pr1.step(n) * f.p1a + pr2.step(n) * f.p2a + pr3.step(n) * f.p3a + n * f.ab * 0.18) * 1.15;
      }

      // Mix & DC block (~55 Hz 1-pole highpass)
      const raw = (cas * 0.58 + par * 0.96) * f.amp;
      dcY = raw - dcX + 0.985 * dcY;
      dcX = raw;

      const sample = Math.tanh(dcY * 0.95);
      pcm[idx] = sample;
      const absS = sample < 0 ? -sample : sample;
      if (absS > maxPeak) maxPeak = absS;

      // Accumulate 20 Hz RMS envelope in the same pass
      envAcc += sample * sample;
      envCount++;
      if (envCount >= envStep) {
        if (envIdx < envLen) {
          env[envIdx++] = Math.min(255, Math.round(Math.sqrt(envAcc / envCount) * 520));
        }
        envAcc = 0;
        envCount = 0;
      }
    }
  }

  // Flush final envelope bucket
  if (envCount > 0 && envIdx < envLen) {
    env[envIdx] = Math.min(255, Math.round(Math.sqrt(envAcc / envCount) * 520));
  }

  // Peak normalize to ~0.88 and apply gentle 8 ms fade-in/out to prevent clicks
  const gain = maxPeak > 0.02 ? 0.88 / maxPeak : 1;
  const fadeN = Math.min(totalSamples >> 2, Math.round(SPEECH_SR * 0.008));
  for (let i = 0; i < totalSamples; i++) {
    let g = gain;
    if (i < fadeN) g *= i / fadeN;
    else if (i >= totalSamples - fadeN) g *= (totalSamples - 1 - i) / fadeN;
    pcm[i] *= g;
  }

  // Re-normalize envelope peak relative to normalized PCM
  const envScale = Math.min(4, gain);
  for (let i = 0; i < envLen; i++) {
    env[i] = Math.min(255, Math.round(env[i] * envScale));
  }

  return {
    pcm,
    env,
    sampleRate: SPEECH_SR,
    durationMs: (totalSamples / SPEECH_SR) * 1000,
    phonemes: ut,
  };
}
