import { describe, expect, it } from 'vitest';
import { Rng } from '../src/core/rng';
import { Catch, Fill, Heat, Knead, PLANTS, Pack, Pour, Trim, Tune, newJob, type Job } from '../src/game/craftRules';
import { CRAFT, canWork, progress, wetness, workByHand, type Task } from '../src/sim/craft';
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
    else if (j instanceof Fill) j.press(j.level[j.at] < j.line[j.at] - (j.lumpy ? 0.03 : 0.05));
    else if (j instanceof Knead) { const due = j.beats.findIndex((b, i) => j.marks[i] === null && b <= j.time + 0.03); if (due >= 0) { j.press(true); j.press(false); } }
    else if (j instanceof Pack) { if (wait <= 0) { const q = j.queue[0]; if (JSON.stringify(q.cells) !== JSON.stringify(q.home.cells)) j.hit('KeyW'); else if (j.col !== q.home.x) j.hit(j.col < q.home.x ? 'KeyD' : 'KeyA'); else { j.press(true); j.press(false); } wait = 0.35; } }
    else if (j instanceof Catch) { const m = j.motes.filter(x => !x.soot && !x.gone && j.time >= x.from).sort((a, b) => b.y - a.y)[0]; j.nudge(m && Math.abs(j.at(m) - j.x) > 0.015 ? Math.sign(j.at(m) - j.x) : 0, 0); }
    else if (j instanceof Tune && !j.singing && wait <= 0) { j.hit(`Digit${j.tune[j.given] + 1}`); wait = 0.45; }
    j.step(DT);
  }
  return { score: j.score, time: t, done: j.done };
}
/** Somebody mashing the button without looking. */
function mash(j: Job) { let t = 0; for (; !j.done && t < 120; t += DT) { j.press(Math.floor(t * 1.7) % 2 === 0); j.nudge(Math.sin(t * 2) > 0 ? 1 : -1, Math.cos(t * 3) > 0 ? 1 : -1); j.step(DT); } return j.score; }
const TASKS: Task[] = ['sow', 'water', 'trim', 'heat', 'fill', 'weigh', 'knead', 'pack', 'catch', 'tune'];
const rand = (seed: number) => { const r = new Rng(seed); return () => r.next(); };
const make = (t: Task, seed: number, hand = 1): Job => (t === 'sow' ? new Pour('soil', hand, rand(seed)) : t === 'water' ? new Pour('water', hand, rand(seed)) : t === 'trim' ? new Trim(hand, rand(seed)) : t === 'heat' ? new Heat(hand, rand(seed)) : t === 'knead' ? new Knead(hand, rand(seed)) : t === 'pack' ? new Pack(hand, rand(seed)) : t === 'catch' ? new Catch(hand, rand(seed)) : t === 'tune' ? new Tune(hand, rand(seed)) : new Fill(t === 'weigh', hand, rand(seed)));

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

describe('batches', () => {
  const at = { x: 0, y: 0, z: 0 };
  const machine = (kind: FurnKind, load: object) => { const s = new Sim(21); s.state.furn = [{ id: 900, kind, lot: s.city.home, u: 2, v: 2, rot: 0, load: {}, left: 0, done: 0 }]; Object.assign(s.state.bag, load); const f = s.state.furn[0]; expect(s.load(f).ok).toBe(true); return { s, f }; };
  it('pay back work by hand, and stay as they were without it', () => {
    for (const [score, want] of [[undefined, 8], [0, 8], [1, 10]] as const) {
      const { s, f } = machine('still', { sugar: 4 }); expect(canWork(f)).toBe(true); if (score !== undefined) { workByHand(f, score); expect(canWork(f)).toBe(false); }
      s.advance(4.1); s.collect(f, at); expect(s.carrying('hooch')).toBe(want); expect(f.extra).toBe(0);
    }
  });
  it('add up sowing and trimming on plants', () => {
    const { s, f } = machine('planter', { kit: 1 }), had = s.carrying('weed'); workByHand(f, 1); f.wet = 1; s.advance(2.5); f.wet = 1; s.advance(2.6); expect(f.done).toBe(1);
    s.collect(f, at, 1); expect(s.carrying('weed') - had).toBe(13);
  });
  it('slow down in dry soil, unless something waters them', () => {
    const left = (then: (s: Sim) => void) => { const { s, f } = machine('planter', { kit: 1 }); then(s); f.wet = 0; s.advance(4); return { left: f.left, wet: wetness(f) }; };
    expect(left(() => {}).left).toBeCloseTo(5 - 4 * CRAFT.dry); expect(left(s => { s.state.furn.push({ id: 901, kind: 'pump', lot: s.city.home, u: 4, v: 2, rot: 0, load: {}, left: 0, done: 0 }); }).left).toBeCloseTo(1);
    const crew = left(s => { const p = s.state.people.find(q => q.job === 'street')!; s.assign(p, 'operator'); }); expect(crew.left).toBeCloseTo(1); expect(crew.wet).toBe(1);
  });
  it('runs both invented chains from supplies to the counter', () => {
    for (const [first, supply, second, extra, out, n] of [['kneader', { clay: 6 }, 'kiln', { paper: 1 }, 'brick', 4], ['trap', { neon: 4 }, 'dome', { stones: 2 }, 'sparkle', 8]] as const) {
      const { s, f } = machine(first, supply); s.advance(6); expect(f.done).toBe(1); s.collect(f, at);
      Object.assign(f, { kind: second, left: 0, load: {} }); Object.assign(s.state.bag, extra); expect(s.load(f).ok).toBe(true); s.advance(4.1); s.collect(f, at); expect(s.carrying(out)).toBe(n);
    }
  });
  it('fires faster beside other lit kilns, and catches light best at night', () => {
    const { s, f } = machine('kiln', { slab: 6, paper: 1 }), alone = progress(s, f, 1); s.state.furn.push({ ...f, id: 901, load: {} }); expect(alone).toBe(1); expect(progress(s, f, 1)).toBeCloseTo(1 + CRAFT.warm);
    for (let i = 0; i < 6; i++) s.state.furn.push({ ...f, id: 902 + i, load: {} }); expect(progress(s, f, 1)).toBeCloseTo(1 + CRAFT.warmest);
    f.kind = 'trap'; s.state.hour = 23; expect(progress(s, f, 1)).toBe(CRAFT.night); s.state.hour = 12; expect(progress(s, f, 1)).toBe(CRAFT.day);
  });
  it('always deals chunks that fill the mould', () => { for (let i = 1; i < 60; i++) { const j = new Pack(1, rand(i)); expect(j.queue).toHaveLength(6); expect(play(j).score).toBe(1); } });
  it('runs weed through the drying rack', () => {
    const { s, f } = machine('dryer', { weed: 8 }); s.advance(4.1); s.collect(f, at); expect(s.carrying('jars')).toBe(8);
    const bar = s.state.biz.find(b => b.owner >= 0 && s.state.people[b.owner].rel === 20)!; expect(s.sell(bar, 'jars').ok).toBe(true);
  });
});
