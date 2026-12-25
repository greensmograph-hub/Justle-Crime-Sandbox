import { describe, expect, it } from 'vitest';
import { Sim } from '../src/sim/sim';
import { mountOnWalls, onWall, wallSpot } from '../src/sim/wallfit';
import { furnish } from '../src/tour/stage';

describe('key fob locks on walls', () => {
  it('take the nearest wall that has room', () => {
    const s = new Sim(7), lot = s.home().lot, spot = wallSpot(s, lot, 'fobdoor', 4, 4)!;
    expect(spot).not.toBeNull(); expect(s.fits(lot, 'fobdoor', spot.u, spot.v, spot.rot)).toBe(true); expect(onWall(s, lot, 'fobdoor', spot.u, spot.v, spot.rot)).toBe(true);
  });
  it('move to a wall in a save where they stood in the room', () => {
    const s = new Sim(7), lot = s.home().lot, f = furnish(s, lot, 'fobdoor')!;
    expect(onWall(s, lot, 'fobdoor', f.u, f.v, f.rot)).toBe(true);
    f.u += f.rot % 2 ? (f.rot === 1 ? -0.8 : 0.8) : 0; f.v += f.rot % 2 ? 0 : f.rot === 0 ? 0.8 : -0.8;
    expect(onWall(s, lot, 'fobdoor', f.u, f.v, f.rot)).toBe(false); mountOnWalls(s); expect(onWall(s, lot, 'fobdoor', f.u, f.v, f.rot)).toBe(true);
  });
});
