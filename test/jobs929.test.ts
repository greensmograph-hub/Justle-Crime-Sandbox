import { describe, expect, it } from 'vitest';
import { Sim } from '../src/sim/sim';
import { entries } from '../src/ui/jobs';
import { expectAt, livesAt } from '../src/sim/visits';
import type { Game } from '../src/game/game';

function fakeGame(sim: Sim): Game {
  return { sim, city: sim.city, waypoint: null } as unknown as Game;
}

describe('0.92.9 Jobs menu unified marker chips', () => {
  it('tracks introduced peds and recruit meetups as job chips until seen', () => {
    const sim = new Sim(404);
    const ped = sim.state.people.find(p => p.job === 'street' && !p.crew && livesAt(sim, p) !== null)!;
    expectAt(sim, ped);
    const g = fakeGame(sim);

    const list = entries(g);
    const chip = list.find(e => e.id === `v${ped.id}`);
    expect(chip).toBeTruthy();
    expect(chip!.work.kind).toBe('meet');
    expect(chip!.at).toBeTruthy();

    // Once met/seen, the chip clears cleanly from the Jobs list.
    sim.state.x.visits.waiting[ped.id].seen = true;
    expect(entries(g).find(e => e.id === `v${ped.id}`)).toBeUndefined();
  });

  it('tracks active gang war flashpoints and cartel pickups as job chips', () => {
    const sim = new Sim(505);
    const g = fakeGame(sim);
    const lot = sim.city.lots[0].id;
    sim.state.x.war.now = { gang: 1, day: sim.state.day, score: 0, flash: { corner: 0, lot, gang: 1, until: sim.now() + 12, done: false } } as never;
    sim.state.x.cartel.brick.ship = [{ id: 1, n: 3, spot: { x: 10, z: 20, lot }, until: sim.now() + 24 }] as never;

    const list = entries(g);
    expect(list.some(e => e.work.kind === 'war')).toBe(true);
    expect(list.some(e => e.work.kind === 'pickup')).toBe(true);
  });
});
