import { describe, expect, it } from 'vitest';
import { lookFor } from '../src/render/peopleLooks';
import { Sim, type State } from '../src/sim/sim';
import { BARN_DOOR, baysIn, openBarn, type Lot } from '../src/world/city';
import { barnFixed, floorFree, planOf } from '../src/world/interior';

const SEEDS = [1, 7, 11, 23];
const barns = (s: Sim) => s.city.lots.filter(l => l.barn);
/** Half metre squares of a barn where something a metre square could stand. */
const free = (s: Sim, l: Lot) => { const r = planOf(s.city, l.id).levels[0].rooms[0]; let n = 0; for (let u = r.u0 + 0.1; u + 1 < r.u1; u += 0.5) for (let v = r.v0 + 0.1; v + 1 < r.v1; v += 0.5) if (floorFree(s.city, l.id, { u0: u, v0: v, u1: u + 1, v1: v + 1 })) n++; return n / 4; };
const reload = (s: Sim, change: (st: State) => void = () => {}) => { const st = structuredClone(s.snapshot()); change(st); return new Sim(st); };

describe('barns', () => {
  it('are one open floor with wide doors, in every county', () => {
    for (const seed of SEEDS) {
      const s = new Sim(seed); expect(barns(s).length).toBeGreaterThan(0);
      for (const l of barns(s)) {
        const p = planOf(s.city, l.id), [r] = p.levels[0].rooms;
        expect(p.levels.length).toBe(1); expect(p.levels[0].rooms.length).toBe(1); expect(p.basement).toBe(false);
        expect([r.barn, r.kind, r.place]).toEqual([true, 'warehouse', l.id]); expect(baysIn(l)[0].w).toBe(BARN_DOOR);
        expect([...p.units.keys()]).toEqual([l.id]);
      }
    }
  });

  it('keep the stairs and stalls clear and leave plenty of floor for racks and planters', () => {
    for (const seed of SEEDS) {
      const s = new Sim(seed);
      for (const l of barns(s)) {
        const r = planOf(s.city, l.id).levels[0].rooms[0], fixed = barnFixed(l, r);
        for (const q of fixed.all) expect(floorFree(s.city, l.id, { u0: q.u0 + 0.1, v0: q.v0 + 0.1, u1: q.u0 + 0.6, v1: q.v0 + 0.6 })).toBe(false);
        expect(free(s, l)).toBeGreaterThan((r.u1 - r.u0) * (r.v1 - r.v0) * 0.45);
      }
    }
  });

  it('stay open for one bought in a new game', () => {
    const s = new Sim(7), l = barns(s)[0]; s.state.bank = 1e6; expect(s.buyFlat(l.id, true).ok).toBe(true);
    const after = reload(s); expect(openBarn(after.city.lots[l.id])).toBe(true); expect(after.state.x.layout!.barns).toEqual([]);
  });

  it('are left as they were in an older save wherever the player has something', () => {
    const s = new Sim(7), [mine, other] = barns(s); expect(other).toBeDefined(); s.state.bank = 1e6; s.buyFlat(mine.id, true);
    s.state.furn.push({ id: s.state.nextId++, kind: 'shelf', lot: mine.id, u: 3, v: 3, rot: 0, load: {}, left: 0, done: 0 });
    const after = reload(s, st => { delete st.x.layout!.barns; }), at = (l: Lot) => after.city.lots[l.id];
    expect(openBarn(at(mine))).toBe(false); expect(openBarn(at(other))).toBe(true);
    expect(planOf(after.city, mine.id).units.has(mine.id)).toBe(true); expect(planOf(after.city, mine.id).basement).toBe(true);
    expect(after.state.furn.some(f => f.lot === mine.id && f.u === 3 && f.v === 3)).toBe(true);
    // And it stays that way from then on.
    expect(openBarn(reload(after).city.lots[mine.id])).toBe(false);
  });
});

describe('who is who out in the county', () => {
  const seeds = Array.from({ length: 60 }, (_, i) => i * 977 + 5);

  it('dresses the sheriff\'s people in tan with a wide hat, unlike a city officer', () => {
    for (const seed of seeds) {
      const here = lookFor({ seed, kind: 'cop', at: { county: true } }), town = lookFor({ seed, kind: 'cop' });
      expect([here.top, here.hat]).toEqual(['deputy', 'cowboy']); expect(town.top).not.toBe('deputy'); expect(town.hat).not.toBe('cowboy');
    }
    expect(lookFor({ seed: 3, kind: 'cop', role: 'sergeant', at: { county: true } }).top).toBe('deputy');
  });

  it('dresses bikers in patched vests, no two of them quite alike', () => {
    const looks = seeds.map(seed => lookFor({ seed, kind: 'civ', at: { dress: ['biker'] } }));
    for (const k of looks) { expect(['kutte', 'kutteshirt', 'cutoff']).toContain(k.top); expect(k.print).toBe('patch'); expect(['boot', 'combat', 'cowboy', 'heelboot']).toContain(k.shoe); }
    expect(new Set(looks.map(k => `${k.top} ${k.topColor} ${k.hat} ${k.bottomColor}`)).size).toBeGreaterThan(20);
    expect(looks.some(k => k.beard > 0.7)).toBe(true); expect(looks.every(k => k.ink > 0)).toBe(true);
  });
});
