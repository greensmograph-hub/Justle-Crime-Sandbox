import { describe, expect, it } from 'vitest';
import { Rng } from '../src/core/rng';
import { Cut, Fill, Harvest, Heat, Load, PLANTS, Pour, Trim, newJob, type Job } from '../src/game/craftRules';
import { CRAFT, canWork, progress, workByHand, type Task } from '../src/sim/craft';
import type { FurnKind } from '../src/sim/data';
import { Sim } from '../src/sim/sim';

const DT = 1 / 60;
/** Somebody careful playing a job: they look, then act a moment later. */
function play(j: Job, limit = 90) {
  let t = 0, wait = 0;
  for (; !j.done && t < limit; t += DT) {
    wait -= DT;
    if (j instanceof Pour) {
      if (j.stage === 'pour') { const low = j.level.findIndex(v => v < j.band[0] + 0.02); j.press(low >= 0); if (low >= 0) j.nudge(Math.sign(Math.min(0.97, (low + 1.5) / j.level.length) - j.x), 0); else j.nudge(0, 0); }
      else { const goal = PLANTS[j.seeds.length]; j.nudge(Math.abs(goal - j.x) > 0.01 ? Math.sign(goal - j.x) : 0, 0); if (Math.abs(goal - j.x) <= 0.01 && wait <= 0) { j.press(true); j.press(false); wait = 0.3; } }
    } else if (j instanceof Trim) {
      const s = j.sprigs.find(x => !x.bud && !x.cut)!, p = j.at(s); j.x += Math.max(-0.02, Math.min(0.02, p.x - j.x)); j.y += Math.max(-0.02, Math.min(0.02, p.y - j.y));
      if (j.under === s && wait <= 0) { j.press(true); j.press(false); wait = 0.35; }
    } else if (j instanceof Heat) { if (wait <= 0) { j.press(j.heat < j.mark); wait = 0.12; } }
    else if (j instanceof Cut) { const top = j.deep < 1e-6, gx = j.line(j.at, Math.min(1, j.deep + 0.02)), gy = Cut.TOP + Math.min(1, j.deep + (top ? 0 : 0.06)) * (Cut.BOTTOM - Cut.TOP); j.x += Math.max(-0.01, Math.min(0.01, gx - j.x)); j.y += Math.max(-0.03, Math.min(0.03, gy - j.y)); j.press(Math.abs(j.x - gx) < 0.012 && j.reach >= j.deep && j.reach - j.deep < 0.2); if (!j.held && top) j.y = Math.min(j.y, gy); else if (j.held && top) j.y += 0.004; }
    else if (j instanceof Fill) j.press(j.level[j.at] < j.line[j.at] - (j.lumpy ? 0.03 : 0.05));
    else if (j instanceof Harvest) { const c = j.crystals.filter(k => k.mark === null).sort((a, b) => a.peak - b.peak)[0]; if (c) { if (j.rod !== c.rod) { if (wait <= 0) { j.hit(j.rod < c.rod ? 'KeyD' : 'KeyA'); wait = 0.12; } } else if (j.time >= c.peak - 0.03) { j.press(true); j.press(false); } } }
    else if (j instanceof Load) { const u = j.under; if (wait <= 0 && j.chambers[u.at] === null && u.off <= 0.06) { j.press(true); j.press(false); wait = 0.2; } }
    j.step(DT);
  }
  return { score: j.score, time: t, done: j.done };
}
/** Somebody mashing the button without looking. */
function mash(j: Job) { let t = 0; for (; !j.done && t < 120; t += DT) { j.press(Math.floor(t * 1.7) % 2 === 0); j.nudge(Math.sin(t * 2) > 0 ? 1 : -1, Math.cos(t * 3) > 0 ? 1 : -1); j.step(DT); } return j.score; }
const TASKS: Task[] = ['sow', 'water', 'trim', 'heat', 'fill', 'weigh', 'cut', 'harvest', 'load'];
const rand = (seed: number) => { const r = new Rng(seed); return () => r.next(); };
const make = (t: Task, seed: number, hand = 1): Job => (t === 'sow' ? new Pour('soil', hand, rand(seed)) : t === 'water' ? new Pour('water', hand, rand(seed)) : t === 'trim' ? new Trim(hand, rand(seed)) : t === 'heat' ? new Heat(hand, rand(seed)) : t === 'cut' ? new Cut(hand, rand(seed)) : t === 'harvest' ? new Harvest(hand, rand(seed)) : t === 'load' ? new Load(hand, rand(seed)) : new Fill(t === 'weigh', hand, rand(seed)));

describe('jobs by hand', () => {
  it.each(TASKS)('%s rewards care, ends in good time, and gets harder with unsteady hands', t => {
    const runs = [1, 2, 3, 4, 5, 6, 7, 8].map(s => play(make(t, s))), mean = (a: number[]) => a.reduce((x, y) => x + y, 0) / a.length;
    for (const r of runs) { expect(r.done).toBe(true); expect(r.time).toBeLessThan(30); }
    const good = mean(runs.map(r => r.score)), bad = mean([1, 2, 3, 4, 5, 6].map(s => mash(make(t, s)))), shaky = mean([1, 2, 3, 4, 5, 6, 7, 8].map(s => play(make(t, s, 0.4)).score));
    if (import.meta.env.VITE_SHOW) console.log(t, 'careful', good.toFixed(2), 'mashing', bad.toFixed(2), 'shaky', shaky.toFixed(2), 'seconds', mean(runs.map(r => r.time)).toFixed(1));
    expect(good).toBeGreaterThan(0.7); expect(bad).toBeLessThan(good - 0.2); expect(shaky).toBeLessThanOrEqual(good);
    expect(newJob(t, 1).done).toBe(false);
  });
});

describe('bagging and jarring by hand', () => {
  /** Holds until the line, but only lets go a quarter of a second after seeing it get there. */
  const slow = (j: Fill) => { let late = 0; for (let t = 0; !j.done && t < 60; t += DT) { if (j.held) { if (j.level[j.at] >= j.line[j.at] - 0.03) late += DT; if (late > 0.25) { j.press(false); late = 0; } } else if (j.level[j.at] < 0.3) j.press(true); j.step(DT); } return j.score; };
  /** Holds for most of the way, then taps in the last buds one at a time. */
  const tapper = (j: Fill) => { let tapping = false, was = 0, wait = 0; for (let t = 0; !j.done && t < 60; t += DT) { if (j.at !== was) { was = j.at; tapping = false; } wait -= DT; const short = j.line[j.at] - j.level[j.at];
    if (j.held) { if (tapping || short < 0.3) { j.press(false); tapping = true; wait = 0.25; } } else if (short > 0.03 && wait <= 0) j.press(true); j.step(DT); } return j.score; };
  const mean = (f: (j: Fill) => number, chunky: boolean) => [1, 2, 3, 4, 5, 6, 7, 8].reduce((a, s) => a + f(new Fill(true, 1, rand(s), chunky)), 0) / 8;
  it.each([['bags', true], ['jars', false]])('%s punish holding until the last moment, and reward tapping in the end', (_, chunky) => {
    expect(mean(slow, chunky)).toBeLessThan(0.5); expect(mean(tapper, chunky)).toBeGreaterThan(0.85);
  });
  it('takes about half as many buds to fill a bag as a jar', () => {
    const [bag, jar] = [true, false].map(chunky => { const j = new Fill(true, 1, rand(3), chunky); play(j); return j.pieces.flat().length / 5; });
    expect(bag).toBeLessThan(7); expect(jar).toBeGreaterThan(8);
  });
  it('wants a jar closer to the line than a bag', () => {
    // One lump of 0.075 takes each container to just past 0.3, and the line is 0.06 above that.
    const off = (chunky: boolean) => { const j = new Fill(true, 1, () => 0.5, chunky); j.level[0] = 0.3; j.line[0] = 0.36 + (chunky ? 0.125 : 0.075); j.press(true); j.step(DT); j.press(false); for (let t = 0; t < 1; t += DT) j.step(DT); return j.marks[0]; };
    expect(off(true)).toBe(1); expect(off(false)).toBeLessThan(0.85); expect(off(false)).toBeGreaterThan(0.5);
  });
  it('gives the bagging table the big buds', () => {
    expect((newJob('weigh', 1, 'bagger') as Fill).chunky).toBe(true); expect((newJob('weigh', 1, 'dryer') as Fill).chunky).toBe(false);
  });
});

describe('batches', () => {
  const at = { x: 0, y: 0, z: 0 }, SOW = { soil: 1, seeds: 1, water: 1 };
  const machine = (kind: FurnKind, load: object) => { const s = new Sim(21); s.state.furn = [{ id: 900, kind, lot: s.city.home, u: 2, v: 2, rot: 0, load: {}, left: 0, done: 0 }]; Object.assign(s.state.bag, load); const f = s.state.furn[0]; expect(s.load(f).ok).toBe(true); return { s, f }; };
  it('pay back work by hand, and stay as they were without it', () => {
    for (const [score, want] of [[undefined, 8], [0, 8], [1, 10]] as const) {
      const { s, f } = machine('bottler', { hooch: 8, labels: 1 }); expect(canWork(f)).toBe(true); if (score !== undefined) { workByHand(f, score); expect(canWork(f)).toBe(false); }
      s.advance(4.1); s.collect(f, at); expect(s.carrying('topshelf')).toBe(want); expect(f.extra).toBe(0);
    }
  });
  it('add up sowing and trimming on plants', () => {
    const { s, f } = machine('planter', SOW), had = s.carrying('weed'); workByHand(f, 1); for (let day = 0; day < 3; day++) { f.wet = 1; s.advance(24); } expect(f.done).toBe(1);
    s.collect(f, at, 1); expect(s.carrying('weed') + s.carrying('shake') - had).toBe(34);
  });
  it('slow down in dry soil, unless something waters them', () => {
    const left = (then: (s: Sim) => void) => { const { s, f } = machine('planter', SOW); then(s); f.wet = 0; f.left = 16; s.advance(4); return { left: f.left, water: s.bizAt(s.city.home)!.store.water }; };
    const pump = (s: Sim) => { s.state.furn.push({ id: 901, kind: 'pump', lot: s.city.home, u: 4, v: 2, rot: 0, load: {}, left: 0, done: 0 }); };
    const stocked = (s: Sim) => { s.bizAt(s.city.home)!.store.water = 3; };
    expect(left(() => {}).left).toBeCloseTo(16 - 4 * CRAFT.dry);
    expect(left(pump).left).toBeCloseTo(16 - 4 * CRAFT.dry); // a pump with nothing on the racks does nothing
    expect(left(s => { pump(s); stocked(s); })).toEqual({ left: expect.closeTo(12), water: 2 });
    const crew = left(s => { stocked(s); const p = s.state.people.find(q => q.job === 'street')!; s.assign(p, 'operator'); }); expect(crew.left).toBeCloseTo(12); expect(crew.water).toBeLessThan(3);
  });
  it('needs soil, seeds and water, and uses them up', () => {
    const s = new Sim(21), f = s.state.furn.find(q => q.kind === 'planter')!; f.left = 0; delete f.crop;
    s.state.bag.seeds = 1; s.state.bag.water = 1; s.state.hand = null; expect(s.load(f).text).toContain('potting soil'); expect(f.left).toBe(0);
    s.state.hand = { item: 'soil', furn: null, n: 2 }; expect(s.load(f).ok).toBe(true); expect(f.left).toBe(72);
    expect([s.state.bag.seeds, s.state.bag.water, f.load.soil, s.state.hand]).toEqual([0, 0, 1, null]);
  });
  it('turns glass stones left in an old save\'s press into blank inhalers', () => {
    const { f, s } = machine('dome', { shimmer: 8 }); f.load = { stones: 2 }; const back = new Sim(JSON.parse(JSON.stringify(s.snapshot())));
    expect(back.state.furn[0].load).toEqual({ inhaler: 8 });
  });
  it('turns the grow kits in an older save into soil, seeds and water', () => {
    const old = new Sim(21), st = JSON.parse(JSON.stringify(old.snapshot()));
    for (const k of ['soil', 'seeds', 'water']) { delete st.bag[k]; for (const b of st.biz) { delete b.store[k]; delete b.stock[k]; } }
    st.crates = [{ id: 5000, item: 'kit', furn: null, n: 2, x: 1, y: 0.15, z: 1 }]; st.hand = { item: 'kit', furn: null, n: 1 };
    const home = st.biz.find((b: { lot: number }) => b.lot === old.city.home); home.store.kit = 3; st.furn[0].load = { kit: 2 };
    const s = new Sim(st), n = (k: 'soil' | 'seeds' | 'water') => s.state.crates.filter(c => c.item === k).reduce((a, c) => a + c.n, 0);
    expect([n('soil'), n('seeds'), n('water'), s.state.hand]).toEqual([2, 3, 6, { item: 'soil', furn: null, n: 1 }]);
    const store = s.bizAt(s.city.home)!.store; expect([store.soil, store.seeds, store.water]).toEqual([3, 3, 6]);
    expect(s.state.furn[0].load).toEqual({ soil: 2, seeds: 2, water: 2 });
    expect(JSON.stringify(s.snapshot())).not.toContain('"kit"');
    expect(s.state.biz.some(b => b.stock.soil! > 0)).toBe(true);
  });
  it('runs the Sparkle chain from supplies to the counter', () => {
    for (const [first, supply, second, extra, out, n] of [['trap', { neon: 2 }, 'dome', { inhaler: 8, shimmer: 8 }, 'sparkle', 8]] as const) {
      const { s, f } = machine(first, supply); s.state.hour = 20; s.advance(8.1); expect(f.done).toBe(1); s.collect(f, at);
      Object.assign(f, { kind: second, left: 0, load: {} }); Object.assign(s.state.bag, extra); expect(s.load(f).ok).toBe(true); s.advance(4.1); s.collect(f, at); expect(s.carrying(out)).toBeGreaterThanOrEqual(n - 2); expect(s.carrying(out)).toBeLessThanOrEqual(n); // a press can clog on some
    }
  });
  it('grows crystals only at night', () => {
    const { s, f } = machine('trap', { neon: 2 }); s.state.hour = 23; expect(progress(s, f, 1)).toBe(CRAFT.night); s.state.hour = 12; expect(progress(s, f, 1)).toBe(CRAFT.day);
  });
  it('runs weed through the drying rack', () => {
    const { s, f } = machine('dryer', { weed: 8 }); s.advance(4.1); s.collect(f, at); expect(s.carrying('jars')).toBe(8);
    const bar = s.state.biz.find(b => b.owner >= 0 && s.state.people[b.owner].rel === 20)!; expect(s.sell(bar, 'jars').ok).toBe(true);
  });
});
