import { describe, expect, it } from 'vitest';
import { CHATTER, bubbles, chatterPlay, say } from '../src/game/chatter';
import { SIDEWALK, lotHeight } from '../src/world/city';
import { street, put, pass } from './street';

function corner(seed: number) {
  const g = street(seed), b = g.city.blocks.filter(b => b.kind !== 'water' && b.kind !== 'hill')[0], x = b.x0 + SIDEWALK / 2, z = b.z0 + SIDEWALK / 2;
  g.sim.state.hour = 13; put(g, x, 0.15, z); return { g, b, x, z };
}

describe('lines over heads', () => {
  it('come from people close by, a few at a time, and fade', () => {
    const { g, b, x, z } = corner(1);
    for (let i = 0; i < 8; i++) { const a = g.crowd.make('civ', x + 2 + i * 0.6, z, null); a.block = b.id; }
    let spoke = 0, most = 0;
    for (let t = 0; t < 600; t++) { chatterPlay.step!(g, 0.1); spoke += bubbles(g).size ? 1 : 0; most = Math.max(most, bubbles(g).size); }
    expect(spoke).toBeGreaterThan(50); expect(most).toBeLessThanOrEqual(CHATTER.most);
    g.crowd.list = []; chatterPlay.step!(g, 0.1); expect(bubbles(g).size).toBe(0);
  });
  it('let a shout push small talk out, and say what has happened', () => {
    const { g, x, z } = corner(1), all = Array.from({ length: 6 }, (_, i) => g.crowd.make('civ', x + 2 + i * 0.6, z, null));
    chatterPlay.step!(g, 0.3);
    for (const a of all.slice(0, 5)) say(g, a, 'Hm.');
    all[5].mode = 'flee'; chatterPlay.step!(g, 0.3);
    expect(bubbles(g).get(all[5])?.tone).toBe('alarm');
  });
});

describe('walkers', () => {
  it('go round a building instead of through it', () => {
    const { g } = corner(1), lot = g.city.lots.find(l => lotHeight(l) > 3 && l.x1 - l.x0 > 6 && l.z1 - l.z0 > 6)!, b = g.city.blocks[lot.block];
    const z = (lot.z0 + lot.z1) / 2; put(g, lot.x0 - 6, 0.15, z);
    const a = g.crowd.make('civ', lot.x0 - 1, z, null); Object.assign(a, { mode: 'walk', block: b.id, tx: lot.x1 + 1, tz: z });
    let inside = 0;
    for (let t = 0; t < 30 * 60 && a.tx === lot.x1 + 1; t++) { pass(g); if (a.x > lot.x0 + 0.3 && a.x < lot.x1 - 0.3 && a.z > lot.z0 + 0.3 && a.z < lot.z1 - 0.3 && !g.interiors.at(a.x, a.z)) inside++; }
    expect(inside).toBe(0); expect(a.tx === lot.x1 + 1, 'arrived').toBe(false);
  });
});
