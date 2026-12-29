import { describe, expect, it } from 'vitest';
import { GROW_HOURS, ITEMS } from '../src/sim/data';
import { Mist, PLANTS } from '../src/game/craftRules';
import { GROW, crewMaySpray, feed, letCrewSpray, lampsAt, sprayedToday } from '../src/sim/grow';
import { setShift, shiftOf } from '../src/sim/schedule';
import { looksAfter } from '../src/sim/posts';
import { threats } from '../src/sim/risks';
import { yieldOf } from '../src/sim/craft';
import { Sim, type Furn, type State } from '../src/sim/sim';
import type { FurnKind } from '../src/sim/data';

const put = (s: Sim, kind: FurnKind, n: number, lot = s.city.home) => Array.from({ length: n }, () => {
  const f: Furn = { id: s.state.nextId++, kind, lot, u: 2, v: 2, rot: 0, load: {}, left: 0, done: 0 }; s.state.furn.push(f); return f;
});
/** A room of plants just sown, with water on the racks and a pump. */
function farm(n: number) {
  const s = new Sim(21); s.state.furn = []; s.state.dirty = 5000; s.home().store.water = 100;
  const plants = put(s, 'planter', n); put(s, 'pump', 1);
  for (const f of plants) { f.load = { soil: 1, seeds: 1, water: 1 }; s.state.hand = null; }
  for (const f of plants) Object.assign(f, { load: {}, left: 72, crop: true, wet: 1 });
  return { s, plants };
}
const total = (f: Furn) => Object.values(yieldOf(f)).reduce((a, n) => a + n, 0);

describe('growing weed', () => {
  it('starts a new game with the plant half grown', () => {
    const f = new Sim(21).state.furn.find(q => q.kind === 'planter')!; expect([f.left, f.crop]).toEqual([GROW_HOURS / 2, true]);
  });
  it('takes three days and charges for the lamps', () => {
    const { s, plants: [f] } = farm(1), had = s.state.dirty;
    s.advance(48); expect(f.done).toBe(0); s.advance(24.1); expect(f.done).toBe(1); expect(yieldOf(f)).toEqual({ weed: 26 });
    expect(had - s.state.dirty).toBeGreaterThanOrEqual(2 * GROW.light);
  });
  it('comes out short and dry when let go without water', () => {
    const { s, plants: [f] } = farm(1); s.state.furn = [f]; s.home().store.water = 0; f.wet = 0;
    s.advance(130); expect(f.done).toBe(1); const out = yieldOf(f);
    expect(out.weed).toBeUndefined(); expect(out.shake).toBeLessThan(26); expect(ITEMS.shake.price).toBeLessThan(ITEMS.weed.price);
  });
  it('lets mold spread in a crowded room with no fan, and stops it with one', () => {
    const run = (fans: number) => { const { s, plants } = farm(2); put(s, 'fan', fans); plants[0].mold = true; /* two plants: too few for thieves to bother with */ s.advance(72.1); return plants.reduce((n, f) => n + total(f), 0); };
    expect(run(0)).toBeLessThan(run(1));
  });
  it('asks for more filters and fans as the room fills', () => {
    const { s } = farm(10); put(s, 'filter', 1); put(s, 'fan', 1);
    const open = () => threats(s, s.home()).filter(t => !t.covered).map(t => t.risk);
    expect(open()).toEqual(expect.arrayContaining(['smell complaints', 'mold', 'police noticing the power']));
    put(s, 'filter', 2); put(s, 'fan', 1); expect(open()).not.toContain('smell complaints'); expect(open()).not.toContain('mold');
  });
  it('brings the police to a big farm, and leaves a split one alone', () => {
    const { s } = farm(12); s.advance(60); expect(lampsAt(s, s.city.home)).toBe(12); expect(s.state.x.grow.bright[s.city.home]).toBeGreaterThanOrEqual(GROW.police);
    const small = farm(GROW.lamps); small.s.advance(60); expect(small.s.state.x.grow.bright).toEqual({});
  });
  it('gives one worker five machines, and the next worker the next five', () => {
    const { s, plants } = farm(12), [a, b] = s.state.people.filter(p => p.job === 'street');
    s.assign(a, 'operator'); s.assign(b, 'operator'); setShift(s, b, shiftOf(s, a));
    expect(plants.filter(f => looksAfter(s, a, f))).toEqual(plants.slice(0, 5));
  });
  it('keeps what an old save had growing and waiting', () => {
    const s = new Sim(3); s.state.furn = []; const [running, ready] = put(s, 'planter', 2); running.left = 8; ready.done = 1;
    const [oven] = put(s, 'oven', 1); oven.done = 1;
    const old = JSON.parse(JSON.stringify(s.snapshot())) as State; delete (old.x as unknown as Record<string, unknown>).grow;
    const back = new Sim(old), [a, b, c] = back.state.furn;
    expect(yieldOf(b)).toEqual({ weed: 20 }); expect(yieldOf(c)).toEqual({ edibles: 10 });
    back.advance(10); expect(a.done).toBe(1); expect(yieldOf(a)).toEqual({ weed: 20 });
    expect(yieldOf(new Sim(JSON.parse(JSON.stringify(back.snapshot()))).state.furn[1])).toEqual({ weed: 20 });
  });
});

describe('fertilizer spray', () => {
  it('takes hours off once a day, and less for a patchy mist', () => {
    const { s, plants: [a, b] } = farm(2);
    expect(feed(s, a, 1)).toEqual({ hours: 8, burned: false }); expect(a.left).toBeCloseTo(64); expect(sprayedToday(s, a)).toBe(true);
    expect(feed(s, b, 0.5).hours).toBeLessThan(8); expect(s.state.stats.sprayed).toBe(2);
    s.advance(24); expect(sprayedToday(s, a)).toBe(false);
  });
  it('burns a plant sprayed twice in a day, and part of what it gives comes out dry', () => {
    const { s, plants: [f] } = farm(1); s.state.furn = s.state.furn.filter(q => q.kind !== 'filter');
    feed(s, f, 1); const left = f.left; expect(feed(s, f, 1)).toEqual({ hours: 0, burned: true }); expect(f.left).toBe(left);
    f.left = 0.5; delete f.mold; const lost = f.hurt!; s.advance(1); const out = yieldOf(f);
    expect(lost).toBeCloseTo(GROW.spray.burn); expect(out.shake).toBeGreaterThan(0); expect((out.weed ?? 0) + out.shake!).toBeLessThan(26);
  });
  it('finishes a crop it takes past the end', () => {
    const { s, plants: [f] } = farm(1); f.left = 3; feed(s, f, 1); s.advance(0.1); expect(f.done).toBe(1); expect(f.fed).toBeUndefined();
  });
  it('lets an operator use the racks only when allowed, once a plant a day', () => {
    const { s, plants } = farm(2), [p] = s.state.people.filter(q => q.job === 'street'); s.state.dirty = 100000;
    s.assign(p, 'operator'); setShift(s, p, 'all' as never); s.home().store.fert = 6;
    s.advance(3); expect(s.home().store.fert).toBe(6);
    letCrewSpray(s, s.city.home, true); expect(crewMaySpray(s, s.city.home)).toBe(true);
    s.advance(3); expect(s.home().store.fert).toBe(4); expect(plants.every(f => f.fed !== undefined)).toBe(true);
  });
  /** Sweeps back and forth across the plants at a steady hand, dropping a row each pass. */
  const sweep = (job: Mist, speed: number) => {
    for (let i = 0; i < Mist.PUMPS; i++) { job.press(true); job.press(false); }
    job.x = 0.08; job.y = 0.32; job.press(true); let way = 1;
    for (let i = 0; i < 1200 && !job.done; i++) { job.x += (way * speed) / 60; if (job.x > 0.92 || job.x < 0.08) { way = -way; job.y = job.y < 0.5 ? 0.68 : 0.32; } job.step(1 / 60); }
    return job;
  };
  it('pays an even sweep in full, and burns a hand that stays put', () => {
    for (const speed of [0.4, 0.6]) { const j = sweep(new Mist(1, () => 0.5), speed); expect([j.scorched, j.score > 0.85]).toEqual([false, true]); }
    const still = new Mist(1, () => 0.5); for (let i = 0; i < 3; i++) { still.press(true); still.press(false); }
    still.x = PLANTS[1]; still.y = 0.5; still.press(true); for (let i = 0; i < 90; i++) still.step(1 / 60);
    expect(still.scorched).toBe(true);
  });
  it('does not spray with the stroke that fills the bottle', () => {
    const j = new Mist(1, () => 0.5); j.press(true); j.press(false); j.press(true); j.press(false); j.press(true); j.step(0.5); expect(j.used).toBe(false);
  });
});
