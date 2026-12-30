import { describe, expect, it } from 'vitest';
import { Sim } from '../src/sim/sim';
import { streetAt } from '../src/world/address';
import { awaitedIn, expectAt, homeLotOf, livesAt, meetingLot, meetingVenue, whereToMeet } from '../src/sim/visits';

describe('0.92.7 & 0.92.8 hotfixes: streetAt, awaitedIn, and public meetups', () => {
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

  it('temporarily opens a building via awaitedIn for home visits and expires cleanly', () => {
    const sim = new Sim(202);
    const ped = sim.state.people.find(p => p.job === 'street' && !p.crew && livesAt(sim, p) !== null)!;
    expect(ped).toBeTruthy();
    const lot = homeLotOf(sim, ped);
    expect(awaitedIn(sim, lot)).toBe(false);

    sim.state.x.visits.waiting[ped.id] = { until: sim.now() + 36, seen: false };
    expect(awaitedIn(sim, lot)).toBe(true);

    sim.state.x.visits.waiting[ped.id].until = sim.now() - 0.1;
    expect(awaitedIn(sim, lot)).toBe(false);
  });

  it('assigns open public meetup venues for introduced peds and pins the venue', () => {
    const sim = new Sim(303);
    sim.state.hour = 13; // midday so diners/shops are open
    const peds = sim.state.people.filter(p => p.job === 'street' && !p.crew && livesAt(sim, p) !== null).slice(0, 20);
    let publicCount = 0;
    for (const p of peds) {
      expectAt(sim, p);
      const v = meetingVenue(sim, p);
      if (v !== null) {
        publicCount++;
        const b = sim.bizAt(v);
        expect(b).toBeTruthy();
        expect(sim.afterHours(b!)).toBe(false);
        expect(meetingLot(sim, p)).toBe(v);
        expect(whereToMeet(sim, p)?.public).toBe(true);
      }
    }
    expect(publicCount).toBeGreaterThan(0);
  });
});
