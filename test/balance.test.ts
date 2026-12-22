import { describe, expect, it } from 'vitest';
import { CHAINS, Player, ROUTES, median } from './players';

/**
 * Plays every route for 30 days in several cities and checks that each one is a living and none is the only sensible choice.
 * For a fuller table: VITE_SEEDS=40 npx vitest run test/balance.test.ts --disable-console-intercept
 * VITE_ROUTES=thief,weed limits it to some routes.
 */
const FULL = !!import.meta.env.VITE_SEEDS, SEEDS = Number(import.meta.env.VITE_SEEDS ?? 5), DAYS = 30, MORE = 12;
const only = (import.meta.env.VITE_ROUTES as string | undefined)?.split(',');
const names = Object.keys(ROUTES).filter(n => !only || only.includes(n));
const worth: Record<string, number> = {};

describe('ways to play', () => {
  it.each(names)('%s is a living', name => {
    const ps = Array.from({ length: SEEDS }, (_, i) => new Player(i * 7919 + 1, ROUTES[name]).play(DAYS));
    const mid = (f: (p: Player) => number) => Math.round(median(ps.map(f))), end = ps.map(p => p.worth[DAYS - 1]);
    worth[name] = mid(p => p.worth[DAYS - 1]);
    if (FULL) {
      const top = (k: 'spent' | 'cash') => { const sum: Record<string, number> = {}; for (const p of ps) for (const m in p[k]) sum[m] = (sum[m] ?? 0) + p[k][m] / SEEDS; return Object.entries(sum).sort((a, b) => b[1] - a[1]).map(([m, v]) => `${m} ${Math.round(v)}`).join(', '); };
      console.log(`${name}: day 5 ${mid(p => p.worth[4])}, day 10 ${mid(p => p.worth[9])}, day 20 ${mid(p => p.worth[19])}, day ${DAYS} ${worth[name]} (${Math.round(Math.min(...end))} to ${Math.round(Math.max(...end))}), first shop day ${mid(p => p.firstShop)}, corners ${mid(p => p.s.corners(0))}, busts ${mid(p => p.busts)}, searches ${mid(p => p.searches)}, file ${ps[0].file.join(' ')}\n  hours: ${top('spent')}\n  cash: ${top('cash')}`);
    }
    // Growth all the way through, a first shop inside three weeks, and no city where the route goes broke.
    expect(mid(p => p.worth[9])).toBeGreaterThan(mid(p => p.worth[4]));
    expect(worth[name]).toBeGreaterThan(2 * mid(p => p.worth[9]));
    expect(mid(p => p.firstShop || 99)).toBeLessThanOrEqual(21);
    expect(Math.min(...end)).toBeGreaterThan(5000);
  }, 600_000);

  it.skipIf(!!only)('no route runs away from the rest', () => {
    const all = Object.values(worth), mid = median(all);
    expect(all.length).toBe(names.length);
    for (const n of names) {
      expect(worth[n], n).toBeGreaterThan(mid * 0.55);
      expect(worth[n], n).toBeLessThan(mid * 1.6);
    }
    // The same goes for the production chains among themselves. Five cities are few for the two ends of the list, so those are played in more before they are judged.
    const surer = new Map<string, number>(), of = (n: string) => surer.get(n) ?? worth[n];
    const more = (n: string) => { if (!surer.has(n)) surer.set(n, median(Array.from({ length: Math.max(MORE, SEEDS) }, (_, i) => new Player(i * 7919 + 1, ROUTES[n]).play(DAYS).worth[DAYS - 1]))); };
    let low = '', high = '';
    do { [low, high] = [CHAINS.reduce((a, n) => (of(n) < of(a) ? n : a)), CHAINS.reduce((a, n) => (of(n) > of(a) ? n : a))]; if (surer.has(low) && surer.has(high)) break; more(low); more(high); } while (true);
    expect(of(high) / of(low), `${high} against ${low}`).toBeLessThan(2.2);
  }, 600_000);
});
