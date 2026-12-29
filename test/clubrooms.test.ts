import { describe, expect, it } from 'vitest';
import { Colliders, STEP } from '../src/game/physics';
import { buildLevel } from '../src/interiors/build';
import { FURN } from '../src/sim/data';
import { Sim } from '../src/sim/sim';
import { generateCity, lotFrame, type City, type Lot } from '../src/world/city';
import { BALCONY, cellarClub, clubFixed, floorFree, levelY, placeY, planOf, unitOf } from '../src/world/interior';
import { MAX_PEOPLE, MAX_SOLIDS, MAX_TRIANGLES } from './budget.test';

const SEEDS = [1, 2, 3, 7920];
const clubsOf = (c: City) => c.lots.filter(l => !l.nightspot && unitOf(c, cellarClub(l.id))).map(l => {
  const level = planOf(c, l.id).levels.find(v => v.n === -1)!; return { c, l, level, room: level.rooms.find(r => r.kind === 'club')! };
});
const ALL = SEEDS.flatMap(s => clubsOf(generateCity(s)));

/** Walks a grid over the club floor from the corridor, round walls and furniture, with doors open. */
function reach(l: Lot, c: City, bare: boolean) {
  const plan = planOf(c, l.id), v = plan.levels.find(q => q.n === -1)!, built = buildLevel(c, plan, v, () => bare), solid = built.solids.filter(s => s.y1 > v.y + 0.45 && s.y0 < v.y + 1.6);
  const { w, d } = lotFrame(l), G = 0.15, R = 0.25, nu = Math.ceil(w / G), nv = Math.ceil(d / G), free = (i: number, j: number) => { const u = i * G, q = j * G; return u > 0 && q > 0 && u < w && q < d && solid.every(s => u <= s.u0 - R || u >= s.u1 + R || q <= s.v0 - R || q >= s.v1 + R); };
  // From the corridor, just outside the club's door.
  const room = v.rooms.find(r => r.kind === 'club')!, door = v.openings.find(o => o.type === 'inner' && Math.abs(o.v - room.v1) < 0.3)!, start = [Math.round(door.u / G), Math.round((door.v + 0.45) / G)], todo = [start], seen = new Set([start[0] + start[1] * nu]);
  while (todo.length) { const [i, j] = todo.pop()!; for (const [a, b] of [[i + 1, j], [i - 1, j], [i, j + 1], [i, j - 1]]) if (a >= 0 && b >= 0 && a < nu && b < nv && !seen.has(a + b * nu) && free(a, b)) { seen.add(a + b * nu); todo.push([a, b]); } }
  return { built, has: (u: number, q: number) => [...seen].some(k => Math.hypot((k % nu) * G - u, Math.floor(k / nu) * G - q) < 0.3) };
}

describe('cellar clubs', () => {
  it('come in one storey and two', () => {
    const two = ALL.filter(q => q.room.deck);
    expect(two.length).toBeGreaterThan(ALL.length / 6); expect(two.length).toBeLessThan(ALL.length * 0.7);
    for (const q of ALL) expect(q.level.y).toBeCloseTo(q.room.deck ? levelY(-1) - 2.4 : levelY(-1));
  });
  it('have a washroom and stairs that can be reached, within budget', () => {
    const bad: string[] = [];
    for (const { c, l, level, room } of ALL) for (const bare of [false, true]) {
      const { built, has } = reach(l, c, bare), fixed = clubFixed(l, room), at = `${c.seed}/${l.id} ${room.deck ? 'two' : 'one'}${bare ? ' bare' : ''}`;
      // The long counter should have an accessible customer side, even with wall equipment.
      if (!bare && !l.salt) {
        const counter = built.solids.find(s => Math.abs(s.y1 - level.y - 1.08) < 0.001 && s.u1 - s.u0 > 2 && Math.abs(s.v0 - room.v0 - 1.3) < 0.01);
        if (!counter) bad.push(`${at}: missing bar`);
        else if (!has((counter.u0 + counter.u1) / 2, counter.v1 + 0.65)) bad.push(`${at}: bar shut off`);
      }
      if (!has(fixed.wash!.u1 - 0.7, fixed.wash!.v1 - 0.8)) bad.push(`${at}: washroom shut off`);
      if (fixed.stairs && !has((fixed.stairs.u0 + fixed.stairs.u1) / 2, fixed.stairs.v1 + 0.45)) bad.push(`${at}: stairs shut off`);
      if (built.triangles > MAX_TRIANGLES || built.solids.length > MAX_SOLIDS || built.people.length > MAX_PEOPLE) bad.push(`${at}: ${built.triangles} triangles, ${built.solids.length} solids, ${built.people.length} people`);
      expect(level.n).toBe(-1);
    }
    expect(bad.slice(0, 10)).toEqual([]);
  });
  it('let a player walk up to the balcony and back', () => {
    for (const { c, l, level, room } of ALL.filter(q => q.room.deck)) {
      const w = new Colliders(); for (const s of buildLevel(c, planOf(c, l.id), level, () => false).solids) w.add(s.u0, s.v0, s.u1, s.v1, s.y0, s.y1);
      const s = clubFixed(l, room).stairs!, u = (s.u0 + s.u1) / 2;
      const walk = (from: number[], to: number[], y: number) => {
        // Lot coordinates, as the solids are.
        const q = { x: from[0], y, z: from[1] };
        for (let t = 0; t < 600 && Math.hypot(to[0] - q.x, to[1] - q.z) > 0.1; t++) { const d = Math.hypot(to[0] - q.x, to[1] - q.z); q.x += ((to[0] - q.x) / d) * 0.05; q.z += ((to[1] - q.z) / d) * 0.05; w.resolve(q, 0.35, q.y, STEP); q.y = w.top(q.x, q.z, q.y, -9, STEP); }
        return q;
      };
      const up = walk([u, s.v1 + 0.45], [u, room.v0 + BALCONY - 0.8], level.y); expect(up.y, `${c.seed}/${l.id} up`).toBeCloseTo(level.y + room.deck!, 1);
      const down = walk([u, room.v0 + BALCONY - 0.8], [u, s.v1 + 0.45], up.y); expect(down.y, `${c.seed}/${l.id} down`).toBeCloseTo(level.y, 1);
    }
  });
  it('take no furniture where the washroom and stairs are', () => {
    const c = generateCity(7920);
    for (const { l, room } of clubsOf(c)) for (const r of Object.values(clubFixed(l, room))) if (r) expect(floorFree(c, cellarClub(l.id), { u0: r.u0 + 0.1, u1: r.u1 - 0.1, v0: r.v0 + 0.1, v1: r.v1 - 0.1 })).toBe(false);
  });
});

describe('clubs in games saved before washrooms and balconies', () => {
  /** A cellar that would now be two storeys, bought, with one piece in it, saved the old way. */
  function old(corner: boolean) {
    const s = new Sim(7920), { l, room } = clubsOf(s.city).find(q => q.room.deck)!, lot = cellarClub(l.id); s.state.bank = 10000; expect(s.buyFlat(lot).ok).toBe(true);
    const u = corner ? room.u0 + FURN.sofa.w / 2 + 0.05 : (room.u0 + room.u1) / 2, v = corner ? room.v1 - FURN.sofa.d / 2 - 0.05 : 3;
    s.state.furn.push({ id: s.state.nextId++, kind: 'sofa', lot, u, v, rot: 0, load: {}, left: 0, done: 0 });
    const save = JSON.parse(JSON.stringify(s.state)); delete save.x.layout.clubs; delete save.x.layout.unwashed;
    const t = new Sim(save); return { t, l: t.city.lots[l.id], lot };
  }
  it('keep a club of the player\'s at its depth, with a washroom where there is room', () => {
    const { t, l, lot } = old(false); expect(placeY(t.city, lot)).toBeCloseTo(levelY(-1));
    const room = planOf(t.city, l.id).levels.find(v => v.n === -1)!.rooms.find(r => r.kind === 'club')!; expect(room.deck).toBeUndefined(); expect(clubFixed(l, room).wash).not.toBeNull();
    const again = new Sim(JSON.parse(JSON.stringify(t.state))); expect(placeY(again.city, lot)).toBeCloseTo(levelY(-1));
  });
  it('wall nothing of theirs in', () => {
    const { t, l } = old(true), room = planOf(t.city, l.id).levels.find(v => v.n === -1)!.rooms.find(r => r.kind === 'club')!; expect(clubFixed(l, room).wash).toBeNull();
  });
  it('are rebuilt where the player has nothing', () => {
    const s = new Sim(7920), { l } = clubsOf(s.city).find(q => q.room.deck)!, save = JSON.parse(JSON.stringify(s.state)); delete save.x.layout.clubs;
    expect(placeY(new Sim(save).city, cellarClub(l.id))).toBeCloseTo(levelY(-1) - 2.4);
  });
});
