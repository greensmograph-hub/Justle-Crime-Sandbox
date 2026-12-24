import { describe, expect, it, vi } from 'vitest';
import { HANDSALE, saleRisk, sold, streetPlay } from '../src/game/street';
import { SIDEWALK } from '../src/world/city';
import { put, street } from './street';

const g = street(7920), DT = 0.5;
const b = g.city.blocks.find(q => q.x1 - q.x0 > 60)!, z = b.z0 + SIDEWALK / 2, x = b.x0 + 14;
/** The player and a buyer on an open pavement, with this many people standing by. */
function scene(by = 0, cop = -1) {
  put(g, x, 0.15, z); g.wanted = 0; streetPlay.home!(g);
  const buyer = g.crowd.make('civ', x + 1.2, z, null);
  for (let i = 0; i < by; i++) g.crowd.make('civ', x + 3 + i, z, null);
  if (cop >= 0) g.crowd.make('cop', x + cop, z, null);
  return buyer;
}
const wait = (s: number) => { for (let t = 0; t < s; t += DT) streetPlay.step!(g, DT); };
const sell = (buyer: ReturnType<typeof scene>, roll: number) => { const risk = saleRisk(g, buyer, 'weed'), r = vi.spyOn(Math, 'random').mockReturnValue(roll); sold(g, risk); r.mockRestore(); return risk; };

describe('a small sale in the street', () => {
  it('brings nobody when only the buyer is there', () => {
    expect(sell(scene(), 0).level).toBe('none');
    wait(60); expect(g.wanted).toBe(0);
  });
  it('can be rung in by somebody watching, with time before anybody comes', () => {
    expect(sell(scene(1), 0).level).toBe('low');
    expect(g.wanted).toBe(0); wait(10); expect(g.wanted).toBe(0);
    wait(HANDSALE.wait); expect(g.wanted).toBe(1);
  });
  it('brings no extra officers, unless something worse happens', () => {
    const cops = () => { g.crowd.list = []; const { populate } = Object.getPrototypeOf(g.crowd) as { populate(this: unknown): void }; for (let i = 0; i < 40; i++) populate.call(g.crowd); return g.crowd.list.filter(a => a.kind === 'cop').length; };
    sell(scene(1), 0); wait(HANDSALE.wait + 1); expect(g.wanted).toBe(1); expect(g.petty).toBe(true);
    const few = cops(); g.setWanted(1); expect(g.petty).toBe(false); expect(cops()).toBeGreaterThan(few);
  });
  it('is forgotten once the player has left', () => {
    sell(scene(3), 0); g.player.x += HANDSALE.clear + 5; wait(HANDSALE.wait * 2);
    expect(g.wanted).toBe(0);
    g.player.x = x; wait(HANDSALE.wait * 2); expect(g.wanted).toBe(0);
  });
  it('often goes unreported', () => {
    sell(scene(3), 0.99); wait(60); expect(g.wanted).toBe(0);
  });
  it('is trouble at once in front of an officer', () => {
    expect(sell(scene(0, 4), 0.99).level).toBe('seen');
    expect(g.wanted).toBe(1);
  });
});
