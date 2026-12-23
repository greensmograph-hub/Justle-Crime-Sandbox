import { money } from '../core/money';
import { dist2 } from '../core/rng';
import { lotOf, lotPoint, type BizKind } from '../world/city';
import { ITEMS, RARE, type Item } from './data';
import type { Feature } from './features';
import { dealt } from './feds';
import { buyer } from './hall';
import { contraband } from './laws';
import type { Biz, Person, Result, Sim } from './sim';
import { isStraight } from './straight';
import { noteSold, OWN } from './tally';

/**
 * Rare imports. Nobody in the city makes them and no shop stocks them: the only way to get them is to buy a crate from the
 * steward at the longshoremen's hall. Each ship brings a few kinds, one crate of each. Shops all over the city pay far more
 * than that for them, a few at a time, so a crate is carried round more than one counter.
 */
export interface Rare {
  /** The last ship the player bought off, and which of its crates. */ bought: number; got: Item[];
  /** What each shop has taken since which ship, by place and kind. */ took: Record<string, { ship: number; n: number }>;
}
export const RARE_TRADE = {
  /** Days between ships. */ every: 3,
  /** Kinds each ship brings, going round RARE in order. */ kinds: 3,
  /** What the hall charges, as a part of the street price. */ cost: 0.55,
  /** The kinds of shop that pay for each. */ buyers: {
    cognac: ['bar', 'barber', 'liquor'], saffron: ['diner', 'corner'], emeralds: ['pawn', 'jewelry'],
    coffee: ['diner', 'corner', 'gas'], sneakers: ['streetwear', 'gym', 'records'], processors: ['phones', 'miner', 'render', 'clicks'],
    silk: ['streetwear', 'laundry', 'tattoo'], scent: ['barber', 'jewelry', 'gym'], vinyl: ['records', 'video', 'arcade'],
    designerbag: ['jewelry', 'pawn', 'barber'], designerglasses: ['streetwear', 'jewelry', 'gym'],
  } as Partial<Record<Item, BizKind[]>>,
  /** The most of a crate one shop takes off one ship, as a part of it. */ share: 0.5,
};
const ok = (text: string): Result => ({ ok: true, text }), no = (text: string): Result => ({ ok: false, text });
const of = (sim: Sim) => sim.state.x.rare;
const lower = (k: Item) => ITEMS[k].name.toLowerCase();

// ---------- the hall's side ----------
export const shipNo = (day: number) => Math.floor((day - 1) / RARE_TRADE.every);
/** What the current ship brought. */
export const rareOn = (day: number): Item[] => Array.from({ length: RARE_TRADE.kinds }, (_, i) => RARE[(shipNo(day) * RARE_TRADE.kinds + i) % RARE.length]);
export const daysLeft = (day: number) => RARE_TRADE.every - ((day - 1) % RARE_TRADE.every);
export const rareCost = (sim: Sim, k: Item) => Math.round((ITEMS[k].price * RARE_TRADE.cost * ITEMS[k].crate * sim.bend('cost', buyer(sim))) / 10) * 10;
const gone = (sim: Sim, k: Item) => of(sim).bought === shipNo(sim.state.day) && of(sim).got.includes(k);
/** The crates of this ship that are still there to buy. */
export const rareLeft = (sim: Sim) => rareOn(sim.state.day).filter(k => !gone(sim, k));
/** Why there is nothing to buy, or an empty string. */
export function rareShut(sim: Sim): string {
  const p = buyer(sim); if (!sim.state.x.hall.vouched) return `"I don't know you. Come back with somebody who does."`;
  if (p.rel < 0) return `${p.first} won't deal with you after what you did.`;
  return rareLeft(sim).length ? '' : `You have had everything off this ship. The next one is in ${daysLeft(sim.state.day)} ${daysLeft(sim.state.day) === 1 ? 'day' : 'days'}.`;
}
/** One crate, into the player's hands, or set down at `at` if they are full. */
export function buyRare(sim: Sim, item: Item, at: { x: number; y: number; z: number }): Result {
  const why = rareShut(sim); if (why) return no(why);
  if (!rareLeft(sim).includes(item)) return no('That crate is not to be had off this ship.');
  const s = sim.state, n = ITEMS[item].crate, cost = rareCost(sim, item); if (s.dirty < cost) return no(`You need ${money(cost)}.`);
  const r = of(sim), ship = shipNo(s.day); r.got = [...(r.bought === ship ? r.got : []), item]; r.bought = ship;
  s.dirty -= cost; sim.give({ item, furn: null, n }, at); sim.bump('rare'); sim.feel(buyer(sim), 2, `You bought the ${lower(item)} off the ship`);
  return ok(`A crate of ${n} ${lower(item)}. Don't leave it lying about.`);
}

// ---------- the shops ----------
/** Which of the rare imports a shop would pay for. Never one of the player's own, or a keeper who stays clear of such things. */
export const rareWanted = (sim: Sim, b: Biz): Item[] => (b.faction === 0 || isStraight(sim, b) ? [] : RARE.filter(k => RARE_TRADE.buyers[k]!.includes(sim.kind(b) as BizKind)));
/** How many more of one a shop takes before the next ship. */
export function rareRoom(sim: Sim, b: Biz, k: Item) {
  const t = of(sim).took[`${b.lot}:${k}`], had = t && t.ship === shipNo(sim.state.day) ? t.n : 0;
  return Math.max(0, Math.ceil(ITEMS[k].crate * RARE_TRADE.share) - had);
}
export function sellRare(sim: Sim, b: Biz, k: Item): Result {
  const owner: Person = sim.state.people[b.owner]; if (!rareWanted(sim, b).includes(k)) return no('"Not something we have any use for."');
  if (!sim.canDeal(b)) return no(`${owner.first} won't touch it until they trust you.`);
  const n = Math.min(sim.carrying(k), rareRoom(sim, b, k)); if (n < 1) return no(sim.carrying(k) ? 'They have all they can use until the next ship.' : "You don't have any.");
  const s = sim.state, ship = shipNo(s.day), key = `${b.lot}:${k}`, t = of(sim).took[key], total = n * sim.price(b, k);
  of(sim).took[key] = { ship, n: n + (t?.ship === ship ? t.n : 0) }; sim.spend(k, n); s.dirty += total; noteSold(sim, OWN, k, n, total); sim.bump('sales'); sim.bump('earned', total); sim.bump('rareSold', n);
  if (contraband(sim, k)) sim.crime(sim.district(b.lot), 1.5, owner); dealt(sim, k, n); sim.feel(owner, 3, `You brought them ${lower(k)}`);
  return ok(`${n} ${lower(k)} for ${money(total)}.`);
}
/** The closest shops that pay for one, those that will deal today first. */
export function rareBuyers(sim: Sim, k: Item, at: { x: number; z: number }, most = 2): Biz[] {
  const far = (b: Biz) => { const p = lotPoint(sim.city.lots[lotOf(b.lot)], 0); return dist2(p.x, p.z, at.x, at.z); };
  return sim.state.biz.filter(b => b.faction === -1 && rareWanted(sim, b).includes(k)).sort((a, b) => Number(sim.canDeal(b)) - Number(sim.canDeal(a)) || far(a) - far(b)).slice(0, most);
}
export const rare = { fresh: (): Rare => ({ bought: -1, got: [], took: {} }) } satisfies Feature<Rare>;
