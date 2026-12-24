/** Somebody who fancies what the player is wearing. When one turns up, and what they walk off with. */
import { ITEMS, type Item } from './data';
import { nerve, standsOut } from './flash';
import { me, piece } from './needs';
import { SCHEDULE, within } from './schedule';
import type { Sim } from './sim';

export const MUGGER = {
  /** Chance each time the street is looked at, once the player stands out (see flash.ts), and what each point over it adds. */ base: 0.006, per: 0.0004,
  /** How much each corner the player holds puts people off. */ corner: 0.35,
  /** Game hours before anybody tries it again. */ rest: 36,
  /** Share of pocket cash taken. */ cut: 0.5, /** Seconds to hand it over before it turns ugly. */ patience: 5,
};
/** Chance that somebody makes a move right now. The street checks that the player is alone and on foot. */
export function muggerOdds(sim: Sim, corner: number): number {
  const over = standsOut(sim, sim.city.corners[corner].district), last = me(sim).jumped;
  if (over <= 0 || sim.control(corner) === 0 || (last !== undefined && sim.now() < last + MUGGER.rest)) return 0;
  return (within(sim.state.hour, SCHEDULE.night) ? 1.5 : 0.75) * (MUGGER.base + over * MUGGER.per) * nerve(sim) / (1 + sim.corners(0) * MUGGER.corner);
}
export interface Loot { cash: number; items: Item[] }
/** They take the chain and the watch off the player, and half the cash. Returns what to tell the player, and fills in `loot`. */
export function robbed(sim: Sim, loot: Loot = { cash: 0, items: [] }): string {
  const s = sim.state, f = me(sim), took: string[] = [];
  for (const slot of ['chain', 'watch'] as const) { const id = f.worn[slot]; if (id) { took.push(`your ${piece(id).name.toLowerCase()}`); loot.items.push(piece(id).item!); delete f.worn[slot]; } }
  // With nothing on, they go through the pockets for the best piece.
  if (!took.length) {
    const best = (Object.keys(s.bag) as Item[]).filter(k => k.startsWith('j_') && s.bag[k] > 0).sort((a, b) => ITEMS[b].price - ITEMS[a].price)[0];
    if (best) { s.bag[best]--; loot.items.push(best); took.push(`your ${ITEMS[best].name.toLowerCase()}`); }
  }
  const cash = Math.round(s.dirty * MUGGER.cut); s.dirty -= cash; loot.cash += cash; if (cash) took.push(`$${cash.toLocaleString('en-US')}`);
  return took.length ? `They took ${took.join(', ')}.` : 'You had nothing worth taking.';
}
/** Gets it all back off them. Jewelry goes in the pockets. */
export function recover(sim: Sim, loot: Loot): string {
  for (const id of loot.items) sim.state.bag[id]++;
  sim.state.dirty += loot.cash;
  const back = [...loot.items.map(id => `your ${ITEMS[id].name.toLowerCase()}`), ...(loot.cash ? [`$${loot.cash.toLocaleString('en-US')}`] : [])];
  return back.length ? `The mugger is down. You got back ${back.join(', ')}.` : 'The mugger is down. They had nothing of yours.';
}
