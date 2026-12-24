import type { Check } from './checks';
import { markOf, type Marks } from './store';

export function tally(checks: Check[], m: Marks, version: string) {
  const of = (w: ReturnType<typeof markOf>) => checks.filter(c => markOf(m.notes[c.id], version) === w).length;
  return { works: of('works'), broken: of('broken'), retest: of('retest'), left: of(undefined) };
}
/** Plain text to paste into a chat or keep as a file. Broken ones come first, with what you wrote. */
export function report(checks: Check[], m: Marks, version: string): string {
  const t = tally(checks, m, version), of = (which: ReturnType<typeof markOf>) => checks.filter(c => markOf(m.notes[c.id], version) === which);
  const line = (c: Check) => {
    const n = m.notes[c.id], note = n?.note?.trim(), was = markOf(n, version) === 'retest' ? ` (marked ${n!.mark} on ${n!.v ?? 'an older version'})` : '';
    return `- [${c.id}] ${c.group}: ${c.title}${was}${note ? `\n    ${note.replace(/\n/g, '\n    ')}` : ''}`;
  };
  const part = (title: string, list: Check[]) => (list.length ? [`\n${title} (${list.length})`, ...list.map(line)] : []);
  return [`Justle World ${version} test tour: ${t.works} work, ${t.broken} broken, ${t.retest} to retest, ${t.left} not marked`, ...part('BROKEN', of('broken')), ...part('WORKS', of('works')), ...part('NEEDS RETEST', of('retest')), ...part('NOT MARKED', of(undefined))].join('\n') + '\n';
}
