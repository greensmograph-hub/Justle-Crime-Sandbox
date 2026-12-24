import type { PhonemeToken, PunctKind, UtteranceTokens } from './g2p';
import { PHONEMES, isVowel } from './phonemes';
import type { Voice } from './voice';

/**
 * Delivery layer: connected speech (no staccato inter-word gaps), American English
 * alveolar flapping (DX), polysyllabic shortening, cluster compression, unreleased
 * coda stops, word-final Z devoicing tail, consonantal microprosody, late-vowel
 * pitch-accent alignment, punctuation pauses, and moods.
 */

export type Mood = 'calm' | 'angry' | 'scared' | 'drunk' | 'tired';

export interface MoodParams {
  speed: number;
  pitch: number;
  range: number;
  gain: number;
  rough: number;
  breath: number;
  jitter: number;
  /** 0..1: widens formant transitions and softens consonant bursts (slurred speech). */
  slur: number;
  /** 0..1: slow wandering pitch drift amplitude for drunk speech. */
  wobble: number;
  /** 0..1: spectral tilt modifier (+ brighter/tense, - softer/breathy). */
  bright: number;
}

export const MOODS: Record<Mood, MoodParams> = {
  calm:   { speed: 1.00, pitch: 1.00, range: 1.00, gain: 1.00, rough: 0.00, breath: 0.00, jitter: 0.00, slur: 0.00, wobble: 0.00, bright: 0.00 },
  angry:  { speed: 1.12, pitch: 1.08, range: 1.45, gain: 1.22, rough: 0.25, breath: 0.00, jitter: 0.14, slur: 0.00, wobble: 0.00, bright: 0.35 },
  scared: { speed: 1.20, pitch: 1.16, range: 1.35, gain: 1.06, rough: 0.08, breath: 0.25, jitter: 0.26, slur: 0.00, wobble: 0.08, bright: 0.10 },
  drunk:  { speed: 0.78, pitch: 0.94, range: 0.85, gain: 0.95, rough: 0.14, breath: 0.16, jitter: 0.18, slur: 0.65, wobble: 0.12, bright: -0.22 },
  tired:  { speed: 0.84, pitch: 0.90, range: 0.55, gain: 0.82, rough: 0.08, breath: 0.22, jitter: 0.06, slur: 0.18, wobble: 0.00, bright: -0.28 },
};

export interface TimedPhone {
  sym: string;
  stress: number;
  durMs: number;
  /** Target pitch (Hz) at start, middle, and end of this phoneme. */
  f0Start: number;
  f0Mid: number;
  f0End: number;
  /** Amplitude multiplier for stress/loudness/mood. */
  amp: number;
  /** Context vowel F2/F3 (Hz) for velar stop coarticulation. */
  nextF2: number;
  nextF3: number;
  /** Is this phone preceded/followed by a vowel? */
  afterVowel: boolean;
  beforeVowel: boolean;
  /** True when a stop precedes another stop/affricate and should release softly. */
  unreleased?: boolean;
  /** True for word-final / phrase-final Z (adds natural crisp devoiced tail). */
  finalDevoice?: boolean;
  /** Consonantal microprosody onset multiplier (+0.08 after voiceless obstruent, -0.04 after voiced stop). */
  onsetF0?: number;
  /** True on the final syllable of a statement (gentle breathy softening & taper). */
  phraseEndFade?: boolean;
  /** True right after a pause or utterance start (soft glottal attack). */
  afterPause?: boolean;
}

const isMajorPause = (sym: string) => sym === 'PAU_C' || sym === 'PAU_P' || sym === 'PAU_E';
const isVoicedObstruent = (sym: string) => {
  const t = PHONEMES[sym];
  return !!t && t.voiced && (t.cls === 'stop' || t.cls === 'fricative' || t.cls === 'affricate');
};
const isVoicelessObstruent = (sym: string) => {
  const t = PHONEMES[sym];
  return !!t && !t.voiced && (t.cls === 'stop' || t.cls === 'fricative' || t.cls === 'affricate');
};
const isStopLike = (sym: string) => {
  const t = PHONEMES[sym];
  return !!t && (t.cls === 'stop' || t.cls === 'affricate');
};
const isConsonant = (sym: string) => !isVowel(sym) && !sym.startsWith('PAU_') && sym !== 'GLOT';

/** Build timed phoneme schedule with connected speech, flapping, stress, rhythm, and F0 contour. */
export function planProsody(ut: UtteranceTokens, voice: Voice, mood: Mood): TimedPhone[] {
  const mp = MOODS[mood];
  const rate = Math.max(0.55, Math.min(1.6, voice.speed * mp.speed));
  const baseF0 = Math.max(78, Math.min(275, voice.pitch * mp.pitch));
  const span = voice.expressive * mp.range;
  const rawToks = ut.tokens;
  if (!rawToks.length) return [];

  // 1. Build connected stream: strip PAU_S between words inside a clause!
  //    Only insert a tiny GLOT dip when two vowels meet across a word boundary (e.g. "too early").
  const toks: PhonemeToken[] = [];
  for (let i = 0; i < rawToks.length; i++) {
    const t = rawToks[i];
    if (t.sym === 'PAU_S') {
      const prev = toks[toks.length - 1];
      const next = rawToks[i + 1];
      if (prev && next && isVowel(prev.sym) && isVowel(next.sym) && next.stress === 1) {
        toks.push({ sym: 'GLOT', stress: -1, word: t.word, func: false });
      }
      continue;
    }
    toks.push({ ...t });
  }

  // 2. American English alveolar flapping (T / D -> DX) between vowels (or R + vowel)
  //    when the following vowel is unstressed (e.g. "forty", "city", "somebody", "get over", "out of", "what are").
  for (let i = 1; i < toks.length - 1; i++) {
    const t = toks[i];
    if (t.sym !== 'T' && t.sym !== 'D') continue;
    const prev = toks[i - 1], next = toks[i + 1];
    const prevOk = isVowel(prev.sym) || prev.sym === 'R';
    const nextOk = isVowel(next.sym) && next.stress === 0;
    if (prevOk && nextOk && !(t.word === next.word && i > 0 && toks[i - 1].word !== t.word)) {
      t.sym = 'DX';
    }
  }

  // Count vowels per word for polysyllabic shortening
  const wordVowels = new Map<number, number>();
  for (const t of toks) {
    if (isVowel(t.sym)) wordVowels.set(t.word, (wordVowels.get(t.word) ?? 0) + 1);
  }

  // Split tokens into intonation phrases separated by major pauses (PAU_C / PAU_P / PAU_E)
  const phraseEnds: number[] = [];
  for (let i = 0; i < toks.length; i++) {
    if (isMajorPause(toks[i].sym)) phraseEnds.push(i);
  }
  const lastSpokenIdx = (() => {
    for (let i = toks.length - 1; i >= 0; i--) {
      if (!toks[i].sym.startsWith('PAU_') && toks[i].sym !== 'GLOT') return i;
    }
    return -1;
  })();
  if (lastSpokenIdx < 0) return [];

  // Identify the last primary-stressed vowel in each clause for nuclear tone
  const lastStressedByPos = new Map<number, number>();
  let clauseStart = 0;
  const markNuclear = (from: number, to: number) => {
    let best = -1;
    for (let i = to; i >= from; i--) {
      if (isVowel(toks[i].sym) && toks[i].stress === 1 && !toks[i].func) { best = i; break; }
    }
    if (best < 0) {
      for (let i = to; i >= from; i--) {
        if (isVowel(toks[i].sym)) { best = i; break; }
      }
    }
    if (best >= 0) lastStressedByPos.set(best, to);
  };
  for (const pe of phraseEnds) { markNuclear(clauseStart, pe - 1); clauseStart = pe + 1; }
  if (clauseStart <= lastSpokenIdx) markNuclear(clauseStart, lastSpokenIdx);

  const spokenTotal = Math.max(1, lastSpokenIdx + 1);
  const out: TimedPhone[] = [];
  let phraseKind: PunctKind = ut.kind;

  // Helper to peek neighboring vowel F2/F3 for velar coarticulation
  const neighborVowel = (i: number): [number, number] => {
    for (let j = i + 1; j < toks.length && j <= i + 3; j++) {
      const p = PHONEMES[toks[j].sym];
      if (isVowel(toks[j].sym) && p) return [p.f2, p.f3];
      if (isMajorPause(toks[j].sym)) break;
    }
    for (let j = i - 1; j >= 0 && j >= i - 3; j--) {
      const p = PHONEMES[toks[j].sym];
      if (isVowel(toks[j].sym) && p) return [p.f2, p.f3];
      if (isMajorPause(toks[j].sym)) break;
    }
    return [1650, 2450];
  };

  let runningF0 = baseF0 * (1 + 0.05 * span);
  let sincePause = true;

  for (let i = 0; i < toks.length; i++) {
    const t: PhonemeToken = toks[i];
    const target = PHONEMES[t.sym];
    if (!target) continue;

    let dur = target.dur;
    const isPause = target.cls === 'pause';
    if (isPause) {
      if (t.sym === 'GLOT') {
        out.push({
          sym: 'GLOT', stress: -1, durMs: Math.max(10, dur / Math.sqrt(rate)),
          f0Start: runningF0 * 0.94, f0Mid: runningF0 * 0.92, f0End: runningF0 * 0.96,
          amp: 0.35 * mp.gain, nextF2: 1450, nextF3: 2450, afterVowel: true, beforeVowel: true,
        });
        continue;
      }
      dur = dur / Math.sqrt(rate);
      if (mood === 'scared') dur *= 0.72;
      else if (mood === 'drunk') dur *= 1.35;
      else if (mood === 'tired') dur *= 1.25;
      out.push({
        sym: t.sym, stress: -1, durMs: Math.max(10, dur),
        f0Start: runningF0, f0Mid: runningF0, f0End: runningF0,
        amp: 0, nextF2: 1400, nextF3: 2450, afterVowel: false, beforeVowel: false,
      });
      sincePause = true;
      continue;
    }

    const vowel = isVowel(t.sym);
    const nextTok = toks[i + 1];
    const prevTok = toks[i - 1];
    const nextIsPause = !nextTok || isMajorPause(nextTok.sym);
    const nextNextIsPause = !nextTok || nextIsPause || (!toks[i + 2] || isMajorPause(toks[i + 2].sym));
    const phraseFinal = nextIsPause || nextNextIsPause;
    const wordFinal = nextIsPause || (!!nextTok && nextTok.word !== t.word);
    const syllables = wordVowels.get(t.word) ?? 1;

    if (t.func && !phraseFinal) dur *= 0.74;
    if (vowel) {
      if (t.stress === 1) dur *= 1.20;
      else if (t.stress === 2) dur *= 1.05;
      else if (t.sym === 'AH' && t.stress === 0) dur *= 0.64; // natural reduced schwa
      else dur *= 0.76;
      // Polysyllabic shortening
      if (syllables >= 3) dur *= 0.84;
      else if (syllables === 2) dur *= 0.91;
      if (nextTok && isVoicedObstruent(nextTok.sym)) dur *= 1.12;
      if (phraseFinal) dur *= 1.34;
    } else {
      // Consonant cluster compression so dense clusters flow smoothly
      const inCluster = (!!prevTok && isConsonant(prevTok.sym)) || (!!nextTok && isConsonant(nextTok.sym));
      if (inCluster && t.sym !== 'DX') dur *= 0.85;
      if (phraseFinal && (target.cls === 'fricative' || target.cls === 'nasal' || target.cls === 'liquid')) {
        dur *= 1.24;
      }
    }

    dur = Math.max(t.sym === 'DX' ? 20 : 24, dur / rate);

    // Pitch contour calculation
    const u = i / spokenTotal;
    const decl = 1.05 - 0.16 * u;
    const isNuclear = lastStressedByPos.has(i);
    const nuclearEnd = lastStressedByPos.get(i) ?? i;
    const isFinalTail = i === lastSpokenIdx || (i > 0 && toks.slice(i + 1, lastSpokenIdx + 1).every(q => isMajorPause(q.sym) || !isVowel(q.sym)));

    let endPunct = '';
    for (let j = i; j < toks.length; j++) {
      if (toks[j].punct) { endPunct = toks[j].punct!; break; }
    }
    const isQ = endPunct === '?';
    const isExcl = endPunct === '!';
    const isComma = endPunct === ',';
    phraseKind = isQ ? (ut.kind === 'wh_question' ? 'wh_question' : 'question') : isExcl ? 'exclamation' : 'statement';

    let f0Start = runningF0;
    let f0Mid = baseF0 * decl;
    let f0End = baseF0 * decl;

    if (vowel) {
      const accent = t.stress === 1 && !t.func ? 0.15 * span : t.stress === 2 ? 0.06 * span : 0;
      const exclLift = isExcl ? 0.08 : 0;
      const whLift = phraseKind === 'wh_question' && t.word === 0 ? 0.14 * span : 0;
      const peak = baseF0 * (decl + accent + exclLift + whLift);

      if (isNuclear && isQ && phraseKind === 'question') {
        // Yes/No question: smooth scoop then clear final rise
        f0Start = baseF0 * (decl - 0.05);
        f0Mid = baseF0 * (decl + 0.06 * span);
        f0End = baseF0 * (decl + 0.30 * span);
      } else if (isNuclear && isQ && phraseKind === 'wh_question') {
        f0Start = peak;
        f0Mid = baseF0 * (decl - 0.04 * span);
        f0End = baseF0 * (decl - 0.12 * span);
      } else if (isNuclear && isComma) {
        // Continuation rise at comma
        f0Start = runningF0 * 0.5 + peak * 0.5;
        f0Mid = baseF0 * (decl + 0.04 * span);
        f0End = baseF0 * (decl + 0.15 * span);
      } else if (isNuclear || (isFinalTail && nuclearEnd === i)) {
        // Statement / exclamation falling nuclear tone
        f0Start = runningF0 * 0.4 + peak * 0.6;
        f0Mid = baseF0 * (decl - 0.03 * span);
        f0End = baseF0 * Math.max(0.68, decl - 0.20 * Math.max(0.7, span));
      } else if (isFinalTail && isQ && phraseKind === 'question') {
        f0Start = runningF0;
        f0Mid = Math.min(baseF0 * 1.42, runningF0 * 1.09);
        f0End = Math.min(baseF0 * 1.48, runningF0 * 1.18);
      } else if (t.stress === 1 && !t.func) {
        // Natural late-vowel pitch accent alignment: rise into stressed vowel, carry into next syllable
        f0Start = runningF0 * 0.72 + peak * 0.28;
        f0Mid = peak * 0.96;
        f0End = peak;
      } else {
        // Unstressed syllable smoothly descends from previous pitch accent toward baseline
        f0Start = runningF0 * 0.80 + baseF0 * decl * 0.20;
        f0Mid = runningF0 * 0.45 + baseF0 * decl * 0.55;
        f0End = baseF0 * (decl - 0.02);
      }

      f0Start = Math.max(72, Math.min(310, f0Start));
      f0Mid = Math.max(72, Math.min(310, f0Mid));
      f0End = Math.max(72, Math.min(310, f0End));
      runningF0 = f0End;
    } else {
      f0Start = f0Mid = f0End = runningF0;
    }

    // Consonantal microprosody on vowel onset
    let onsetF0 = 0;
    if (vowel && prevTok) {
      if (isVoicelessObstruent(prevTok.sym)) onsetF0 = 0.085;
      else if (PHONEMES[prevTok.sym]?.cls === 'stop' && PHONEMES[prevTok.sym]?.voiced && prevTok.sym !== 'DX') onsetF0 = -0.04;
    }

    // Loudness scaling (clearer contrast between stressed and unstressed syllables)
    let amp = mp.gain;
    if (isExcl) amp *= 1.12;
    if (t.func && !phraseFinal) amp *= 0.76;
    else if (vowel && t.stress === 1) amp *= 1.12;
    else if (vowel && t.stress === 0) amp *= 0.76;
    const phraseEndFade = phraseFinal && !isQ && !isExcl && !isComma;
    if (phraseEndFade) amp *= 0.88;

    // Unreleased / softer stop before another stop/affricate (e.g. "last night", "can't come")
    const unreleased = target.cls === 'stop' && !target.flap && !!nextTok && isStopLike(nextTok.sym);
    // Word-final / phrase-final Z gets natural slight devoicing tail for crisp plurals ("dollars", "hours")
    const finalDevoice = t.sym === 'Z' && (wordFinal || phraseFinal);

    const [nextF2, nextF3] = neighborVowel(i);
    const afterVowel = !!prevTok && isVowel(prevTok.sym);
    const beforeVowel = !!nextTok && isVowel(nextTok.sym);

    out.push({
      sym: t.sym, stress: t.stress, durMs: dur,
      f0Start, f0Mid, f0End, amp,
      nextF2, nextF3, afterVowel, beforeVowel,
      unreleased, finalDevoice, onsetF0, phraseEndFade, afterPause: sincePause,
    });
    sincePause = false;
  }

  return out;
}
