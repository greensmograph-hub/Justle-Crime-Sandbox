import { DICT } from './dict';

/**
 * Zero-dependency English grapheme-to-phoneme (G2P) converter for Justle World.
 * Normalizes text (stripping emojis, expanding money/numbers/units/time), looks up
 * irregular words and morphology in DICT, and falls back to context-sensitive LTS rules.
 */

export const VOWELS = new Set([
  'AA', 'AE', 'AH', 'AO', 'AW', 'AY', 'EH', 'ER', 'EY', 'IH', 'IY', 'OW', 'OY', 'UH', 'UW',
]);
export const CONSONANTS = new Set([
  'P', 'B', 'T', 'D', 'K', 'G', 'CH', 'JH',
  'F', 'V', 'TH', 'DH', 'S', 'Z', 'SH', 'ZH', 'HH',
  'M', 'N', 'NG', 'L', 'R', 'W', 'Y',
]);
export type PauseKind = 'PAU_S' | 'PAU_C' | 'PAU_P' | 'PAU_E';
export type PunctKind = 'statement' | 'question' | 'wh_question' | 'exclamation';

export interface PhonemeToken {
  /** Base phoneme symbol without stress (e.g. "IY", "S", "PAU_C"). */
  sym: string;
  /** Vowel stress: 0 = unstressed/schwa, 1 = primary, 2 = secondary. -1 for consonants/pauses. */
  stress: number;
  /** Index of the source word in the utterance. */
  word: number;
  /** True for unstressed function words (the, a, to, of, ...). */
  func: boolean;
  /** Pause punctuation if this token is a pause. */
  punct?: string;
}

export interface UtteranceTokens {
  tokens: PhonemeToken[];
  words: string[];
  kind: PunctKind;
  /** Clean text with emojis removed for display/debug. */
  clean: string;
}

const FUNCTION_WORDS = new Set([
  'the', 'a', 'an', 'to', 'of', 'in', 'on', 'at', 'for', 'with', 'by', 'from',
  'and', 'or', 'but', 'is', 'are', 'was', 'were', 'be', 'am', 'as', 'if', 'so',
  'it', 'that', 'this', 'my', 'your', 'his', 'her', 'our', 'their', 'you', 'we',
  'they', 'them', 'me', 'us', 'do', 'does', 'can', 'will', 'would', 'could',
  'should', 'have', 'has', 'had',
]);

const WH_WORDS = new Set(['who', 'what', 'where', 'when', 'why', 'how', "who's", "what's", "where's", "how's"]);

const ONES = ['', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine',
  'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen'];
const TENS = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'];

function intToWords(n: number): string {
  if (!Number.isFinite(n)) return '';
  n = Math.floor(Math.abs(n));
  if (n === 0) return 'zero';
  if (n < 20) return ONES[n];
  if (n < 100) return TENS[Math.floor(n / 10)] + (n % 10 ? ' ' + ONES[n % 10] : '');
  if (n < 1000) return ONES[Math.floor(n / 100)] + ' hundred' + (n % 100 ? ' ' + intToWords(n % 100) : '');
  if (n < 1_000_000) return intToWords(Math.floor(n / 1000)) + ' thousand' + (n % 1000 ? ' ' + intToWords(n % 1000) : '');
  if (n < 1_000_000_000) return intToWords(Math.floor(n / 1_000_000)) + ' million' + (n % 1_000_000 ? ' ' + intToWords(n % 1_000_000) : '');
  return String(n).split('').map(d => ONES[+d] || 'zero').join(' ');
}

const ORDINAL_MAP: Record<string, string> = {
  '1st': 'first', '2nd': 'second', '3rd': 'third', '4th': 'fourth', '5th': 'fifth',
  '6th': 'sixth', '7th': 'seventh', '8th': 'eighth', '9th': 'ninth', '10th': 'tenth',
  '11th': 'eleventh', '12th': 'twelfth',
};

/** Normalize Justle text: strip emoji/music glyphs, normalize quotes, expand money/numbers/units. */
export function normalizeText(raw: string): string {
  let s = raw
    // Normalize curly quotes and dashes
    .replace(/[\u2018\u2019\u2032]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2013\u2014]/g, ' , ')
    .replace(/\u2026/g, '...')
    // Turn stage actions like *yawn* into plain words
    .replace(/\*([a-zA-Z]+)\*/g, '$1')
    // Expand square meters before stripping non-ASCII symbols
    .replace(/m\u00B2/g, ' square meters ')
    // Strip emojis, variation selectors, ZWJ, musical notes, misc symbols
    .replace(/[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{2300}-\u{23FF}\u{FE00}-\u{FE0F}\u{200D}\u{20E3}]/gu, ' ')
    // Remove outer or decorative quotes/brackets
    .replace(/["()[\]{}]/g, ' ')
    // Middle dot / bullet separators -> brief pause
    .replace(/[\u00B7\u2022]/g, ' , ');

  // Expand currency: $1,250.50 -> one thousand two hundred fifty dollars fifty
  s = s.replace(/\$\s*(\d[\d,]*)(?:\.(\d{1,2}))?/g, (_, intPart: string, dec?: string) => {
    const n = parseInt(intPart.replace(/,/g, ''), 10);
    if (!Number.isFinite(n)) return 'dollars';
    const unit = n === 1 ? 'dollar' : 'dollars';
    if (dec) {
      const c = parseInt(dec.padEnd(2, '0'), 10);
      return c > 0 ? `${intToWords(n)} ${unit} ${intToWords(c)}` : `${intToWords(n)} ${unit}`;
    }
    return `${intToWords(n)} ${unit}`;
  });

  // Percentages: 15% -> fifteen percent
  s = s.replace(/(\d[\d,]*)\s*%/g, (_, num: string) => `${intToWords(parseInt(num.replace(/,/g, ''), 10))} percent`);

  // Times like 5 PM / 7:30 AM / 10am
  s = s.replace(/\b(\d{1,2}):(\d{2})\s*(am|pm|a\.m\.|p\.m\.)?\b/gi, (_, h: string, m: string, ap?: string) => {
    const hw = intToWords(parseInt(h, 10));
    const mn = parseInt(m, 10);
    const mw = mn === 0 ? '' : mn < 10 ? `oh ${intToWords(mn)}` : intToWords(mn);
    const apw = ap ? (ap.toLowerCase().startsWith('a') ? ' a m' : ' p m') : '';
    return `${hw}${mw ? ' ' + mw : ''}${apw}`;
  });
  s = s.replace(/\b(\d{1,2})\s*(am|pm)\b/gi, (_, h: string, ap: string) =>
    `${intToWords(parseInt(h, 10))} ${ap.toLowerCase() === 'am' ? 'a m' : 'p m'}`);

  // Units: 4h -> four hours, 10kW -> ten kilowatts
  s = s.replace(/\b(\d[\d,]*)\s*kW\b/gi, (_, num: string) => `${intToWords(parseInt(num.replace(/,/g, ''), 10))} kilowatts`);
  s = s.replace(/\b(\d+)\s*h\b/g, (_, num: string) => {
    const n = parseInt(num, 10);
    return `${intToWords(n)} ${n === 1 ? 'hour' : 'hours'}`;
  });

  // Ordinals: 1st, 2nd, 3rd, ...
  s = s.replace(/\b(\d+(?:st|nd|rd|th))\b/gi, m => ORDINAL_MAP[m.toLowerCase()] ?? intToWords(parseInt(m, 10)));

  // Standalone numbers (with optional commas)
  s = s.replace(/\b(\d[\d,]*)\b/g, (_, num: string) => intToWords(parseInt(num.replace(/,/g, ''), 10)));

  // Clean whitespace
  return s.replace(/\s+/g, ' ').trim();
}

const isVowelChar = (c: string) => c === 'a' || c === 'e' || c === 'i' || c === 'o' || c === 'u';
const isVoicelessEnd = (last: string) => last === 'P' || last === 'T' || last === 'K' || last === 'F' || last === 'TH';
const isSibilantEnd = (last: string) => last === 'S' || last === 'Z' || last === 'SH' || last === 'ZH' || last === 'CH' || last === 'JH';
const isAlveolarStop = (last: string) => last === 'T' || last === 'D';

function baseOf(tok: string): string {
  const m = /^([A-Z]+)([012]?)$/.exec(tok);
  return m ? m[1] : tok;
}

function parseDict(str: string): string[] {
  return str.split(/\s+/).filter(Boolean);
}

/** Add plural/possessive ending to a phoneme sequence. */
function addS(ph: string[]): string[] {
  if (!ph.length) return ['S'];
  const last = baseOf(ph[ph.length - 1]);
  if (isSibilantEnd(last)) return [...ph, 'IH0', 'Z'];
  if (isVoicelessEnd(last)) return [...ph, 'S'];
  return [...ph, 'Z'];
}

/** Add past-tense -ed ending to a phoneme sequence. */
function addEd(ph: string[]): string[] {
  if (!ph.length) return ['D'];
  const last = baseOf(ph[ph.length - 1]);
  if (isAlveolarStop(last)) return [...ph, 'IH0', 'D'];
  if (isVoicelessEnd(last)) return [...ph, 'T'];
  return [...ph, 'D'];
}

/** Context-sensitive English letter-to-sound rules for out-of-dictionary words. */
function ltsRules(word: string): string[] {
  const out: string[] = [];
  const w = word.toLowerCase().replace(/[^a-z]/g, '');
  if (!w) return out;
  const n = w.length;
  let i = 0;

  // Check if word ends with silent 'e' (single vowel + single consonant + final 'e')
  const hasSilentE = n >= 3 && w[n - 1] === 'e' && !isVowelChar(w[n - 2]) && w[n - 2] !== 'r' && w[n - 2] !== 'w' && w[n - 2] !== 'y';

  while (i < n) {
    const c = w[i];
    const next = w[i + 1] ?? '';
    const next2 = w[i + 2] ?? '';
    const prev = w[i - 1] ?? '';
    const rem = n - i;

    // Leading silent clusters
    if (i === 0 && rem >= 3 && ((c === 'k' && next === 'n') || (c === 'g' && next === 'n') || (c === 'w' && next === 'r'))) {
      i += 1; continue;
    }

    // Suffixes at end of word
    if (rem === 4 && (w.slice(i) === 'tion' || w.slice(i) === 'sion')) {
      out.push(prev === 's' || prev === 'i' || prev === 'n' ? 'SH' : (c === 's' ? 'ZH' : 'SH'), 'AH0', 'N');
      break;
    }
    if (rem === 4 && w.slice(i) === 'ough') {
      out.push('AO', 'F'); break;
    }
    if (rem === 3 && w.slice(i) === 'igh') { out.push('AY'); i += 3; continue; }
    if (rem === 3 && w.slice(i) === 'tch') { out.push('CH'); i += 3; continue; }
    if (rem === 3 && w.slice(i) === 'dge') { out.push('JH'); i += 3; continue; }
    if (rem === 3 && w.slice(i) === 'ing') { out.push('IH', 'NG'); break; }
    if (rem === 3 && w.slice(i) === 'air') { out.push('EH', 'R'); break; }
    if (rem === 3 && w.slice(i) === 'ear') { out.push('IH', 'R'); break; }
    if (rem === 3 && w.slice(i) === 'ore') { out.push('AO', 'R'); break; }
    if (rem === 3 && w.slice(i) === 'all') { out.push('AO', 'L'); break; }
    if (rem === 3 && w.slice(i) === 'alk') { out.push('AO', 'K'); break; }
    if (rem === 2 && w.slice(i) === 'le' && i > 0 && !isVowelChar(prev)) { out.push('AH0', 'L'); break; }
    if (rem === 2 && w.slice(i) === 'mb') { out.push('M'); break; }
    if (rem === 2 && w.slice(i) === 'ed' && n > 3) {
      const last = out.length ? baseOf(out[out.length - 1]) : '';
      if (isAlveolarStop(last)) out.push('IH0', 'D');
      else if (isVoicelessEnd(last)) out.push('T');
      else out.push('D');
      break;
    }
    if (rem === 1 && c === 'e' && n >= 3 && out.some(p => VOWELS.has(baseOf(p)))) {
      // Silent final e
      break;
    }

    // 3-char matches
    const tri = w.slice(i, i + 3);
    if (tri === 'sch') { out.push('S', 'K'); i += 3; continue; }
    if (tri === 'tch') { out.push('CH'); i += 3; continue; }
    if (tri === 'dge') { out.push('JH'); i += 3; continue; }
    if (tri === 'igh') { out.push('AY'); i += 3; continue; }

    // 2-char digraphs
    const di = w.slice(i, i + 2);
    if (di === 'ch') { out.push('CH'); i += 2; continue; }
    if (di === 'sh') { out.push('SH'); i += 2; continue; }
    if (di === 'th') { out.push(i === 0 && (next2 === 'e' || next2 === 'a' || next2 === 'o') && n <= 4 ? 'DH' : 'TH'); i += 2; continue; }
    if (di === 'ph') { out.push('F'); i += 2; continue; }
    if (di === 'wh') { out.push('W'); i += 2; continue; }
    if (di === 'ng') { out.push('NG'); i += 2; continue; }
    if (di === 'nk') { out.push('NG', 'K'); i += 2; continue; }
    if (di === 'ck') { out.push('K'); i += 2; continue; }
    if (di === 'qu') { out.push('K', 'W'); i += 2; continue; }
    if (di === 'ee') { out.push('IY'); i += 2; continue; }
    if (di === 'ea') { out.push('IY'); i += 2; continue; }
    if (di === 'oo') { out.push(next2 === 'k' || next2 === 'd' ? 'UH' : 'UW'); i += 2; continue; }
    if (di === 'ou') { out.push('AW'); i += 2; continue; }
    if (di === 'ow') { out.push(rem === 2 ? 'OW' : 'AW'); i += 2; continue; }
    if (di === 'oi' || di === 'oy') { out.push('OY'); i += 2; continue; }
    if (di === 'ai' || di === 'ay') { out.push('EY'); i += 2; continue; }
    if (di === 'au' || di === 'aw') { out.push('AO'); i += 2; continue; }
    if (di === 'oa' || di === 'oe') { out.push('OW'); i += 2; continue; }
    if (di === 'ie') { out.push(rem === 2 ? 'AY' : 'IY'); i += 2; continue; }
    if (di === 'ei' || di === 'ey') { out.push('EY'); i += 2; continue; }
    if (di === 'ew' || di === 'ue') { out.push('UW'); i += 2; continue; }
    if (di === 'ar') { out.push('AA', 'R'); i += 2; continue; }
    if (di === 'er' || di === 'ir' || di === 'ur') { out.push('ER'); i += 2; continue; }
    if (di === 'or') { out.push('AO', 'R'); i += 2; continue; }
    if (di === 'gh') { i += 2; continue; }

    // Double consonants -> single phoneme
    if (c === next && !isVowelChar(c)) { i += 1; continue; }

    // Vowels with silent-e lengthening
    const longBeforeE = hasSilentE && i === n - 3;
    switch (c) {
      case 'a': out.push(longBeforeE ? 'EY' : 'AE'); break;
      case 'e': out.push(longBeforeE || rem === 1 ? 'IY' : 'EH'); break;
      case 'i': out.push(longBeforeE ? 'AY' : 'IH'); break;
      case 'o': out.push(longBeforeE || rem === 1 ? 'OW' : 'AA'); break;
      case 'u': out.push(longBeforeE ? 'UW' : 'AH'); break;
      case 'y': out.push(i === 0 ? 'Y' : (rem === 1 ? (n <= 3 ? 'AY' : 'IY') : 'IH')); break;
      case 'b': out.push('B'); break;
      case 'c': out.push(next === 'e' || next === 'i' || next === 'y' ? 'S' : 'K'); break;
      case 'd': out.push('D'); break;
      case 'f': out.push('F'); break;
      case 'g': out.push(next === 'e' || next === 'i' || next === 'y' ? 'JH' : 'G'); break;
      case 'h': out.push(rem === 1 ? '' : 'HH'); break;
      case 'j': out.push('JH'); break;
      case 'k': out.push('K'); break;
      case 'l': out.push('L'); break;
      case 'm': out.push('M'); break;
      case 'n': out.push('N'); break;
      case 'p': out.push('P'); break;
      case 'q': out.push('K'); break;
      case 'r': out.push('R'); break;
      case 's': out.push(i > 0 && isVowelChar(prev) && (rem === 1 || isVowelChar(next)) ? 'Z' : 'S'); break;
      case 't': out.push('T'); break;
      case 'v': out.push('V'); break;
      case 'w': out.push('W'); break;
      case 'x': out.push('K', 'S'); break;
      case 'z': out.push('Z'); break;
    }
    i += 1;
  }

  // Filter empty entries and assign primary stress to first vowel, 0 to rest
  const clean = out.filter(Boolean);
  let stressed = false;
  return clean.map(p => {
    const b = baseOf(p);
    if (!VOWELS.has(b)) return b;
    if (/[012]$/.test(p)) { if (p.endsWith('1')) stressed = true; return p; }
    if (!stressed) { stressed = true; return b + '1'; }
    return b + '0';
  });
}

/** Look up a word in DICT (with basic English morphological stripping), else LTS rules. */
export function lookupWord(rawWord: string): string[] {
  const w = rawWord.toLowerCase().replace(/^'+|'+$/g, '');
  if (!w) return [];
  if (DICT[w]) return parseDict(DICT[w]);

  // Possessive / contraction 's
  if (w.endsWith("'s") && w.length > 2) {
    const stem = w.slice(0, -2);
    return addS(lookupWord(stem));
  }

  // Hyphenated words (e.g. mm-hm was already in DICT)
  if (w.includes('-')) {
    return w.split('-').filter(Boolean).flatMap(part => lookupWord(part));
  }

  // Suffix morphology backed by DICT
  if (w.endsWith('ies') && w.length > 4) {
    const stem = w.slice(0, -3) + 'y';
    if (DICT[stem]) return addS(parseDict(DICT[stem]));
  }
  if (w.endsWith('es') && w.length > 3) {
    const stem = w.slice(0, -2);
    if (DICT[stem]) return addS(parseDict(DICT[stem]));
    const stemE = w.slice(0, -1);
    if (DICT[stemE]) return addS(parseDict(DICT[stemE]));
  }
  if (w.endsWith('s') && w.length > 2) {
    const stem = w.slice(0, -1);
    if (DICT[stem]) return addS(parseDict(DICT[stem]));
  }
  if (w.endsWith('ed') && w.length > 3) {
    const s1 = w.slice(0, -2), s2 = w.slice(0, -1);
    if (DICT[s2]) return addEd(parseDict(DICT[s2]));
    if (DICT[s1]) return addEd(parseDict(DICT[s1]));
    if (s1.length >= 2 && s1[s1.length - 1] === s1[s1.length - 2] && DICT[s1.slice(0, -1)]) {
      return addEd(parseDict(DICT[s1.slice(0, -1)]));
    }
  }
  if (w.endsWith('ing') && w.length > 4) {
    const s1 = w.slice(0, -3);
    if (DICT[s1]) return [...parseDict(DICT[s1]), 'IH0', 'NG'];
    if (DICT[s1 + 'e']) return [...parseDict(DICT[s1 + 'e']), 'IH0', 'NG'];
    if (s1.length >= 2 && s1[s1.length - 1] === s1[s1.length - 2] && DICT[s1.slice(0, -1)]) {
      return [...parseDict(DICT[s1.slice(0, -1)]), 'IH0', 'NG'];
    }
  }
  if (w.endsWith('ly') && w.length > 3 && DICT[w.slice(0, -2)]) {
    return [...parseDict(DICT[w.slice(0, -2)]), 'L', 'IY0'];
  }
  if (w.endsWith('ness') && w.length > 5 && DICT[w.slice(0, -4)]) {
    return [...parseDict(DICT[w.slice(0, -4)]), 'N', 'AH0', 'S'];
  }
  if (w.endsWith('ment') && w.length > 5 && DICT[w.slice(0, -4)]) {
    return [...parseDict(DICT[w.slice(0, -4)]), 'M', 'AH0', 'N', 'T'];
  }
  if (w.endsWith('er') && w.length > 4) {
    const s1 = w.slice(0, -2);
    if (DICT[s1]) return [...parseDict(DICT[s1]), 'ER0'];
    if (DICT[s1 + 'e']) return [...parseDict(DICT[s1 + 'e']), 'ER0'];
  }

  return ltsRules(w);
}

/** Convert text into phoneme tokens with word indices and sentence punctuation classification. */
export function textToPhonemes(raw: string): UtteranceTokens {
  const clean = normalizeText(raw);
  const tokens: PhonemeToken[] = [];
  const words: string[] = [];

  // Determine overall sentence kind from trailing punctuation + opening wh-word
  let kind: PunctKind = 'statement';
  if (clean.includes('?')) {
    const firstWord = (clean.match(/[a-zA-Z']+/)?.[0] ?? '').toLowerCase();
    kind = WH_WORDS.has(firstWord) ? 'wh_question' : 'question';
  } else if (clean.includes('!')) {
    kind = 'exclamation';
  }

  // Tokenize into words and punctuation runs
  const re = /([a-zA-Z]+(?:['-][a-zA-Z]+)*)|(\.{2,}|[.,!?;:])/g;
  let m: RegExpExecArray | null;
  let prevWasWord = false;
  while ((m = re.exec(clean)) !== null) {
    if (m[1]) {
      const w = m[1], wl = w.toLowerCase();
      if (prevWasWord) {
        tokens.push({ sym: 'PAU_S', stress: -1, word: words.length - 1, func: false });
      }
      const wi = words.length;
      words.push(w);
      const isFunc = FUNCTION_WORDS.has(wl);
      const ph = lookupWord(wl);
      for (const p of ph) {
        const match = /^([A-Z]+)([012]?)$/.exec(p);
        if (!match) continue;
        const sym = match[1];
        const stress = VOWELS.has(sym) ? (match[2] ? parseInt(match[2], 10) : (isFunc ? 0 : 1)) : -1;
        tokens.push({ sym, stress: isFunc && stress === 1 ? 0 : stress, word: wi, func: isFunc });
      }
      prevWasWord = ph.length > 0;
    } else if (m[2]) {
      const p = m[2];
      const sym: PauseKind = p.length >= 2 && p[0] === '.' ? 'PAU_E' : p === ',' || p === ';' || p === ':' ? 'PAU_C' : 'PAU_P';
      tokens.push({ sym, stress: -1, word: Math.max(0, words.length - 1), func: false, punct: p });
      prevWasWord = false;
    }
  }

  return { tokens, words, kind, clean };
}

/** Format tokens as a readable ARPAbet string (useful for tests and the speech lab). */
export function formatPhonemes(ut: UtteranceTokens): string {
  const parts: string[] = [];
  let curWord = -1;
  for (const t of ut.tokens) {
    if (t.sym.startsWith('PAU_')) {
      parts.push(t.punct ? `[${t.punct}]` : '|');
      curWord = -1;
      continue;
    }
    if (curWord !== -1 && t.word !== curWord) parts.push('|');
    curWord = t.word;
    parts.push(t.stress >= 0 ? `${t.sym}${t.stress}` : t.sym);
  }
  return parts.join(' ');
}
