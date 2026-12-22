import { clamp } from '../core/rng';
import { is } from './persona';
import type { Memory, Person, Sim } from './sim';

/**
 * What people remember, and how it wears off. Every change of trust is a memory that holds that trust up, or down. The same
 * thing done again renews the memory it already has. After a while each one fades a little every morning, taking its trust
 * with it, so friends need seeing now and then and old wrongs are forgiven. Memories without `held` never fade.
 */
export const FADE = {
  /** Days a memory stays fresh: at least, more for each point of trust, and at most. */ least: 3, each: 1.1, most: 20,
  /** How much longer people with these traits hold on to good and to bad. */ loyal: [1.6, 0.8], grudge: [1, 1.8], ordinary: [1, 1],
  /** Memories one person keeps apart. Older ones settle into what they think of the player for good. */ room: 8,
} as const;
const plain = (t: string) => t.replace(/\d+/g, '#');

/** Changes somebody's trust and makes them remember why. Returns how far their trust really moved. */
export function remember(sim: Sim, p: Person, delta: number, text: string): number {
  const was = p.rel, day = sim.state.day, i = p.memory.findIndex(m => m.held !== undefined && Math.sign(m.delta) === Math.sign(delta) && plain(m.text) === plain(text));
  p.rel = clamp(p.rel + delta, -50, 50); const moved = p.rel - was;
  const old = i < 0 ? null : p.memory.splice(i, 1)[0], m: Memory = { day, text, delta: (old?.delta ?? 0) + delta, held: (old?.held ?? 0) + moved, times: (old?.times ?? 0) + 1 };
  // What has already worn off is not counted again.
  if (old) m.delta = Math.sign(delta) * Math.max(Math.abs(delta), Math.abs(m.held!));
  p.memory.unshift(m); p.memory.length = Math.min(p.memory.length, FADE.room); return moved;
}
/** Days until a memory starts to fade, counted from the last time it was renewed. */
export function fresh(p: Person, m: Memory) {
  const [good, bad] = is(p, 'loyal') ? FADE.loyal : is(p, 'grudge') ? FADE.grudge : FADE.ordinary;
  return Math.min(FADE.most, FADE.least + Math.abs(m.delta) * FADE.each) * (m.delta > 0 ? good : bad);
}
export const fading = (sim: Sim, p: Person, m: Memory) => m.held !== undefined && !steady(sim, p) && sim.state.day - m.day > fresh(p, m);
/** People who see the player every day don't forget them: the crew, and whoever runs a front. */
const steady = (sim: Sim, p: Person) => !!p.crew || (p.job === 'owner' && sim.bizAt(p.lot)?.faction === 0);

/** One morning. Returns the shopkeepers who no longer trust the player enough to trade. */
export function fadeAll(sim: Sim): Person[] {
  const lost: Person[] = [];
  for (const p of sim.state.people) {
    if (!p.memory.length || steady(sim, p)) continue;
    const was = p.rel; let gone = false;
    for (const m of p.memory) {
      if (!fading(sim, p, m)) continue;
      const step = Math.sign(m.held!) * Math.min(Math.abs(m.held!), Math.ceil(Math.abs(m.delta) / 10));
      p.rel = clamp(p.rel - step, -50, 50); m.held! -= step; if (!m.held) gone = true;
    }
    if (gone) p.memory = p.memory.filter(m => m.held !== 0 || !fading(sim, p, m));
    if (p.rel < was && p.job === 'owner' && sim.bizAt(p.lot)?.faction === -1) { const need = sim.trustFor('deal', p); if (was >= need && p.rel < need) lost.push(p); }
  }
  return lost;
}
/** How a memory reads on screen. */
export const memoryText = (sim: Sim, p: Person, m: Memory) => `${m.text}${(m.times ?? 1) > 1 ? `, ${m.times} times` : ''}, day ${m.day}${fading(sim, p, m) ? '. Fading' : ''}`;
