import { describe, expect, it } from 'vitest';
import chatterSrc from '../src/game/chatter.ts?raw';
import { CONSONANTS, VOWELS, formatPhonemes, textToPhonemes } from '../src/speech/g2p';

const VALID = new Set([...VOWELS, ...CONSONANTS, 'PAU_S', 'PAU_C', 'PAU_P', 'PAU_E']);

/** Extract every string literal inside src/game/chatter.ts lines (SMALL, BANTER, NIGHT, MORNING, FLEE, FIGHT, HELD, plus inline). */
function extractChatterLines(): string[] {
  const src = chatterSrc;
  const lines: string[] = [];
  // Pull all single-quoted strings that look like spoken lines (inside arrays or one([...]))
  const re = /'([^'\n]{2,80})'/g;
  const skip = new Set(['civ', 'clerk', 'goon', 'cop', 'guard', 'security', 'talk', 'alarm', 'status', 'walk', 'stand', 'flee', 'fight', 'held', 'down', 'hurt', 'home', 'tone', '|', ' ']);
  let m: RegExpExecArray | null;
  while ((m = re.exec(src)) !== null) {
    const s = m[1];
    if (skip.has(s) || s.startsWith('../') || s.startsWith('./') || s.includes('${')) continue;
    if (!/[a-zA-Z]/.test(s)) continue;
    if (!lines.includes(s)) lines.push(s);
  }
  return lines;
}

describe('speech G2P (text to phonemes)', () => {
  it('prints and validates phonemes for every line in src/game/chatter.ts', () => {
    const lines = extractChatterLines();
    expect(lines.length).toBeGreaterThan(50);
    console.log(`\n=== Phonemes for ${lines.length} chatter.ts lines ===`);
    for (const line of lines) {
      const ut = textToPhonemes(line);
      const ph = formatPhonemes(ut);
      console.log(`  "${line}"  =>  ${ph}`);
      const spoken = ut.tokens.filter(t => !t.sym.startsWith('PAU_'));
      expect(spoken.length, `No phonemes for "${line}"`).toBeGreaterThan(0);
      for (const t of ut.tokens) {
        expect(VALID.has(t.sym), `Invalid phoneme "${t.sym}" in "${line}"`).toBe(true);
      }
    }
  });

  it('expands money, numbers, times, units, and strips emojis', () => {
    expect(formatPhonemes(textToPhonemes('$6'))).toContain('S IH1 K S');
    expect(formatPhonemes(textToPhonemes('$6'))).toContain('D AA1 L ER0 Z');
    expect(formatPhonemes(textToPhonemes('$1,250'))).toContain('TH AW1 Z AH0 N D');
    expect(formatPhonemes(textToPhonemes('$20'))).toContain('T W EH1 N T IY0');
    expect(formatPhonemes(textToPhonemes('❗ Run!'))).toBe('R AH1 N [!]');
    expect(formatPhonemes(textToPhonemes('♪ la da dee ♪'))).toBe('L AA1 | D AA1 | D IY1');
    expect(formatPhonemes(textToPhonemes('💤 *yawn*'))).toBe('Y AO1 N');
    expect(textToPhonemes('How’s your mother?').kind).toBe('wh_question');
    expect(textToPhonemes('You see the game last night?').kind).toBe('question');
    expect(textToPhonemes('Keep it moving.').kind).toBe('statement');
    expect(textToPhonemes('Run!').kind).toBe('exclamation');
  });

  it('handles game vocabulary and names', () => {
    const samples = ['Justle World', 'moonshine', 'precinct', 'knockoff', 'grafter', 'bodega', 'Keisha', 'Rosa', 'Marcus'];
    for (const s of samples) {
      const ut = textToPhonemes(s);
      expect(ut.tokens.filter(t => !t.sym.startsWith('PAU_')).length).toBeGreaterThan(0);
    }
  });
});
