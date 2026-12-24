import { describe, expect, it } from 'vitest';
import { admitted, readerLocked } from '../src/game/fob';
import { isLocked } from '../src/game/locks';
import { buyFob, floorOpen, fobPrice, giveFob, hasFob } from '../src/sim/fobs';
import { setScene, tourSim } from '../src/tour/run';
import { CHECKS } from '../src/tour/checks';
import { levelAt, levelY, lockOn, planOf } from '../src/world/interior';
import { generateCity, lotFrame, shopLevel, WALL } from '../src/world/city';
import { fobCabinet, fobFloor, fobFrom } from '../src/world/fobs';
import { street } from './street';

const city = generateCity(1, 9, 'classic', true, false, 'metro', null, true);
const towers = city.lots.filter(l => fobFrom(l) !== null);
const scene = () => { const go = CHECKS.find(c => c.id === 'fobs')!.go!, g = street(0, tourSim(go), false); setScene(g, go); return g; };

describe('fob readers', () => {
  it('are on every skyscraper and some tall buildings, never on low ones', () => {
    expect(city.lots.filter(l => l.crown).every(l => fobFrom(l) !== null)).toBe(true);
    expect(towers.length).toBeGreaterThan(city.lots.filter(l => l.crown).length);
    expect(towers.every(l => l.crown || l.floors >= 9)).toBe(true);
    expect(towers.some(l => fobFrom(l) === 1)).toBe(true); expect(towers.some(l => fobFrom(l)! > 1)).toBe(true);
  });
  it('put a locked door on the stairs of every locked floor and nowhere else, and hang a spare in the building', () => {
    for (const l of towers) {
      const p = planOf(city, l.id);
      for (const level of p.levels) {
        const doors = level.openings.filter(o => o.type === 'stair');
        expect(doors.length, `${l.id} level ${level.n}`).toBe(fobFloor(l, level.n) ? 1 : 0);
        if (doors.length) expect(lockOn(city, l.id, doors[0])?.kind).toBe('fob');
      }
      const c = fobCabinet(p)!; expect(c.level.n).toBeLessThanOrEqual(0); expect(fobFloor(l, c.level.n)).toBe(false);
      expect(c.v).toBeLessThan(lotFrame(l).d - WALL + 0.01);
      if (l.biz && shopLevel(l)) expect(fobFloor(l, 1)).toBe(false);
    }
  });
  it('shut the stairs and lift until the player has a reason to be let in', () => {
    const g = scene(), l = g.interiors.at(g.player.x, g.player.z)!.plan.lot, sim = g.sim;
    expect(fobFrom(l)).toBe(1); expect(hasFob(sim, l.id)).toBe(false);
    expect(g.stops(l.id).filter(s => s.n > 0).some(s => s.shut)).toBe(true);
    expect(g.stops(l.id).filter(s => s.n <= 0).every(s => !s.shut)).toBe(true);
    expect(g.targets().some(t => t.label === 'Call the lift')).toBe(true);

    // On the stairs at a locked floor, and then on the other side of the door.
    Object.assign(g.player, { y: levelY(1) }); g.interiors.update(g.player);
    const o = planOf(g.city, l.id).levels.find(v => v.n === 1)!.openings.find(q => q.type === 'stair')!, f = lotFrame(l);
    const at = (dv: number) => { const [x, z] = f.at(o.u, o.v + dv); Object.assign(g.player, { x, z, y: levelY(1) }); };
    at(0.6); for (let i = 0; i < 4; i++) g.interiors.update(g.player);
    const door = [...g.doors.all.values()].find(d => d.lot === l.id && d.o.type === 'stair' && levelAt(d.y) === 1)!;
    expect(door.closer).toBe(true); expect(isLocked(g, door)).toBe(true);
    at(-0.6); expect(readerLocked(g, door)).toBe(false);
    at(0.6); giveFob(sim, l.id); expect(isLocked(g, door)).toBe(false); expect(g.stops(l.id).some(s => s.shut)).toBe(false);
  });
  it('are sold by the caretaker for cash, and keys to a home in the building do as well', () => {
    const g = scene(), sim = g.sim, l = g.interiors.at(g.player.x, g.player.z)!.plan.lot;
    sim.state.dirty = 0; expect(buyFob(sim, l.id).ok).toBe(false);
    sim.state.dirty = fobPrice(sim, l.id); expect(buyFob(sim, l.id).ok).toBe(true); expect(sim.state.dirty).toBe(0); expect(hasFob(sim, l.id)).toBe(true);
    const other = sim.city.lots.find(q => q.id !== l.id && fobFrom(q) === 1 && !hasFob(sim, q.id))!, unit = [...planOf(sim.city, other.id).units.values()].find(u => u.level > 0)!;
    expect(floorOpen(sim, other.id, unit.level)).toBe(false);
    sim.state.x.street.loot.push({ kind: 'keys', from: 0, place: unit.place }); expect(floorOpen(sim, other.id, unit.level)).toBe(true);
  });
  it('never keep the player from what is theirs, in a save from before there were fobs', () => {
    const g = scene(), sim = g.sim;
    sim.state.dirty = 1e6; sim.state.bank = 1e6;
    const l = sim.city.lots.find(q => fobFrom(q) === 1 && !hasFob(sim, q.id))!, unit = [...planOf(sim.city, l.id).units.values()].find(u => u.level > 1 && sim.buyFlat(u.place, true).ok)!;
    expect(unit).toBeDefined();
    delete (sim.state.x as Partial<typeof sim.state.x>).fobs;
    const loaded = street(0, new (sim.constructor as typeof import('../src/sim/sim').Sim)(JSON.parse(JSON.stringify(sim.state))), false);
    expect(loaded.sim.state.x.fobs.have).toEqual([]);
    for (const n of [1, unit.level]) expect(admitted(loaded, l.id, n)).toBe(true);
  });
});
