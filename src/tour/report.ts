import type { Check } from './checks';
import type { Marks } from './store';

export function tally(checks: Check[], m: Marks) {
  const works = checks.filter(c => m.notes[c.id]?.mark === 'works').length, broken = checks.filter(c => m.notes[c.id]?.mark === 'broken').length;
  return { works, broken, left: checks.length - works - broken };
}
/** Plain text to paste into a chat or keep as a file. Broken ones come first, with what you wrote. */
export function report(checks: Check[], m: Marks): string {
  const t = tally(checks, m), of = (which: 'broken' | 'works' | undefined) => checks.filter(c => m.notes[c.id]?.mark === which);
  const line = (c: Check) => { const note = m.notes[c.id]?.note?.trim(); return `- [${c.id}] ${c.group}: ${c.title}${note ? `\n    ${note.replace(/\n/g, '\n    ')}` : ''}`; };
  const part = (title: string, list: Check[]) => (list.length ? [`\n${title} (${list.length})`, ...list.map(line)] : []);
  return [`Justle test tour: ${t.works} work, ${t.broken} broken, ${t.left} not marked`, ...part('BROKEN', of('broken')), ...part('WORKS', of('works')), ...part('NOT MARKED', of(undefined))].join('\n') + '\n';
}
