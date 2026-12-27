import type { Game } from '../game/game';
import { keptAt, pocketCash, pocketRoom, safeCash, safeGoodsRoom, safeOf, safeRoom, safesIn, bundle, lockGoods, lockPocket, stashHeld, takeCash, unlockGoods, washLeft, washThrough, willWash } from '../sim/cash';
import { CASH, ITEMS, type Item } from '../sim/data';
import { money, type Person } from '../sim/sim';
import type { Screen } from './features';
import type { Row } from './panel';

type At = () => { x: number; y: number; z: number };
export const placeCashNote = (g: Game, lot: number) => (keptAt(g.sim, lot) >= 1 ? `${money(keptAt(g.sim, lot))} cash there` : '');

export function safeRows(g: Game, lot: number, at: At): Row[] {
  const { sim } = g, s = sim.state, held = Object.entries(safeOf(sim, lot).goods) as [Item, number][];
  return [{ h: 'Cash in the safe', tone: 'bank' }, { total: money(safeCash(sim, lot)), tone: 'cash' }, { p: `Room for ${money(safeRoom(sim, lot))} more. You have ${money(s.dirty)} in your pockets.` },
    { row: [500, 2000, 1e9].map(n => ({ label: n > 1e6 ? 'Lock up all of it' : `Lock up ${money(n)}`, off: s.dirty < 1 || safeRoom(sim, lot) < 1, run: () => lockPocket(sim, lot, n) })) },
    ...(s.hand?.item === 'cash' ? [{ label: `Lock away the ${money(s.hand.n)} you are holding`, main: true, run: () => stashHeld(sim, lot) }] : []),
    { label: 'Take cash out', note: `up to ${money(CASH.bag)}, packed in a duffel`, off: safeCash(sim, lot) < 1, run: () => takeCash(sim, lot) },
    { h: 'Goods', n: `room for ${safeGoodsRoom(sim, lot)}` }, { label: 'Lock away what I have', note: 'your hands, or the contraband and jewelry in your pockets', run: () => lockGoods(sim, lot) },
    { slots: held.map(([k, n]) => ({ icon: k, n, label: `${ITEMS[k].name}, ${n} locked away. Click to take a crate.`, run: () => unlockGoods(sim, lot, k, at()) })), room: 6 },
    { p: `${safesIn(sim, lot)} ${safesIn(sim, lot) === 1 ? 'safe' : 'safes'} here. Thieves and raiders almost never get in. A federal warrant does.` }];
}
/** Money on your person, and turning it into something you can hide. */
export function bagCashRows(g: Game): Row[] {
  const { sim } = g, s = sim.state, h = s.hand?.item === 'cash' ? s.hand : null;
  return [{ h: 'Money', tone: 'bank', n: money(s.dirty) }, { p: `Loose cash in your pockets, ${money(CASH.pocket)} at most from a duffel. Bigger sums are carried and driven in duffels, ${money(CASH.bagMin)} to ${money(CASH.bag)} each, and kept in a safe or the bank.` },
    { row: [CASH.bagMin, 2000, CASH.bag].map(n => ({ label: `Pack ${money(n)}`, off: s.dirty < 1 || (!!s.hand && !h), run: () => bundle(sim, n) })) },
    ...(h ? [{ label: `Pocket from the duffel (${money(h.n)})`, off: pocketRoom(sim) < 1, run: () => pocketCash(sim) }] : [])];
}
/** Somebody who trusts you a lot will run cash through their own books, for a big cut. */
function washRows(g: Game, p: Person): Row[] {
  const { sim } = g, s = sim.state; if (!willWash(sim, p)) return [];
  const have = s.dirty + (s.hand?.item === 'cash' ? s.hand.n : 0), left = washLeft(sim, p);
  return [{ h: 'Wash money for you', tone: 'bank', n: `${money(left)} today` }, { p: `${p.first} trusts you enough. They keep ${Math.round(CASH.fee * 100)}%, and the rest is in your account by morning.` },
    { row: [500, 1000, 1e9].map(n => ({ label: n > 1e6 ? 'All they can take' : `Hand over ${money(n)}`, off: have < 1 || left < 1, run: () => washThrough(sim, p, n) })) }];
}
export const cashScreen: Screen = { talk: (g, p) => washRows(g, p), shop: (g, b, p) => (b.faction === 0 && b.status === 'owned' ? [] : washRows(g, p)) };
