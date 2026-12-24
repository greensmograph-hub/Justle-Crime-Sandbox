import { outOfTown } from '../src/world/country';
import { describe, expect, it } from 'vitest';
import { spots } from '../src/game/politics';
import { officeAt, officeOf } from '../src/sim/council';
import { cityHall, hallName } from '../src/sim/politics';
import { isHideout } from '../src/sim/rivals';
import { Sim } from '../src/sim/sim';
import { generateCity, lotOf, onLot } from '../src/world/city';
import { placeLevel, planOf } from '../src/world/interior';

describe('City Hall', () => {
  it('stands on its own square, with nothing in the way and everybody else where they were', () => {
    const s = new Sim(23), hall = cityHall(s)!; expect(hall.mark).toBe('cityhall'); expect(hallName(s)).toBe('City Hall');
    expect(s.city.lots.filter(l => l !== hall && l.x0 < hall.x1 && l.x1 > hall.x0 && l.z0 < hall.z1 && l.z1 > hall.z0)).toEqual([]);
    expect([...s.city.props, ...s.city.parked].filter(p => onLot(hall, p.x, p.z))).toEqual([]);
    expect(hall.id).toBe(s.city.lots.filter(l => l.mark !== 'precinct' && l.mark !== 'substation' && !outOfTown(s.city, l.x0)).length - 1);
    expect(planOf(s.city, hall.id).levels[0].rooms.map(r => r.kind)).toEqual(['rotunda', 'office', 'chamber', 'executive']);
  });
  it('is built in nearly every full size city', () => {
    let none = 0; for (const map of ['classic', 'coast', 'river', 'forks', 'islands', 'hills'] as const) for (let seed = 1; seed <= 20; seed++) if (!generateCity(seed, 7, map, true, true).lots.some(l => l.mark === 'cityhall')) none++;
    expect(none).toBeLessThan(6);
  });
});

describe('council offices', () => {
  it('give every ward a room of its own that nobody else can have', () => {
    for (let seed = 1; seed <= 12; seed++) {
      const s = new Sim(seed);
      for (const d of s.city.districts) {
        const p = officeOf(s, d.id); expect(p, `seed ${seed} ward ${d.id}`).toBeGreaterThan(0); expect(s.district(lotOf(p))).toBe(d.id);
        expect(officeAt(s, p)).toBe(d.id); expect(isHideout(s, p)).toBe(true); expect(s.bizAt(p)).toBeFalsy();
        expect(planOf(s.city, lotOf(p)).levels.find(l => l.n === placeLevel(s.city, p))!.openings.some(o => o.type === 'unit' && o.place === p)).toBe(true);
      }
    }
  });
  it('are where the seat holder is found, and stay the same in a saved game', () => {
    const s = new Sim(23); s.state.hour = 12; const l = s.city.lots[lotOf(officeOf(s, 0))];
    const q = spots(s, l.x0, l.z0, () => true).find(v => v.key === 'c0:0')!; expect(q.office).toBe(officeOf(s, 0)); expect(onLot(l, q.x, q.z)).toBe(true);
    const again = new Sim(JSON.parse(JSON.stringify(s.state))); expect(again.state.x.council.offices).toEqual(s.state.x.council.offices);
  });
  it('are given to a game saved before there were any', () => {
    const s = new Sim(23), old = JSON.parse(JSON.stringify(s.state)); delete old.x.council;
    const again = new Sim(old); expect(again.state.x.council.offices.length).toBe(again.city.districts.length); expect(officeOf(again, 0)).toBeGreaterThan(0);
  });
});
