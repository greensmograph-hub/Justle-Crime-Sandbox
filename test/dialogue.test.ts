import { describe, expect, it } from 'vitest';
import { BLANKS, FILES, GROUPS, parse, words } from '../src/dialogue';

// The check for src/dialogue. After writing lines: npx vitest run test/dialogue.test.ts
const all = Object.entries(FILES).flatMap(([file, text]) => parse(text, file.slice(2)));
const code = Object.values(import.meta.glob('../src/**/*.ts', { query: '?raw', import: 'default', eager: true }) as Record<string, string>).join('\n');
const each = all.flatMap(g => g.lines.map(line => ({ g, line, where: `${g.file} [${g.id}] ${line}` })));
const plain = (t: string) => t.toLowerCase().replace(/[^a-z0-9{}]/g, '');

/** Brogreen: "I don't want any elements of youth in the game." */
const YOUTH = /\b(kid|kids|kiddo|child|children|childhood|teen|teens|teenage|teenager|teenagers|student|students|pupil|school|schools|schoolyard|classroom|homework|playground|college|boy|boys|girl|girls|baby|babies|youth|youngster|youngsters)\b/i;
/** Written before the rule, and Brogreen said it stays. */
const KEPT = ['I’ve got kids!'];
/** Lines that were already in two places. New lines are said in one. */
const TWICE = [
  'Quiet shift. Keep it that way.',
  'Did you get that on tape? I did.',
  'Consider it handled.',
  'Rent went up again.',
  'My feet are killing me.',
  'You see the game last night?',
  'That bus is never on time.',
  'Payday can’t come soon enough.',
  'This block has changed.',
  'Slow one today.',
  'Exact change helps.',
  'This is our corner.',
  'Boss wants it quiet.',
  'Long night.',
  'Ten more hours of this.',
  'Too early for this.',
  'I need my bed.',
  'Do I know you?',
];
const LONGEST = 120, OVERHEAD = 48;

describe('the dialogue files', () => {
  it('have a heading over every line, each heading once, and nothing empty', () => {
    expect(all.filter(g => !g.id).map(g => `${g.file}: ${g.lines[0]}`), 'lines above the first [heading]').toEqual([]);
    expect(all.filter((g, i) => all.findIndex(q => q.id === g.id) !== i).map(g => `${g.file} [${g.id}]`), 'the same heading twice').toEqual([]);
    expect(all.filter(g => !g.lines.length).map(g => `${g.file} [${g.id}]`), 'headings with no lines').toEqual([]);
    expect(each.filter(e => e.line.startsWith('[')).map(e => e.where), 'a heading typed wrong').toEqual([]);
  });
  it('have only headings the code says, and all the ones it asks for', () => {
    const asked = [...code.matchAll(/words\(([^`]*?)\)/g)].flatMap(m => [...m[1].replace(/,\s*\{[^}]*\}?/g, '').matchAll(/(?:^|[?:] )'([a-z0-9.-]+)'/g)].map(q => q[1]));
    expect(asked.length).toBeGreaterThan(200);
    expect(asked.filter(id => !GROUPS.has(id)), 'asked for and not written').toEqual([]);
    // A voice can be written before the code gives it to anybody.
    const unused = all.filter(g => !g.file.startsWith('voices/') && !g.id.startsWith('race.sign.') && !asked.includes(g.id));
    expect(unused.map(g => `${g.file} [${g.id}]`), 'nothing in the game says these').toEqual([]);
    for (const k of ['raid', 'sore', 'sabotage', 'fixed']) expect(words(`race.sign.${k}`).length).toBeGreaterThan(0);
  });
  it('use only the blanks the game fills in', () => {
    const bad = each.filter(e => (e.line.match(/\{[^}]*\}?|\}/g) ?? []).some(b => !(BLANKS[e.g.id] ?? []).includes(b.slice(1, -1)) || !b.endsWith('}')));
    expect(bad.map(e => e.where)).toEqual([]);
  });
  it('do not repeat a line', () => {
    const seen = new Map<string, string>(), twice: string[] = [];
    for (const e of each) {
      const key = plain(e.line), had = seen.get(key);
      if (had !== undefined && (had === e.g.id || !TWICE.some(t => plain(t) === key))) twice.push(`${e.where}  (also in [${had}])`);
      seen.set(key, e.g.id);
    }
    expect(twice).toEqual([]);
  });
  it('have nobody young in them', () => {
    expect(each.filter(e => YOUTH.test(e.line) && !KEPT.includes(e.line)).map(e => e.where)).toEqual([]);
  });
  it('are short enough to read', () => {
    const long = each.filter(e => (e.g.file === 'overheard.txt' ? e.line.split('|').some(s => s.trim().length > OVERHEAD) : e.line.length > LONGEST));
    expect(long.map(e => e.where)).toEqual([]);
    expect(words('pairs').filter(l => l.split('|').length !== 2 || l.split('|').some(s => !s.trim())), 'an opening | an answer').toEqual([]);
  });
});
