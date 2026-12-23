import { describe, expect, it } from 'vitest';
import { rescuePlay, wrong } from '../src/game/rescue';
import { SIDEWALK } from '../src/world/city';
import { officer, pass, put, street } from './street';

const g = street(7920), DT = 1 / 30;
g.hurtPlayer = () => {};
const b = g.city.blocks.find(q => q.x1 - q.x0 > 40)!, z = b.z0 + SIDEWALK / 2, x = b.x0 + 14;
function scene(away: number, weapon = 0) {
  put(g, x, 0.15, z); g.wanted = 0; g.weapon = weapon; rescuePlay.home!(g);
  const goon = g.crowd.goon(x + 1.3, z, 1, -1); goon.mode = 'fight'; goon.fists = true;
  return { goon, cop: officer(g, away) };
}
function until(limit: number, done: () => boolean) { for (let t = 0; t < limit; t += DT) { pass(g, DT); rescuePlay.step!(g, DT); if (done()) return t; } return null; }

describe('the police step in', () => {
  it('when somebody attacks a player who has done nothing', () => {
    const { goon } = scene(20);
    expect(until(30, () => goon.mode !== 'fight')).not.toBeNull();
    expect(g.wanted).toBe(0);
    until(20, () => false); expect(goon.mode).not.toBe('fight');
  });
  it('and officers go back to the beat afterwards', () => {
    const { goon, cop } = scene(20);
    until(30, () => goon.mode !== 'fight'); expect(until(40, () => !cop.after)).not.toBeNull(); expect(cop.kept).toBeUndefined();
  });
  it('but not for one who hit them first', () => {
    const { goon, cop } = scene(12); wrong(g, goon);
    until(5, () => false); expect(cop.after).toBeUndefined();
  });
  it('nor for one with a weapon out', () => {
    const { cop } = scene(12, 1);
    until(5, () => false); expect(cop.after).toBeUndefined();
  });
});
