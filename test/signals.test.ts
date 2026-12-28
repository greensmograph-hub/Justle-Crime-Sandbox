import { describe, expect, it } from 'vitest';
import { generateCity, ROAD_HALF } from '../src/world/city';
import { AMBER, CLEAR, GREEN, STOP, junctionsOf, lightAt, stopAhead, waitsToCross } from '../src/world/signals';
import { headsOf } from '../src/render/signals';

const city = generateCity(7);
const j = [...junctionsOf(city).values()].find(q => q.groups.length === 2)!;
/** A moment when this group sees that light, with most of it still to come. */
const when = (group: number, light: string) => { for (let t = 0; t < 100; t += 0.5) { const l = lightAt(j, group, t); if (l.light === light && lightAt(j, group, t - 0.5).light !== light) return t; } throw new Error(light); };

describe('traffic lights', () => {
  it('stand at the crossroads and nowhere else', () => {
    expect(junctionsOf(city).size).toBeGreaterThan(10);
    for (const q of junctionsOf(city).values()) expect(city.corners[q.id].adj.length).toBeGreaterThanOrEqual(4);
  });
  it('never let two directions go at once', () => {
    for (const q of junctionsOf(city).values()) for (let t = 0; t < 60; t += 0.25) expect(q.groups.filter(g => lightAt(q, g, t).light !== 'red').length).toBeLessThanOrEqual(1);
  });
  it('change from green to amber to red', () => {
    const t = when(0, 'green');
    expect(lightAt(j, 0, t + GREEN).light).toBe('amber');
    expect(lightAt(j, 0, t + GREEN + AMBER).light).toBe('red');
    expect(lightAt(j, 1, t + GREEN + AMBER).light).toBe('red');
    expect(lightAt(j, 1, t + GREEN + AMBER + CLEAR).light).toBe('green');
  });
  it('hold a car short of the line on red, and only on red', () => {
    const a = j.arms.find(q => q.group === 0)!, x = j.x - a.ux * (STOP + 10) - a.uz * 2, z = j.z - a.uz * (STOP + 10) + a.ux * 2;
    expect(stopAhead(city, x, z, a.ux, a.uz, 2, 8, when(0, 'red'))).toBeCloseTo(8);
    expect(stopAhead(city, x, z, a.ux, a.uz, 2, 8, when(0, 'green'))).toBeNull();
    // Already over the line, or driving away: on it goes.
    expect(stopAhead(city, j.x - a.ux * 4, j.z - a.uz * 4, a.ux, a.uz, 2, 8, when(0, 'red'))).toBeNull();
  });
  it('keep somebody at the kerb until the traffic beside them has the green', () => {
    const x = j.x - ROAD_HALF - 1.5, z = j.z - ROAD_HALF - 1.5, over = j.x + ROAD_HALF + 1.5;
    expect(waitsToCross(city, x, z, over, z, when(0, 'green'))).toBe(false);
    expect(waitsToCross(city, x, z, over, z, when(0, 'red'))).toBe(true);
    // Half way over, they keep going.
    expect(waitsToCross(city, j.x, z, over, z, when(0, 'red'))).toBe(false);
  });
  it('have a post for every way in, off the road', () => {
    const heads = headsOf(city);
    expect(heads.length).toBe([...junctionsOf(city).values()].reduce((n, q) => n + q.arms.length, 0));
    for (const h of heads) expect(Math.max(Math.abs(h.x - h.j.x), Math.abs(h.z - h.j.z))).toBeGreaterThan(ROAD_HALF);
  });
});
