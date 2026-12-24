import type { PhonemeToken, PunctKind, UtteranceTokens } from './g2p';
import { PHONEMES, isVowel } from './phonemes';
import type { Voice } from './voice';

/**
 * Delivery layer: stress timing, phrase-final lengthening, punctuation pauses,
 * intonation contours (statement fall, yes/no question rise, wh-question fall),
 * and emotional/physical moods supported by the game.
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
}

const isVoicedObstruent = (sym: string) => {
  const t = PHONEMES[sym];
  return !!t && t.voiced && (t.cls === 'stop' || t.cls === 'fricative' || t.cls === 'affricate');
};

/** Build timed phoneme schedule with stress, rhythm, pauses, and F0 contour. */
export function planProsody(ut: UtteranceTokens, voice: Voice, mood: Mood): TimedPhone[] {
  const mp = MOODS[mood];
  const rate = Math.max(0.55, Math.min(1.6, voice.speed * mp.speed));
  const baseF0 = Math.max(78, Math.min(275, voice.pitch * mp.pitch));
  const span = voice.expressive * mp.range;
  const toks = ut.tokens;
  if (!toks.length) return [];

  // Split tokens into intonation phrases separated by major pauses (PAU_C / PAU_P / PAU_E)
  const phraseEnds: number[] = [];
  for (let i = 0; i < toks.length; i++) {
    const s = toks[i].sym;
    if (s === 'PAU_C' || s === 'PAU_P' || s === 'PAU_E') phraseEnds.push(i);
  }
  const lastSpokenIdx = (() => {
    for (let i = toks.length - 1; i >= 0; i--) if (!toks[i].sym.startsWith('PAU_')) return i;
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

  // Determine total spoken count for declination
  const spokenTotal = Math.max(1, lastSpokenIdx + 1);

  const out: TimedPhone[] = [];
  let phraseKind: PunctKind = ut.kind;

  // Helper to peek neighboring vowel F2/F3 for velar coarticulation
  const neighborVowel = (i: number): [number, number] => {
    for (let j = i + 1; j < toks.length && j <= i + 3; j++) {
      const p = PHONEMES[toks[j].sym];
      if (isVowel(toks[j].sym) && p) return [p.f2, p.f3];
      if (toks[j].sym.startsWith('PAU_') && toks[j].sym !== 'PAU_S') break;
    }
    for (let j = i - 1; j >= 0 && j >= i - 3; j--) {
      const p = PHONEMES[toks[j].sym];
      if (isVowel(toks[j].sym) && p) return [p.f2, p.f3];
      if (toks[j].sym.startsWith('PAU_') && toks[j].sym !== 'PAU_S') break;
    }
    return [1650, 2450];
  };

  let runningF0 = baseF0 * (1 + 0.06 * span);

  for (let i = 0; i < toks.length; i++) {
    const t: PhonemeToken = toks[i];
    const target = PHONEMES[t.sym];
    if (!target) continue;

    // Duration calculation
    let dur = target.dur;
    const isPause = target.cls === 'pause';
    if (isPause) {
      // Scale pauses inversely with speaking rate, slightly less aggressively
      dur = dur / Math.sqrt(rate);
      if (mood === 'scared') dur *= 0.72;
      else if (mood === 'drunk') dur *= 1.35;
      else if (mood === 'tired') dur *= 1.25;
      out.push({
        sym: t.sym, stress: -1, durMs: Math.max(10, dur),
        f0Start: runningF0, f0Mid: runningF0, f0End: runningF0,
        amp: 0, nextF2: 1400, nextF3: 2450, afterVowel: false, beforeVowel: false,
      });
      continue;
    }

    const vowel = isVowel(t.sym);
    const nextTok = toks[i + 1];
    const prevTok = toks[i - 1];
    const nextIsPause = !nextTok || nextTok.sym === 'PAU_C' || nextTok.sym === 'PAU_P' || nextTok.sym === 'PAU_E';
    const nextNextIsPause = !nextTok || nextIsPause || (nextTok.sym !== 'PAU_S' && (!toks[i + 2] || toks[i + 2].sym.startsWith('PAU_') && toks[i + 2].sym !== 'PAU_S'));
    const phraseFinal = nextIsPause || nextNextIsPause;

    if (t.func && !phraseFinal) dur *= 0.76;
    if (vowel) {
      if (t.stress === 1) dur *= 1.22;
      else if (t.stress === 2) dur *= 1.08;
      else if (t.sym === 'AH' && t.stress === 0) dur *= 0.68; // reduced schwa
      else dur *= 0.80;
      if (nextTok && isVoicedObstruent(nextTok.sym)) dur *= 1.12;
      if (phraseFinal) dur *= 1.36;
    } else if (phraseFinal && (target.cls === 'fricative' || target.cls === 'nasal' || target.cls === 'liquid')) {
      dur *= 1.22;
    }

    dur = Math.max(24, dur / rate);

    // Pitch contour calculation
    const u = i / spokenTotal; // 0..1 position across utterance
    const decl = 1.05 - 0.16 * u; // gentle declination from start to end
    const isNuclear = lastStressedByPos.has(i);
    const nuclearEnd = lastStressedByPos.get(i) ?? i;
    const isFinalTail = i === lastSpokenIdx || (i > 0 && toks.slice(i + 1, lastSpokenIdx + 1).every(q => q.sym.startsWith('PAU_') || !isVowel(q.sym)));

    // Find which phrase punctuation governs this token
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
      const accent = t.stress === 1 && !t.func ? 0.14 * span : t.stress === 2 ? 0.06 * span : 0;
      const exclLift = isExcl ? 0.08 : 0;
      const whLift = phraseKind === 'wh_question' && t.word === 0 ? 0.14 * span : 0;
      const peak = baseF0 * (decl + accent + exclLift + whLift);

      if (isNuclear && isQ && phraseKind === 'question') {
        // Yes/No question: clear final rise
        f0Start = baseF0 * (decl - 0.04);
        f0Mid = baseF0 * (decl + 0.08 * span);
        f0End = baseF0 * (decl + 0.30 * span);
      } else if (isNuclear && isQ && phraseKind === 'wh_question') {
        // Wh-question: gentle dip then slight fall-rise or fall
        f0Start = peak;
        f0Mid = baseF0 * (decl - 0.05 * span);
        f0End = baseF0 * (decl - 0.12 * span);
      } else if (isNuclear && isComma) {
        // Continuation rise at comma
        f0Start = peak;
        f0Mid = baseF0 * (decl + 0.04 * span);
        f0End = baseF0 * (decl + 0.14 * span);
      } else if (isNuclear || (isFinalTail && nuclearEnd === i)) {
        // Statement / exclamation falling nuclear tone
        f0Start = peak;
        f0Mid = baseF0 * (decl - 0.04 * span);
        f0End = baseF0 * Math.max(0.70, decl - 0.18 * Math.max(0.7, span));
      } else if (isFinalTail && isQ && phraseKind === 'question') {
        f0Start = runningF0;
        f0Mid = Math.min(baseF0 * 1.42, runningF0 * 1.08);
        f0End = Math.min(baseF0 * 1.48, runningF0 * 1.16);
      } else {
        f0Start = runningF0 * 0.65 + peak * 0.35;
        f0Mid = peak;
        f0End = baseF0 * (decl + accent * 0.25);
      }

      // Clamp safely into adult perceptual range
      f0Start = Math.max(72, Math.min(310, f0Start));
      f0Mid = Math.max(72, Math.min(310, f0Mid));
      f0End = Math.max(72, Math.min(310, f0End));
      runningF0 = f0End;
    } else {
      f0Start = f0Mid = f0End = runningF0;
    }

    // Loudness scaling
    let amp = mp.gain;
    if (isExcl) amp *= 1.12;
    if (t.func && !phraseFinal) amp *= 0.80;
    else if (vowel && t.stress === 1) amp *= 1.10;
    else if (vowel && t.stress === 0) amp *= 0.82;
    // Slight final fade on statement tail
    if (i === lastSpokenIdx && !isQ && !isExcl) amp *= 0.88;

    const [nextF2, nextF3] = neighborVowel(i);
    const afterVowel = !!prevTok && isVowel(prevTok.sym);
    const beforeVowel = !!nextTok && isVowel(nextTok.sym);

    out.push({
      sym: t.sym, stress: t.stress, durMs: dur,
      f0Start, f0Mid, f0End, amp,
      nextF2, nextF3, afterVowel, beforeVowel,
    });
  }

  return out;
}
