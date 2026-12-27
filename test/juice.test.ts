import { describe, expect, it, vi } from 'vitest';
import type { Game } from '../src/game/game';
import { collected, juicePlay, paid, puff } from '../src/game/juice';
import type { Furn } from '../src/sim/sim';

const game = () => { const sfx = vi.fn(), g = { puffs: [], sfx, furnPoint: () => ({ x: 1, y: 0, z: 2 }) } as unknown as Game; return { g, sfx }; };

describe('juice', () => {
  it('keeps only a few puffs waiting to be drawn', () => {
    const { g } = game();
    for (let i = 0; i < 40; i++) puff(g, { x: i, y: 0, z: 0 }, 'soil');
    expect(g.puffs.length).toBe(24);
    expect(g.puffs[23].x).toBe(39);
  });
  it('counts out a big deal for longer than a small one', () => {
    const count = (total: number) => { const { g, sfx } = game(); paid(g, total); for (let i = 0; i < 40; i++) juicePlay.step!(g, 0.05); return sfx.mock.calls.filter(c => c[0] === 'tick').length; };
    expect(count(20)).toBe(0);
    expect(count(2000)).toBe(7);
  });
  it('answers the weed machines and leaves the rest ringing the till', () => {
    const { g, sfx } = game();
    collected(g, { kind: 'oven' } as Furn);
    expect(g.puffs.map(p => p.kind)).toEqual(['steam']);
    collected(g, { kind: 'laminator' } as Furn);
    expect(sfx.mock.calls.at(-1)).toEqual(['cash']);
  });
});
