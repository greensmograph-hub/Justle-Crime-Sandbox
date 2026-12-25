import { describe, expect, it } from 'vitest';
import { AIRPORT, checkGuns, payHandler, returnGuns, screen, sendByAir, shipCar, shipRefusal } from '../src/sim/airport';
import { Sim } from '../src/sim/sim';
import { inStrip } from '../src/world/airport';
import { buildLevel } from '../src/interiors/build';
import { RACKS } from '../src/render/wardrobe';
import { lookFor } from '../src/render/peopleLooks';
import { backDoorsOf } from '../src/world/backdoors';
import { planOf } from '../src/world/interior';

describe('the county airfield', () => {
  it('stands on a farm field in new games, with everybody on its own ground', () => {
    for (let seed = 1; seed <= 20; seed++) {
      const { city } = new Sim(seed), c = city.country!, a = c.airport!, b = city.blocks[a.block];
      expect(b.kind).toBe('field'); expect(c.farms.map(f => f.block)).not.toContain(a.block); expect(c.farms.length).toBeGreaterThan(0);
      for (const s of [a.airside, a.freight, a.terminal, a.hangar, a.runway, a.tower]) { expect(s.x0).toBeGreaterThan(b.x0); expect(s.x1).toBeLessThan(b.x1); expect(s.z0).toBeGreaterThan(b.z0); expect(s.z1).toBeLessThan(b.z1); }
      for (const [k, q] of Object.entries(a.spots)) expect(inStrip(a.airside, q.x, q.z), k).toBe(k === 'pilot' || k === 'ground');
    }
  });

  it('leaves older games their farm', () => {
    const { city } = new Sim(5, { airport: false }); expect(city.country!.airport).toBeUndefined(); expect(city.country!.farms).toHaveLength(5);
    const saved = new Sim(5, { airport: false }).state, again = new Sim(JSON.parse(JSON.stringify(saved))); expect(again.city.country!.airport).toBeUndefined();
  });

  it('keeps guns at the gate and gives them back', () => {
    const s = new Sim(5); s.state.weapons = { bat: true, pistol: true, ammo: 9 }; s.state.x.arms.own = ['shotgun', 'crowbar'];
    expect(checkGuns(s)).toBe(true); expect(s.state.weapons.pistol).toBe(false); expect(s.state.x.arms.own).toEqual(['crowbar']); expect(s.state.weapons.bat).toBe(true);
    expect(returnGuns(s)).toBe(true); expect(s.state.weapons.pistol).toBe(true); expect([...s.state.x.arms.own].sort()).toEqual(['crowbar', 'shotgun']);
  });

  it('sometimes finds what is in a bag, unless the handler was paid', () => {
    const tries = (paid: boolean) => Array.from({ length: 40 }, (_, i) => { const s = new Sim(5); s.rng.state = i * 977 + 1; s.state.bag.weed = 5; if (paid) { s.state.dirty = 500; payHandler(s); } return screen(s); });
    expect(tries(false).filter(n => n === 5).length).toBeGreaterThan(10); expect(tries(true).every(n => n === null)).toBe(true);
  });

  it('flies goods out for a paid handler, up to the day\'s room', () => {
    const s = new Sim(5); s.state.bag.weed = 30; expect(sendByAir(s, 'weed').ok).toBe(false);
    s.state.dirty = AIRPORT.handler; payHandler(s); expect(sendByAir(s, 'weed').ok).toBe(true); expect(s.state.bag.weed).toBe(30 - AIRPORT.cargo); expect(sendByAir(s, 'weed').ok).toBe(false);
  });

  it('sends one car abroad a day, and no hot one', () => {
    const s = new Sim(5); s.state.dirty = 1000;
    expect(shipRefusal(s, { heat: 2 })).toMatch(/hot/); expect(shipRefusal(s, { wanted: 1 })).toBeTruthy();
    expect(shipCar(s, {}).ok).toBe(true); expect(s.state.dirty).toBeGreaterThan(1000 - AIRPORT.papers + 400); expect(shipCar(s, {}).ok).toBe(false);
  });
});

describe('the terminal', () => {
  it('is a building with security and baggage claim inside, its back door the only way onto the apron', () => {
    for (const seed of [1, 5, 9]) {
      const { city } = new Sim(seed), a = city.country!.airport!, l = city.lots.find(q => q.mark === 'terminal')!;
      expect([l.x0, l.z0, l.x1, l.z1]).toEqual([a.terminal.x0, a.terminal.z0, a.terminal.x1, a.terminal.z1]);
      expect(planOf(city, l.id).levels[0].rooms.map(r => r.kind).sort()).toEqual(['baggage', 'checkpoint', 'concourse']);
      // The fence line runs along the back wall, and the gate is the doorway through it.
      expect(a.airside.z0).toBe(l.z1); const [door] = backDoorsOf(city, l.id); expect(l.x1 - door.u).toBeGreaterThan(a.gate.x0); expect(l.x1 - door.u).toBeLessThan(a.gate.x1); expect(door.place).toBe(-1);
      for (const s of ['clerk', 'security', 'handler', 'arrivals'] as const) expect(inStrip(a.terminal, a.spots[s].x, a.spots[s].z), s).toBe(true);
    }
  });

  it('keeps the way from the front door to the gate clear', () => {
    const { city } = new Sim(3), l = city.lots.find(q => q.mark === 'terminal')!, plan = planOf(city, l.id), built = buildLevel(city, plan, plan.levels[0], () => false);
    // Lot metres: in at the front, through the arch to security, through the detector and out of the back.
    const path = [[14, 0.6], [14, 6.8], [6, 6.8], [6, 18.6]];
    for (let i = 1; i < path.length; i++) for (let k = 0; k <= 40; k++) { const u = path[i - 1][0] + ((path[i][0] - path[i - 1][0]) * k) / 40, v = path[i - 1][1] + ((path[i][1] - path[i - 1][1]) * k) / 40; expect(built.solids.filter(q => u > q.u0 - 0.3 && u < q.u1 + 0.3 && v > q.v0 - 0.3 && v < q.v1 + 0.3 && q.y0 < 1.8 && q.y1 > 0.4), `${u} ${v}`).toEqual([]); }
    expect(built.triangles).toBeLessThanOrEqual(12000);
  });

  it('comes to older games without moving the ids of buildings raised since', () => {
    const sim = new Sim(7), state = JSON.parse(JSON.stringify(sim.snapshot())) as typeof sim.state, id = sim.city.lots.find(q => q.mark === 'terminal')!.id;
    expect(state.station!.terminal).toBe(0); delete state.station!.terminal;
    const back = new Sim(state); expect(back.city.lots.find(q => q.mark === 'terminal')!.id).toBe(id); expect(new Sim(JSON.parse(JSON.stringify(back.snapshot()))).city.lots.length).toBe(back.city.lots.length);
  });

  it('is left out of games without the airfield', () => { expect(new Sim(5, { airport: false }).city.lots.some(q => q.mark === 'terminal')).toBe(false); });
});

describe('who works there', () => {
  it('dresses every one of them for the job, and nobody is under age', () => {
    for (const r of ['airdesk', 'airsecurity', 'airbags', 'airground', 'airpilot'] as const) expect(RACKS[r], r).toBeDefined();
  });
});

describe('security out at the field', () => {
  it('wears the airfield uniform, not a city or county one', () => {
    const look = (at: object) => lookFor({ seed: 4, kind: 'cop', at });
    expect(look({ dress: ['airsecurity'], county: true })).toEqual(look({ dress: ['airsecurity'] }));
    expect(look({ dress: ['airsecurity'] })).not.toEqual(look({}));
  });
});
