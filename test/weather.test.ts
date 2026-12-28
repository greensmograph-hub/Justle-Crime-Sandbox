import { describe, expect, it } from 'vitest';
import { dayPlan, forecast, roadGrip, skyName, turnout, visibility, weatherAt } from '../src/sim/weather';

describe('weather', () => {
  it('is the same every time for the same game, day and hour', () => {
    for (let day = 1; day < 30; day++) expect(weatherAt(7, day, 13)).toEqual(weatherAt(7, day, 13));
  });
  it('starts fine, and then brings every kind of sky', () => {
    expect(forecast(7, 1)).toBe('Clear');
    const seen = new Set<string>(); for (let day = 1; day < 200; day++) for (let h = 0; h < 24; h++) seen.add(skyName(weatherAt(7, day, h)));
    expect([...seen].sort()).toEqual(['Clear', 'Downpour', 'Fog', 'Overcast', 'Rain']);
  });
  it('comes and goes without a jump', () => {
    for (let day = 2; day < 60; day++) for (let t = 0; t < 24 * 10; t++) {
      const a = weatherAt(7, day, t / 10), b = weatherAt(7, day, (t + 1) / 10);
      for (const k of ['cloud', 'rain', 'fog'] as const) expect(Math.abs(a[k] - b[k])).toBeLessThan(0.2);
    }
  });
  it('leaves a clear day as it was, and only eases things off in a bad one', () => {
    const fine = weatherAt(7, 1, 13); expect([turnout(fine), visibility(fine), roadGrip(fine)]).toEqual([1, 1, 1]);
    let day = 2; while ((dayPlan(7, day).rain?.peak ?? 0) < 0.8) day++;
    const wet = weatherAt(7, day, dayPlan(7, day).rain!.from + 1);
    for (const n of [turnout(wet), visibility(wet), roadGrip(wet)]) { expect(n).toBeLessThan(1); expect(n).toBeGreaterThan(0.4); }
  });
});
