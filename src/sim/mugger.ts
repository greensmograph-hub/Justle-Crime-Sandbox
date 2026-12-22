/** Somebody who fancies what the player is wearing. When one turns up, and what they walk off with. */
import { ITEMS, type Item } from './data';
import { me, piece, style } from './needs';
import type { Sim } from './sim';

export const MUGGER = {
  /** Style where somebody starts to look worth robbing. */ style: 35,
  /** Chance each time the street is looked at, at that style, and what each point over it adds. */ base: 0.006, per: 0.0004,
  /** How much each corner the player holds puts people off. */ corner: 0.35,
  /** Game hours before anybody tries it again. */ rest: 36,
  /** Share of pocket cash taken. */ cut: 0.5, /** Seconds to hand it over before it turns ugly. */ patience: 5,
};
/** Chance that somebody makes a move right now. The street checks that the player is alone and on foot. */
export function muggerOdds(sim: Sim, corner: number): number {
  const look = style(sim), last = me(sim).jumped;
  if (look < MUGGER.style || sim.control(corner) === 0 || (last !== undefined && sim.now() < last + MUGGER.rest)) return 0;
  return (MUGGER.base + (look - MUGGER.style) * MUGGER.per) / (1 + sim.corners(0) * MUGGER.corner);
}
/** They take the chain and the watch off the player, and half the cash. Returns what to tell the player. */
export function robbed(sim: Sim): string {
  const s = sim.state, f = me(sim), took: string[] = [];
  for (const slot of ['chain', 'watch'] as const) { const id = f.worn[slot]; if (id) { took.push(`your ${piece(id).name.toLowerCase()}`); delete f.worn[slot]; } }
  // With nothing on, they go through the pockets for the best piece.
  if (!took.length) {
    const best = (Object.keys(s.bag) as Item[]).filter(k => k.startsWith('j_') && s.bag[k] > 0).sort((a, b) => ITEMS[b].price - ITEMS[a].price)[0];
    if (best) { s.bag[best]--; took.push(`your ${ITEMS[best].name.toLowerCase()}`); }
  }
  const cash = Math.round(s.dirty * MUGGER.cut); s.dirty -= cash; if (cash) took.push(`$${cash.toLocaleString('en-US')}`);
  return took.length ? `They took ${took.join(', ')}.` : 'You had nothing worth taking.';
}
