import type { Bend, Feature, Ask } from './features';
import type { Person, Sim } from './sim';

/**
 * Who people are. Everybody has two traits, worked out from who they are, so nothing about them is saved and they never
 * change. The save only remembers which of them the player has noticed. See features.ts for how the numbers are used.
 */
export type Quirk = 'greedy' | 'generous' | 'brave' | 'timid' | 'hothead' | 'calm' | 'crooked' | 'upright' | 'discreet' | 'loudmouth' | 'loyal' | 'grudge' | 'grafter' | 'idler';
interface Spec {
  label: string; /** After "Maria seems". */ seems: string; /** What it means for a shopkeeper or a stranger, and for somebody on the payroll. */ note: string; crew: string;
  /** Multipliers. 1 is ordinary. */ bend: Partial<Record<Bend, number>>; /** Trust they want on top of the usual before they agree. */ wants?: Partial<Record<Ask, number>>;
}
/** Traits come in pairs, and nobody has both of a pair. The two sides roughly cancel out, so a whole city stays in balance. */
export const PAIRS: [Quirk, Quirk][] = [['greedy', 'generous'], ['brave', 'timid'], ['hothead', 'calm'], ['crooked', 'upright'], ['discreet', 'loudmouth'], ['loyal', 'grudge'], ['grafter', 'idler']];
export const QUIRKS: Record<Quirk, Spec> = {
  greedy: { label: 'Greedy', seems: 'greedy', note: 'Haggles over everything, and loves a gift', crew: 'Wants more pay', bend: { price: 0.94, cost: 1.08, wage: 1.25, gift: 1.4 } },
  generous: { label: 'Generous', seems: 'generous', note: 'Pays well and charges fairly', crew: 'Works for less', bend: { price: 1.06, cost: 0.93, wage: 0.85 } },
  brave: { label: 'Brave', seems: 'brave', note: 'Hard to scare', crew: 'Strong in a fight', bend: { fight: 1.3, scare: 0.5 }, wants: { protect: 5 } },
  timid: { label: 'Timid', seems: 'timid', note: 'Gives in to threats', crew: 'Weak in a fight', bend: { fight: 0.7, scare: 1.4, wage: 0.95 } },
  hothead: { label: 'Hothead', seems: 'like a hothead', note: 'Takes offence quickly', crew: 'Fights well, but draws police', bend: { loss: 1.3, heat: 1.25, fight: 1.15 } },
  calm: { label: 'Level-headed', seems: 'level-headed', note: 'Lets small things go', crew: 'Keeps police away', bend: { loss: 0.75, heat: 0.85 } },
  crooked: { label: 'Crooked', seems: 'crooked', note: 'Trades with you sooner than most', crew: 'Easy to hire', bend: { scare: 0.9 }, wants: { deal: -3, hire: -3, front: -2 } },
  upright: { label: 'Upright', seems: 'upright', note: 'Slow to break the law, and never pays protection', crew: 'Would never talk to the agents', bend: { rat: 0.2 }, wants: { deal: 3, hire: 3, front: 2 } },
  discreet: { label: 'Discreet', seems: 'discreet', note: 'Deals with them stay quiet', crew: 'Draws less heat', bend: { heat: 0.75, gossip: 0.5, rat: 0.6 } },
  loudmouth: { label: 'Loudmouth', seems: 'like a loudmouth', note: 'Everybody hears what you did, good or bad', crew: 'Draws more heat, and might talk', bend: { heat: 1.2, gossip: 1.6, rat: 1.8 } },
  loyal: { label: 'Loyal', seems: 'loyal', note: 'Forgives those they trust', crew: 'Sticks with you', bend: { gain: 1.1, loss: 0.8, rat: 0.15 } },
  grudge: { label: 'Bears grudges', seems: 'like somebody who bears grudges', note: 'Slow to warm up, and never forgets', crew: 'Dangerous to cross', bend: { gain: 0.92, loss: 1.25, rat: 1.4 } },
  grafter: { label: 'Hard worker', seems: 'like a hard worker', note: 'Always busy', crew: 'Gets more done, for a little more pay', bend: { work: 1.25, wage: 1.05 } },
  idler: { label: 'Lazy', seems: 'lazy', note: 'In no hurry', crew: 'Gets less done, for a little less pay', bend: { work: 0.8, wage: 0.92 } },
};

const known = new WeakMap<Person, [Quirk, Quirk]>();
/** The two traits somebody has, the obvious one first. */
export function quirksOf(p: Person): [Quirk, Quirk] {
  let q = known.get(p); if (q) return q;
  let h = Math.imul((p.id + 1) ^ Math.imul(p.look + 7, 0x9e3779b1), 0x85ebca6b) >>> 0; h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35) >>> 0; h = (h ^ (h >>> 16)) >>> 0;
  const a = h % PAIRS.length, b = (a + 1 + ((h >>> 8) % (PAIRS.length - 1))) % PAIRS.length;
  known.set(p, q = [PAIRS[a][(h >>> 16) & 1], PAIRS[b][(h >>> 17) & 1]]); return q;
}
export const is = (p: Person, q: Quirk) => quirksOf(p).includes(q);

export interface Read { /** How many of somebody's traits the player has noticed, by person. */ seen: Record<number, number> }
/** Traits the player knows about. Anybody on the payroll is an open book. */
export const seenOf = (sim: Sim, p: Person): Quirk[] => quirksOf(p).slice(0, p.crew ? 2 : sim.state.x.persona.seen[p.id] ?? 0);
/** Notice one more thing about somebody. Returns it, or null when there is nothing new. */
export function notice(sim: Sim, p: Person): Quirk | null {
  const s = sim.state.x.persona.seen, n = s[p.id] ?? 0; if (n >= 2) return null;
  s[p.id] = n + 1; return quirksOf(p)[n];
}

export const persona = {
  fresh: (): Read => ({ seen: {} }),
  bend: (_, what, p) => (p ? quirksOf(p).reduce((n, q) => n * (QUIRKS[q].bend[what] ?? 1), 1) : 1),
  wants: (_, ask, p) => quirksOf(p).reduce((n, q) => n + (QUIRKS[q].wants?.[ask] ?? 0), 0),
  refuses: (_, ask, p) => (ask === 'protect' && is(p, 'upright') ? `${p.first} would rather close the shop than pay you.` : null),
} satisfies Feature<Read>;
