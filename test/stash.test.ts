import { describe, expect, it } from 'vitest';
import { isLocked } from '../src/game/locks';
import { markers } from '../src/game/features';
import { bundles, stashPlay } from '../src/game/stash';
import type { Target } from '../src/game/game';
import { BIG, bigPlace, bigSpot, bigText, dropFor, dropOff, takeBig, offerFrom, type Big } from '../src/sim/missions';
import { STASH, collect, openFor, setUp, shutOut } from '../src/sim/stash';
import { Sim } from '../src/sim/sim';
import { placeY } from '../src/world/interior';
import { put, street } from './street';

const job = (s: Sim, kind: 'run' | 'fetch' = 'run') => {
  const p = s.state.people.find(q => { if (q.job !== 'owner') return false; q.rel = 20; const o = offerFrom(s, q); return typeof o !== 'string'; })!;
  const stops = kind === 'fetch' ? [p.lot] : s.state.biz.filter(b => b.faction === -1 && b.lot !== p.lot && b.lot < 1000 && !['bank', 'home'].includes(s.kind(b))).slice(0, 3).map(b => b.lot);
  const j: Big = { id: s.state.x.missions.next++, kind, giver: p.id, due: s.now() + 30, rewards: [{ kind: 'favors', n: 2 }], ready: false, item: 'parcel', n: stops.length, got: 0, stops, car: '' };
  s.state.x.missions.jobs.push(j); setUp(s, j); return { j, p };
};

describe('collecting for a bigger job', () => {
  it('gives no parcels until they are picked up, and nothing is dropped off before', () => {
    const s = new Sim(10), { j } = job(s); expect(s.carrying('parcel')).toBe(0); expect(bigPlace(s, j)).toBe(j.pick!.lot); expect(bigText(s, j)).toMatch(/^Collect/);
    expect(dropFor(s, j.stops[0])).toBeUndefined(); expect(dropOff(s, j, j.stops[0]).ok).toBe(false);
    s.busted(); expect(s.state.x.missions.jobs).toHaveLength(1);
    expect(collect(s, j).ok).toBe(true); expect(s.carrying('parcel')).toBe(3); expect(collect(s, j).ok).toBe(false);
    for (const l of [...j.stops]) expect(dropOff(s, j, l).ok).toBe(true); expect(j.ready).toBe(true); expect(s.carrying('parcel')).toBe(0); expect(bigPlace(s, j)).toBe(s.state.people[j.giver].lot);
  });
  it('uses no shut door: at night every shop address is a dead drop and no back room is picked', () => {
    for (const seed of [3, 10, 21]) for (const hour of [1, 3, 23.5]) {
      const s = new Sim(seed); s.state.hour = hour; for (let i = 0; i < 6; i++) {
        const { j } = job(s); if (j.pick!.kind === 'back') expect(openFor(s, s.bizAt(j.pick!.lot)!, STASH.open)).toBe(true);
        for (const l of j.stops) if (!openFor(s, s.bizAt(l)!, STASH.open)) { expect(j.drops![l].kind).toBe('drop'); expect(bigText(s, j)).toContain('Collect'); }
        s.state.x.missions.jobs.length = 0;
      }
    }
  });
  it('moves to a dead drop when a shop shuts while the job is on', () => {
    const s = new Sim(10); s.state.hour = 9; const { j } = job(s); j.drops = {}; collect(s, j);
    s.state.hour = 3; const moved = shutOut(s, j, 0), shut = j.stops.filter(l => !openFor(s, s.bizAt(l)!, 0)); expect(shut.length).toBeGreaterThan(0); expect(moved).toHaveLength(shut.length);
    expect(bigSpot(s, j)).toEqual(j.drops![j.stops[0]] ?? bigSpot(s, j)); expect(shutOut(s, j, 0)).toHaveLength(0);
  });
  it('a fetched package goes back to whoever asked', () => {
    const s = new Sim(12), { j, p } = job(s, 'fetch'); collect(s, j); expect(s.carrying('parcel')).toBe(1); expect(bigPlace(s, j)).toBe(p.lot); expect(dropOff(s, j, p.lot).ok).toBe(true); expect(j.ready).toBe(true);
  });
  it('is what taking a run or a fetch does', () => {
    let seen = 0;
    for (let seed = 1; seed < 30 && seen < 4; seed++) {
      const s = new Sim(seed); for (const p of s.state.people.filter(q => q.job === 'owner')) { p.rel = 20; const o = offerFrom(s, p); if (typeof o === 'string' || (o.kind !== 'run' && o.kind !== 'fetch')) continue; expect(takeBig(s, p).ok).toBe(true); const j = s.state.x.missions.jobs.at(-1)!; expect(j.pick).toBeDefined(); expect(j.due - s.now()).toBe(j.kind === 'run' ? BIG.run : BIG.fetch); seen++; break; }
    }
    expect(seen).toBeGreaterThan(0);
  });
});

describe('a pickup in the street', () => {
  const near = (g: ReturnType<typeof street>) => (x: number, z: number, r: number) => (x - g.player.x) ** 2 + (z - g.player.z) ** 2 < r * r;
  const find = (g: ReturnType<typeof street>) => { const out: Target[] = []; stashPlay.targets!(g, near(g), out); return out; };
  it('can be walked up to and taken, whichever kind it is', () => {
    const done = new Set<string>();
    for (let seed = 1; seed < 40 && done.size < 4; seed++) {
      const g = street(seed), s = g.sim; s.state.hour = 11; const { j } = job(s), q = j.pick!; if (done.has(q.kind)) continue;
      const l = g.city.lots[q.lot]; if (q.place >= 0) put(g, (l.x0 + l.x1) / 2, placeY(g.city, q.place), (l.z0 + l.z1) / 2); else put(g, q.x, 0.15, q.z); stashPlay.step!(g, 0.5);
      if (q.kind === 'car') { const c = g.traffic.cars.filter(c => (c.x - q.x) ** 2 + (c.z - q.z) ** 2 < 36)[0]; expect(c, `${seed} car`).toBeDefined(); put(g, c.x + Math.sin(c.yaw) * 3, c.y, c.z + Math.cos(c.yaw) * 3); }
      else { const at = bundles(g)[0]; expect(at, `${seed} ${q.kind}`).toBeDefined(); expect(g.walls.resolve({ x: at.x, z: at.z }, 0.2, at.y), `${seed} ${q.kind} clear`).toBe(false); put(g, at.x, at.y, at.z); if (q.place >= 0) for (const d of g.doors.all.values()) if (d.lock && d.lock.place === q.place && (d.lock.kind === 'unit' || d.lock.kind === 'stock')) expect(isLocked(g, d)).toBe(false); }
      const t = find(g); expect(t, `${seed} ${q.kind} target`).toHaveLength(1); t[0].act(); expect(q.taken).toBe(true); expect(s.carrying('parcel')).toBe(3); done.add(q.kind);
    }
    expect([...done].sort()).toEqual(['back', 'basement', 'car', 'drop']);
  });
});

describe('markers for a job', () => {
  it('stands over the pickup, then over every place the parcels still go', () => {
    const g = street(10), s = g.sim; s.state.hour = 3; const { j } = job(s);
    expect(markers(g).map(m => m.kind)).toEqual(['pickup']);
    collect(s, j); expect(markers(g).map(m => m.kind)).toEqual(['drop', 'drop', 'drop']);
    dropOff(s, j, j.stops[0]); expect(markers(g)).toHaveLength(2);
    for (const l of [...j.stops]) dropOff(s, j, l); expect(markers(g).map(m => m.kind)).toEqual(['meet']);
  });
});

describe('markers for other tasks', () => {
  it('covers small jobs, a raid and the player’s own mark', () => {
    const g = street(10), s = g.sim, p = s.state.people.find(q => q.job === 'owner')!;
    expect(markers(g)).toHaveLength(0);
    s.state.jobs.push({ id: 1, giver: p.id, kind: 'deliver', target: s.state.biz.find(b => b.lot !== p.lot)!.lot, item: 'parcel', n: 1, pay: 80, due: s.now() + 9, done: false });
    s.state.raid = { biz: p.lot, gang: 1, eta: 5, active: false }; g.waypoint = { x: 0, z: 0, label: 'Mine' };
    expect(markers(g).map(m => m.kind).sort()).toEqual(['danger', 'drop', 'mark']);
  });
});
