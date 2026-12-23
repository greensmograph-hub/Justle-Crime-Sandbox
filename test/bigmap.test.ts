import { describe, expect, it } from 'vitest';
import { addPin, MAX_PINS } from '../src/ui/bigmap';
import { Sim } from '../src/sim/sim';
import { street } from './street';

describe('pins on the map', () => {
  it('are saved with the game, never twice in one spot, and the oldest goes when there are too many', () => {
    const g = street(0);
    expect(addPin(g, { x: 1, z: 2, label: 'first' })).toBe(true);
    expect(addPin(g, { x: 2, z: 2, label: 'again' })).toBe(false);
    for (let i = 1; i <= MAX_PINS; i++) addPin(g, { x: i * 10, z: 0, label: `pin ${i}` });
    const pins = new Sim(JSON.parse(JSON.stringify(g.snapshot()))).state.pins!;
    expect(pins).toHaveLength(MAX_PINS);
    expect(pins.map(p => p.label)).not.toContain('first');
  });
});
