import type { Game } from '../game/game';
import { keptAt, onRacks, pocketCash, pocketRoom, safeCash, safeGoodsRoom, safeOf, safeRoom, safesIn, bundle, lockGoods, lockPocket, stashHeld, takeCash, unlockGoods, washLeft, washThrough, willWash } from '../sim/cash';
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
    ...(s.hand?.item === 'cash' ? [{ label: `Lock away the ${money(s.hand.n)} you are holding`, main: true, run: () => stashHeld(sim, lot, 'safe') }] : []),
    { label: 'Take cash out', note: `up to ${money(CASH.crate)}, carried as a crate`, off: safeCash(sim, lot) < 1, run: () => takeCash(sim, lot, 'safe') },
    { h: 'Goods', n: `room for ${safeGoodsRoom(sim, lot)}` }, { label: 'Lock away what I have', note: 'your hands, or the contraband and jewelry in your pockets', run: () => lockGoods(sim, lot) },
    { slots: held.map(([k, n]) => ({ icon: k, n, label: `${ITEMS[k].name}, ${n} locked away. Click to take a crate.`, run: () => unlockGoods(sim, lot, k, at()) })), room: 6 },
    { p: `${safesIn(sim, lot)} ${safesIn(sim, lot) === 1 ? 'safe' : 'safes'} here. Thieves and raiders almost never get in. A federal warrant does.` }];
}
export function rackCashRows(g: Game, lot: number): Row[] {
  const { sim } = g, s = sim.state, n = onRacks(sim, lot), rows: Row[] = [];
  if (s.hand?.item === 'cash') rows.push({ label: `Stack the ${money(s.hand.n)} you are holding`, main: true, run: () => stashHeld(sim, lot, 'rack') });
  if (n >= 1) rows.push({ h: 'Cash on the racks', tone: 'bank', n: money(n) }, { label: 'Take it', note: `up to ${money(CASH.crate)}, carried as a crate`, run: () => takeCash(sim, lot, 'rack') }, { p: 'Out on a rack it is easy to steal. A safe is better.' });
  return rows;
}
/** Money on your person, and turning it into something you can hide. */
export function bagCashRows(g: Game): Row[] {
  const { sim } = g, s = sim.state, h = s.hand?.item === 'cash' ? s.hand : null;
  return [{ h: 'Money', tone: 'bank', n: money(s.dirty) }, { p: `Loose cash in your pockets. Cash from crates fills them up to ${money(CASH.pocket)}; anything bigger is carried, driven and stored.` },
    { row: [500, 2000, CASH.crate].map(n => ({ label: `Bundle ${money(n)}`, off: s.dirty < 1 || (!!s.hand && !h), run: () => bundle(sim, n) })) },
    ...(h ? [{ label: `Pocket from the crate (${money(h.n)})`, off: pocketRoom(sim) < 1, run: () => pocketCash(sim) }] : [])];
}
/** Somebody who trusts you a lot will run cash through their own books, for a big cut. */
function washRows(g: Game, p: Person): Row[] {
  const { sim } = g, s = sim.state; if (!willWash(sim, p)) return [];
  const have = s.dirty + (s.hand?.item === 'cash' ? s.hand.n : 0), left = washLeft(sim, p);
  return [{ h: 'Wash money for you', tone: 'bank', n: `${money(left)} today` }, { p: `${p.first} trusts you enough. They keep ${Math.round(CASH.fee * 100)}%, and the rest is in your account by morning.` },
    { row: [500, 1000, 1e9].map(n => ({ label: n > 1e6 ? 'All they can take' : `Hand over ${money(n)}`, off: have < 1 || left < 1, run: () => washThrough(sim, p, n) })) }];
}
export const cashScreen: Screen = { talk: (g, p) => washRows(g, p), shop: (g, b, p) => (b.faction === 0 && b.status === 'owned' ? [] : washRows(g, p)) };
