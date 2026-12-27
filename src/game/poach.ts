import { dist2 } from '../core/rng';
import { money } from '../core/money';
import { POACH, allowed, carry, caughtOut, payCut, talkOdds, turfAt, turfOf } from '../sim/poach';
import { low, memberBy } from '../sim/rivals';
import type { Item } from '../sim/data';
import type { Person } from '../sim/sim';
import { knownGang } from '../sim/unlocks';
import type { Gang } from '../sim/data';
import type { Actor } from './actors';
import type { Game } from './game';

/** How far off one of theirs can tell what is changing hands. */
export const LOOKOUT = 14;
export interface PoachRisk { gang: Gang; allowed: boolean; /** Theirs who can see it. */ seen: Actor[]; chance: number; why: string; bad: boolean }
/** What a sale to this buyer would risk with whoever's corner it is. The menu shows this, and the sale is decided by it. */
export function poachRisk(g: Game, buyer: Actor, p: Person): PoachRisk | null {
  const at = g.player, G = turfAt(g.sim, g.corner().id); if (!G) return null;
  const whose = `${knownGang(g.sim, G) ? `${low(g.sim, G)[0].toUpperCase()}${low(g.sim, G).slice(1)}'` : "A gang's"} corner`;
  if (allowed(g.sim, G)) return { gang: G, allowed: true, seen: [], chance: 0, why: `${whose}, and they let you`, bad: false };
  const theirs = (a: Actor) => (a.kind === 'goon' && a.gang === G) || (!!a.person && memberBy(g.sim, a.person.id)?.o.gang === G);
  const seen = g.crowd.list.filter(a => a !== buyer && a.mode !== 'down' && theirs(a) && Math.abs(a.y - at.y) < 2 && dist2(a.x, a.z, at.x, at.z) < LOOKOUT ** 2 && g.walls.clear(a.x, a.z, at.x, at.z, at.y));
  if (seen.length) return { gang: G, allowed: false, seen, chance: 1, why: `${whose}: one of theirs can see you`, bad: true };
  const chance = talkOdds(g.sim, p, G);
  return { gang: G, allowed: false, seen, chance, why: `${whose}: ${chance < 0.12 ? 'word may get back' : 'word will likely get back'}`, bad: chance >= 0.12 };
}
/** Goods have changed hands for `made`. `risk` is what poachRisk said as the player chose to sell. */
export function poached(g: Game, p: Person, item: Item, made: number, risk: PoachRisk | null) {
  if (!risk) return; const { sim } = g, G = risk.gang;
  if (risk.allowed) { const cut = payCut(sim, G, made); if (cut) g.hooks.toast(`${money(cut)} of that goes to ${low(sim, G)}`); return; }
  const x = turfOf(sim, G);
  if (risk.seen.length) {
    const had = x.level, step = caughtOut(sim, G, true); x.sales++; if (!step) return;
    g.hooks.toast(step.text, 'bad'); sim.report(step.text);
    // Asked once already and still at it: they take what is being sold.
    if (step.what === 'demand' && had) { const n = sim.carrying(item); if (n) { sim.spend(item, n); g.hooks.toast('They take what you were selling off you', 'bad'); } }
    if (step.what === 'violent') for (const a of risk.seen) a.mode = 'fight';
    return;
  }
  const [lo, hi] = POACH.word;
  if (Math.random() < risk.chance) g.hooks.toast(carry(sim, p, G, lo + Math.random() * (hi - lo)), 'bad');
  x.sales++;
}
