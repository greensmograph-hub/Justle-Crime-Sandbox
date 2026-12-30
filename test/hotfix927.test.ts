import { describe, expect, it } from 'vitest';
import { Sim } from '../src/sim/sim';
import { streetAt } from '../src/world/address';
import { awaitedIn, expectAt, homeLotOf, livesAt } from '../src/sim/visits';

describe('0.92.7 hotfixes: streetAt & awaitedIn', () => {
  it('returns a street or intersection name for any city position', () => {
    const sim = new Sim(101);
    const c = sim.city.corners[0];
    const onCorner = streetAt(sim.city, c.x, c.z);
    expect(onCorner).toContain('&');
    const midX = sim.city.roadX[1];
    const midZ = (sim.city.roadZ[0] + sim.city.roadZ[1]) / 2;
    const onStreet = streetAt(sim.city, midX, midZ);
    expect(onStreet).toMatch(/St$/);
    expect(onStreet).not.toContain('&');
  });

  it('temporarily opens a building via awaitedIn while an introduced ped is expecting the player', () => {
    const sim = new Sim(202);
    const ped = sim.state.people.find(p => p.job === 'street' && !p.crew && livesAt(sim, p) !== null)!;
    expect(ped).toBeTruthy();
    const lot = homeLotOf(sim, ped);
    expect(awaitedIn(sim, lot)).toBe(false);

    expectAt(sim, ped);
    expect(awaitedIn(sim, lot)).toBe(true);

    // Once the 36-hour visit window expires, the building locks again.
    sim.state.x.visits.waiting[ped.id].until = sim.now() - 0.1;
    expect(awaitedIn(sim, lot)).toBe(false);
  });
});
