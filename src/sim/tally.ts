/**
 * What your places have made and sold lately, for the cards on the Empire page. Kept a day at a time, for today and the
 * three days before it. A sale is put against the place the goods left from. What you sell from your own pockets, and
 * what a van sells on its round, can't be traced to a place and is kept under `OWN`.
 */
import { LIQUOR } from './shine';
import { isWeed } from './packaging';
import type { Item } from './data';
import { level } from './flash';
import type { Feature } from './features';
import type { Sim } from './sim';

export const OWN = -1;
/** Full days a day's figures are averaged over. */
export const DAYS = 3;
export interface Line { made: Partial<Record<Item, number>>; sold: Partial<Record<Item, number>>; /** Taken for what was sold, and cash the machines made. */ money: number; cash: number; clicks: number }
export interface Tally { /** The day counting began, which is only part of one. */ since: number; days: Record<number, Record<number, Line>> }

const line = (): Line => ({ made: {}, sold: {}, money: 0, cash: 0, clicks: 0 });
function today(sim: Sim, lot: number) { const t = sim.state.x.tally; return ((t.days[sim.state.day] ??= {})[lot] ??= line()); }
const plus = (to: Partial<Record<Item, number>>, k: Item, n: number) => { if (n > 0) to[k] = (to[k] ?? 0) + n; };
export function noteMade(sim: Sim, lot: number, out: Partial<Record<Item, number>>, cash = 0, clicks = 0) {
  const l = today(sim, lot); for (const k of Object.keys(out) as Item[]) plus(l.made, k, out[k]!);
  l.cash += cash; l.clicks += clicks;
  const green = (out.weed ?? 0) + (out.shake ?? 0); if (green > 0) sim.bump('weedGrown', green);
  if (out.baggies) sim.bump('weedBagged', out.baggies);
  if (out.mash) sim.bump('mashed', out.mash);
  if (out.topshelf) sim.bump('shineBottled', out.topshelf);
  if (out.aged) sim.bump('shineAged', out.aged);
}
export function noteSold(sim: Sim, lot: number, k: Item | null, n: number, money: number) {
  const l = today(sim, lot); if (k) plus(l.sold, k, n); l.money += money;
  // Running totals for the test tour's scenarios.
  if (k && LIQUOR.includes(k)) { sim.bump('shineSold', n); sim.bump('shineCash', money); }
  if (k && isWeed(k)) { sim.bump('weedSold', n); sim.bump('weedCash', money); if (level(sim).respect) sim.bump('flashCash', money); }
}

/** Days with a full day's figures, the oldest of which may be dropped from the average. */
const full = (sim: Sim) => Math.max(0, Math.min(DAYS, sim.state.day - sim.state.x.tally.since - 1));
/** True until a whole day has been counted, when the figures are today's so far. */
export const soFar = (sim: Sim) => full(sim) === 0;
/** A day's worth for one place, or for `OWN`: the average of the last full days, or today so far until there is one. */
export function perDay(sim: Sim, lot: number): Line {
  const t = sim.state.x.tally, n = full(sim), days = n ? Array.from({ length: n }, (_, i) => sim.state.day - 1 - i) : [sim.state.day], sum = line();
  for (const d of days) {
    const l = t.days[d]?.[lot]; if (!l) continue;
    for (const k of Object.keys(l.made) as Item[]) plus(sum.made, k, l.made[k]!);
    for (const k of Object.keys(l.sold) as Item[]) plus(sum.sold, k, l.sold[k]!);
    sum.money += l.money; sum.cash += l.cash; sum.clicks += l.clicks;
  }
  const each = (r: Partial<Record<Item, number>>) => { for (const k of Object.keys(r) as Item[]) r[k] = Math.round((r[k]! / days.length) * 10) / 10; };
  each(sum.made); each(sum.sold);
  sum.money = Math.round(sum.money / days.length); sum.cash = Math.round(sum.cash / days.length); sum.clicks = Math.round(sum.clicks / days.length);
  return sum;
}

export const tally: Feature<Tally> = {
  fresh: state => ({ since: state.day, days: {} }),
  day(sim) { const t = sim.state.x.tally; for (const d of Object.keys(t.days)) if (+d < sim.state.day - DAYS) delete t.days[+d]; },
};
