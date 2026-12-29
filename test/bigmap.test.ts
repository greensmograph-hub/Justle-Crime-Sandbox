import { describe, expect, it } from 'vitest';
import { addPin, MAX_PINS } from '../src/ui/bigmap';
import { Sim } from '../src/sim/sim';
import { setUpScenario } from '../src/game/scenarios';
import { lotOf } from '../src/world/city';
import { knownCrew, seeCrew, seeGang, seenHolder } from '../src/sim/unlocks';
import { crewAt } from '../src/sim/rivals';
import { GANGS } from '../src/sim/data';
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

describe('city map turf visibility and persistence', () => {
  it('keeps player turf active on homeUnit scenarios from day 1 through day 5 without ghost turf', () => {
    const sim = new Sim(42, { rivals: 0 });
    const oldHomeCorner = sim.city.lots[sim.city.home].corner;
    setUpScenario(sim, 'new-blood', 'quick');
    const homeUnit = sim.state.x.scenario.homeUnit!;
    expect(homeUnit).toBeGreaterThanOrEqual(1000);
    const homeCorner = sim.city.lots[lotOf(homeUnit)].corner;

    expect(sim.control(homeCorner)).toBe(0);
    expect(seenHolder(sim, homeCorner)).toBe(0);
    if (oldHomeCorner !== homeCorner) expect(sim.control(oldHomeCorner)).toBe(-1);

    // Advance 4 full days: player turf must never disappear in the Day 2-4 dead zone.
    for (let d = 0; d < 4; d++) {
      sim.advance(24);
      expect(sim.control(homeCorner)).toBe(0);
      expect(seenHolder(sim, homeCorner)).toBe(0);
    }

    // Loading a pre-fix save where homeUnit influence had fallen below 2.5 recovers turf on load.
    const snap = JSON.parse(JSON.stringify(sim.snapshot()));
    snap.influence[homeCorner][0] = 1.2;
    const reloaded = new Sim(snap);
    expect(reloaded.control(homeCorner)).toBe(0);
    expect(seenHolder(reloaded, homeCorner)).toBe(0);
  });

  it('respects fog of war for rival gangs and corner crews, revealing turf once discovered', () => {
    const sim = new Sim(42, { rivals: 0 });
    // Undiscovered gangs are hidden by seenHolder, then shown once seeGang runs.
    for (const g of GANGS) {
      const gangCorners = sim.city.corners.filter(c => sim.control(c.id) === g);
      expect(gangCorners.length).toBeGreaterThan(0);
      expect(seenHolder(sim, gangCorners[0].id)).toBe(-1);
      seeGang(sim, g, false);
      expect(seenHolder(sim, gangCorners[0].id)).toBe(g);
    }
    // Undiscovered corner crews are not known until seeCrew is called.
    const crew = sim.state.x.rivals.crews.find(c => !c.hustle && c.state === 'here')!;
    expect(crewAt(sim, crew.corner)).toBeTruthy();
    expect(knownCrew(sim, crew.corner)).toBe(false);
    seeCrew(sim, crew.corner);
    expect(knownCrew(sim, crew.corner)).toBe(true);
  });
});
