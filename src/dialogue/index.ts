/**
 * What people say, kept out of the code. The .txt files beside this one hold only words, in groups headed [like.this];
 * the code elsewhere decides when a group gets said. See docs/dialogue.md, and test/dialogue.test.ts for the check.
 */
export const FILES = import.meta.glob('./**/*.txt', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;

export interface Group { id: string; file: string; lines: string[] }

/** A file's groups. A line starting with # is a note; anything before the first heading is `id: ''`. */
export function parse(text: string, file = ''): Group[] {
  const out: Group[] = [];
  for (const raw of text.split('\n')) {
    const line = raw.trim(); if (!line || line.startsWith('#')) continue;
    const head = line.match(/^\[([a-z0-9.-]+)\]$/);
    if (head) out.push({ id: head[1], file, lines: [] });
    else { if (!out.length) out.push({ id: '', file, lines: [] }); out[out.length - 1].lines.push(line); }
  }
  return out;
}

export const GROUPS: ReadonlyMap<string, Group> = new Map(Object.entries(FILES).flatMap(([file, text]) => parse(text, file.slice(2))).map(g => [g.id, g]));

/** The {blanks} the game fills in, by group. A group not listed here has none. */
export const BLANKS: Record<string, readonly string[]> = {
  'remembered.good': ['memory'],
  'remembered.bad': ['memory'],
  'ties.sore.friendly': ['name'],
  'ties.sore': ['name'],
  'ties.rivals': ['name'],
  'headline': ['headline'],
  'shop.taken': ['gang'],
  'block.held': ['gang'],
  'block.held.asking': ['gang'],
  'doing': ['task'],
  'tenant.damaged': ['flat'],
  'tenant.pests': ['flat'],
  'tenant.content': ['flat'],
  'election.polls': ['candidate'],
  'election.backing': ['candidate'],
  'election.won': ['candidate'],
  'party.inside.guest': ['host', 'party'],
  'party.coming': ['when'],
  'party.invite': ['party', 'when'],
  'party.guest.going': ['host'],
  'party.guest': ['host', 'party'],
  'race.heard': ['race'],
  'shut': ['place'],
  'county.sore': ['outfit'],
  'county.paid': ['outfit'],
  'council.cop': ['change', 'law'],
  'council': ['change', 'law', 'now'],
  'routine.closing': ['shut'],
  'routine.hours': ['open', 'shut'],
  'routine.shift': ['shut'],
  'routine.out': ['open', 'shut'],
  'neighbors.hit': ['place'],
  'neighbors.slow': ['place'],
  'raided.crew': ['place'],
  'raided': ['place'],
  'ties.good.family': ['name'],
  'ties.good.friend': ['name'],
};

/** The lines of a group, with its blanks filled. */
export function words(id: string, blanks: Record<string, string | number> = {}): string[] {
  const g = GROUPS.get(id); if (!g) throw new Error(`No dialogue group [${id}]`);
  return g.lines.map(l => l.replace(/\{(\w+)\}/g, (all, name: string) => String(blanks[name] ?? all)));
}
