import { clamp } from '../core/rng';
import { POSTS, inJail, isHurt, memberOf, scheming } from './crew';
import type { Person, Sim } from './sim';

/**
 * Choosing somebody in the crew to stand in for the player: to take over for good (handover.ts), or to look after things
 * while the player is away. How well they would do comes from how loyal they are and how good they are at the work.
 */
export type Fit = 'smooth' | 'shaky' | 'rough';
export interface Standing { p: Person; /** 0 to 100. */ loyalty: number; skill: number; score: number; fit: Fit }
export const STANDIN = { /** Loyalty's share of the score, the rest being skill. */ heart: 0.55, smooth: 65, shaky: 35 };
export const FITS: Record<Fit, string> = { smooth: 'Ready for it', shaky: 'Could manage', rough: 'Out of their depth' };

/** Why somebody can't take it on, or null. Asleep is fine: they can be woken for this. */
export function cannot(sim: Sim, p: Person): string | null {
  if (!p.crew) return `${p.first} doesn't work for you.`;
  return inJail(sim, p) ? `${p.first} is in jail.` : isHurt(sim, p) ? `${p.first} is too badly hurt.` : scheming(sim, p) ? `${p.first} is out on a scheme.` : null;
}
export function standing(sim: Sim, p: Person): Standing {
  const m = memberOf(sim, p), loyalty = Math.round(clamp(p.rel * 2, 0, 100));
  const steps = Object.values(m.skills).reduce((a, b) => a + (b ?? 0), 0), skill = Math.round(clamp(((m.level - 1) / 8) * 70 + (m.captain ? 20 : 0) + steps * 3, 0, 100));
  const score = Math.round(loyalty * STANDIN.heart + skill * (1 - STANDIN.heart));
  return { p, loyalty, skill, score, fit: score >= STANDIN.smooth ? 'smooth' : score >= STANDIN.shaky ? 'shaky' : 'rough' };
}
/** Everybody on the payroll who could, the best first. */
export const standIns = (sim: Sim): Standing[] => sim.crew().filter(p => !cannot(sim, p)).map(p => standing(sim, p)).sort((a, b) => b.score - a.score || a.p.id - b.p.id);
/** A line about somebody, for a list to pick from. */
export function about(sim: Sim, s: Standing) {
  const m = memberOf(sim, s.p);
  return `${FITS[s.fit]}. Loyalty ${s.loyalty}, skill ${s.skill}. Level ${m.level}${m.captain ? `, ${POSTS[m.captain].label.toLowerCase()}` : ''}`;
}
