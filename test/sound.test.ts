import { describe, expect, it, vi } from 'vitest';
import { LOOPS, createAudio, ringFor, type Loop, type Sfx, type Source } from '../src/audio';
import { airHz, bendLoss, ringOf, side, trace, wallLoss, type Point } from '../src/game/acoustics';
import { Ambience, bustle } from '../src/game/ambience';
import type { Game } from '../src/game/game';
import { Colliders } from '../src/game/physics';
import type { Door } from '../src/render/doors';
import { CURB, lotFrame, streetShop } from '../src/world/city';
import { planOf } from '../src/world/interior';
import { TRAIN, trainAt } from '../src/world/train';
import { put, street } from './street';

const at = (x: number, z: number, y = 1.6): Point => ({ x, y, z });
const listen = (g: Game, ear: Point, seconds = 1.5, night = 0) => {
  const heard: string[] = [], a = new Ambience(g, n => { heard.push(n); }); let s = a.update(0, ear, 0, -1, night);
  for (let t = 0; t < seconds; t += 1 / 20) s = a.update(1 / 20 + 1e-6, ear, 0, -1, night); return { a, s, heard };
};

describe('how sound travels', () => {
  it('loses more through thicker walls, and high notes first', () => {
    const w = (t: number) => wallLoss({ x0: 0, x1: t, y0: 0, y1: 20, z0: 0, z1: 30 }), skin = w(0.06), brick = w(0.33), block = w(14);
    expect(skin.db).toBeGreaterThan(6); expect(brick.db).toBeGreaterThan(skin.db * 2); expect(block.db).toBeGreaterThan(45); expect(brick.hz).toBeLessThan(skin.hz / 3);
    expect(bendLoss(4).db).toBeGreaterThan(bendLoss(0.2).db); expect(airHz(200)).toBeLessThan(airHz(20) / 2);
  });
  it('goes straight, round a corner, and through an open door', () => {
    const w = new Colliders(), a = at(0, 0), b = at(0, 8); expect(trace(w, [], a, b).db).toBe(0);
    w.add(-6, 4, 6, 4.33, 0, 3); const shut = trace(w, [], a, b); expect(shut.db).toBeGreaterThan(17); expect(shut.via).toBeNull();
    // The same wall with a doorway off to one side.
    const v = new Colliders(); v.add(-6, 4, 1, 4.33, 0, 3); v.add(2, 4, 6, 4.33, 0, 3); const leaf = v.add(1, 4.1, 2, 4.2, 0, 3), door = { x: 1.5, y: 0.2, z: 4.15, t: 0 } as Door;
    const closed = trace(v, [door], a, b); leaf.y1 = leaf.y0; door.t = 1; const open = trace(v, [door], a, b);
    expect(open.db).toBeLessThan(closed.db - 4); expect(open.hz).toBeGreaterThan(closed.hz * 2); expect(open.via!.x).toBeGreaterThan(0.9); expect(open.long).toBeGreaterThan(8);
    // Two streets apart is faint, never silent.
    const c = new Colliders(); c.add(-30, 3, 30, 40, 0, 20); expect(trace(c, [], a, at(0, 50), true).db).toBe(24); expect(trace(c, [], a, at(0, 50)).db).toBeGreaterThan(40);
  });
  it('comes from the side it is on', () => {
    const ear = { ...at(0, 0), fx: 0, fz: -1 }; expect(side(ear, at(5, 0)).pan).toBeGreaterThan(0.7); expect(side(ear, at(-5, 0)).pan).toBeLessThan(-0.7);
    expect(Math.abs(side(ear, at(0, -5)).pan)).toBeLessThan(0.01); expect(side(ear, at(0, 5)).behind).toBe(1); expect(Math.abs(side(ear, at(0.2, 0)).pan)).toBeLessThan(0.2);
  });
  it('rings long in a cathedral and hardly at all in a bedroom, less so with furniture', () => {
    const nave = ringOf('nave', 9.3, 17, 13), bed = ringOf('bedroom', 3.5, 4, 2.7), bath = ringOf('bath', 2, 2.2, 2.7), hall = ringOf('warehouse', 14, 10, 6);
    expect(nave.rt).toBeGreaterThan(3); expect(bed.rt).toBeLessThan(0.4); expect(bath.rt).toBeGreaterThan(bed.rt * 1.5); expect(hall.rt).toBeGreaterThan(1.5); expect(ringOf('warehouse', 14, 10, 6, 20).rt).toBeLessThan(hall.rt * 0.8);
    expect(ringFor({ kind: 'room', rt: 9, wet: 1, reach: 1, left: null, right: null })).toBe(3.6);
  });
  it('is quietest before dawn and loudest at the end of the working day', () => { const all = Array.from({ length: 24 }, (_, h) => bustle(h)); expect(all.indexOf(Math.min(...all))).toBe(4); expect([16, 17]).toContain(all.indexOf(Math.max(...all))); });
});

describe('the sound of the city', () => {
  const g = street(3), { city } = g;
  it('keeps to its limits all over town, day and night', () => {
    const loops = new Set<string>(); let traces = 0, points = 0, n = 0;
    for (const hour of [3, 13, 22]) for (const c of [...city.corners.filter((_, i) => i % 9 === 0).map(q => ({ x: q.x + 6.5, z: q.z + 6.5 })), ...city.lots.filter((l, i) => i % 23 === 0 && l.biz).map(l => { const [x, z] = lotFrame(l).at(lotFrame(l).w / 2, -1.5); return { x, z }; })]) {
      g.sim.state.hour = hour; put(g, c.x, CURB, c.z); const { a, s } = listen(g, at(c.x, c.z, 1.75), 1, hour === 13 ? 0 : 1);
      expect(s.sources.length).toBeLessThanOrEqual(14); expect(new Set(s.sources.map(q => q.id)).size).toBe(s.sources.length);
      for (const q of s.sources) { loops.add(q.loop); for (const v of Object.values(q.heard)) expect(Number.isFinite(v), q.id).toBe(true); expect(q.heard.gain).toBeLessThanOrEqual(1); expect(Math.abs(q.heard.pan)).toBeLessThanOrEqual(0.86); }
      expect(s.space.kind).toBe('street'); expect(s.outside.gain).toBe(1); traces += a.stats.traces; points = Math.max(points, a.stats.points); n++;
    }
    expect(loops.size).toBeGreaterThan(6); expect(traces / n).toBeLessThanOrEqual(105); expect(points).toBeLessThan(160);
  });
  it('shuts the street out by walls, and lets it in when the door opens', () => {
    const l = city.lots.find(q => streetShop(q) && q.biz === 'laundry' && !q.slant)!, plan = planOf(city, l.id), f = lotFrame(l);
    const room = (n: number, kind: string) => { const v = plan.levels.find(k => k.n === n)!, r = v.rooms.find(q => q.kind === kind)!, [x, z] = f.at((r.u0 + r.u1) / 2, (r.v0 + r.v1) / 2); put(g, x, v.y, z); return listen(g, { x, y: v.y + 1.6, z }); };
    const shop = room(0, 'shop'), hall = room(0, 'corridor'), cellar = room(-1, 'boiler');
    expect(shop.s.space.kind).toBe('room'); expect(shop.s.outside.gain).toBeGreaterThan(hall.s.outside.gain); expect(hall.s.outside.gain).toBeGreaterThan(cellar.s.outside.gain); expect(cellar.s.outside.hz).toBeLessThan(250);
    expect(shop.s.sources.some(q => q.loop === 'washer')).toBe(true); expect(cellar.s.sources[0].loop).toBe('boiler');
    const loud = (r: typeof shop) => { const q = r.s.sources.find(k => k.id === `s${l.id}:0`); return q ? q.heard.gain + q.heard.wet : 0; }; expect(loud(shop)).toBeGreaterThan(loud(hall) * 2);
    const v = plan.levels.find(k => k.n === 0)!, r = v.rooms.find(q => q.kind === 'shop')!, [x, z] = f.at((r.u0 + r.u1) / 2, 2.5); put(g, x, v.y, z); const before = listen(g, { x, y: v.y + 1.6, z }).s.outside, d = [...g.doors.all.values()].find(o => o.lot === l.id && o.o.type === 'shop')!;
    g.doors.set(d, true, g.player, true); const after = listen(g, { x, y: v.y + 1.6, z }).s.outside; g.doors.set(d, false, undefined, true); expect(after.gain).toBeGreaterThan(before.gain); expect(after.hz).toBeGreaterThan(before.hz * 1.3);
  });
  it('bends the pitch of passing cars, and lets people be heard walking', () => {
    const c = city.corners[24]; put(g, c.x + 6.5, CURB, c.z + 6.5); const ear = at(c.x + 6.5, c.z + 6.5, 1.75), car = g.traffic.cars.find(q => q.mode === 'traffic')!, pitch = (vx: number) => { Object.assign(car, { x: ear.x + 15, z: ear.z - 6, vx, vz: 0 }); return listen(g, ear, 0.3).s.sources.find(q => q.id === `t${g.traffic.cars.indexOf(car)}`)!.rate!; };
    expect(pitch(-13)).toBeGreaterThan(pitch(13) * 1.05);
    const a = g.crowd.make('civ', ear.x + 3, ear.z, null), steps: string[] = [], m = new Ambience(g, n => { steps.push(n); }); a.mode = 'walk';
    for (let t = 0; t < 3; t += 1 / 30) { a.x += 1.4 / 30; m.update(1 / 30, ear, 0, -1, 0); } expect(steps.length).toBeGreaterThanOrEqual(4); expect(steps.length).toBeLessThanOrEqual(7);
  });
  it('strikes the hour', () => {
    const rung: string[] = [], m = new Ambience(g, n => { rung.push(n); }), ear = at(0, 0), towers = city.landmarks.filter(l => l.kind === 'clocktower' || l.kind === 'church').length;
    g.sim.state.hour = 14.99; m.update(0.05, ear, 0, -1, 0); g.sim.state.hour = 15.01; for (let t = 0; t < 12; t += 0.05) m.update(0.05, ear, 0, -1, 0); expect(rung.filter(n => n === 'bell').length).toBe(3 * towers);
  });
  it('runs the train past, to a stop and away', () => {
    const r = city.rail, v = Array.from({ length: 4000 }, (_, i) => (trainAt(city, i / 10 + 0.1) - trainAt(city, i / 10)) * 10).filter(n => Math.abs(n) < 100); expect(Math.max(...v)).toBeCloseTo(15, 0); expect(Math.min(...v)).toBeCloseTo(-15, 0); expect(TRAIN.cars * TRAIN.long).toBeGreaterThan(50);
    expect(Array.from({ length: 4000 }, (_, i) => Math.abs(trainAt(city, i / 10) - r.station)).filter(d => d < 0.01).length).toBeGreaterThan(60);
  });
  it('plays one parked car at a time, the one that carries best', () => {
    const c = city.corners[24], cars = g.traffic.cars, was = cars.length; put(g, c.x + 6.5, CURB, c.z + 6.5);
    for (const [i, d] of [9, 6, 14].entries()) cars.push({ kind: 'sedan', x: c.x + 6.5 + d, y: CURB, z: c.z + 6.5, loud: 1 + i, tune: { parts: { sound: 2 } }, harm: { burnt: false }, mode: 'parked' } as unknown as typeof cars[number]);
    const { s } = listen(g, at(c.x + 6.5, c.z + 6.5, 1.75)); cars.length = was;
    expect(s.sources.filter(q => q.id === 'speakers').map(q => q.loop)).toEqual(['radio1']);
  });
  it('costs little', () => {
    const c = city.corners[24]; put(g, c.x + 6.5, CURB, c.z + 6.5); g.sim.state.hour = 22; const m = new Ambience(g, () => {}), ear = at(c.x + 6.5, c.z + 6.5, 1.75); for (let i = 0; i < 200; i++) m.update(1 / 60, ear, 0, -1, 1);
    const t = performance.now(); for (let i = 0; i < 600; i++) m.update(1 / 60, ear, 0, -1, 1); const ms = (performance.now() - t) / 600; console.log(`ambience ${ms.toFixed(3)} ms a frame, ${m.stats.points} points`); expect(ms).toBeLessThan(1.5);
  });
});

/** Just enough of a browser's sound system to notice what it is asked for. */
function fakeContext() {
  const made: { data: Float32Array[]; rate: number }[] = [], live = new Set<object>();
  const param = () => ({ value: 0, setTargetAtTime(v: number) { if (!Number.isFinite(v)) throw new Error('not a number'); }, setValueAtTime(v: number) { if (!Number.isFinite(v)) throw new Error('not a number'); } });
  const node = (): unknown => { const n = { gain: param(), frequency: param(), Q: param(), pan: param(), delayTime: param(), playbackRate: param(), threshold: param(), ratio: param(), attack: param(), release: param(), connect: (t: unknown) => t, disconnect() {}, start() { live.add(n); }, stop() { live.delete(n); } }; return n; };
  const ctx: Record<string, unknown> = { currentTime: 0, state: 'running', sampleRate: 8000, destination: {}, resume() {}, suspend() {}, createBuffer(c: number, n: number, rate: number) {
    if (!(n > 0)) throw new Error('empty buffer'); const data = Array.from({ length: c }, () => new Float32Array(n)); made.push({ data, rate });
    return { length: n, numberOfChannels: c, duration: n / rate, copyToChannel(w: Float32Array, i: number) { data[i].set(w); } };
  } };
  for (const k of ['Gain', 'BiquadFilter', 'StereoPanner', 'Delay', 'DynamicsCompressor', 'Convolver', 'BufferSource']) ctx['create' + k] = node;
  return { ctx, made, live };
}
describe('the sound system', () => {
  it('makes every loop, ring and effect, plays them, and throws out what is no longer heard', () => {
    vi.useFakeTimers(); vi.stubGlobal('document', { hidden: false, addEventListener() {} });
    const { ctx, made, live } = fakeContext(), audio = createAudio(() => ctx as unknown as AudioContext), wait = (s: number) => { ctx.currentTime = (ctx.currentTime as number) + s; vi.advanceTimersByTime(s * 1000); };
    const heard = { gain: 0.5, wet: 0.2, hz: 900, pan: 0.3, lag: 0.02 }, source = (loop: Loop, i: number): Source => ({ id: `${i}`, loop, level: 0.1, heard }), still = { speed: 0, night: 1, drone: false };
    audio.unlock();
    // A few loops at a time, in one place after another, for as long as it takes to have been everywhere.
    for (let i = 0; i < LOOPS.length; i += 6) for (let k = 0; k < 8; k++) {
      audio.ambience({ ...still, sources: LOOPS.slice(i, i + 6).map((l, n) => source(l, i + n)), air: { city: 0.1, wind: 0.02 }, space: { kind: i % 12 ? 'room' : 'street', rt: 0.25 + i / 12, wet: 0.5, reach: 1, left: { lag: 0.05, gain: 0.3 }, right: null } });
      audio.play((['shot', 'bell', 'drip', 'ram', 'siren', 'horn', 'step', 'done'] as Sfx[])[k], 1, 'tile', k % 2 ? heard : undefined); wait(6);
    }
    vi.useRealTimers(); vi.unstubAllGlobals();
    for (const b of made) for (const d of b.data) { let top = 0; for (const x of d) { if (!Number.isFinite(x)) throw new Error('a hole in a sound'); top = Math.max(top, Math.abs(x)); } expect(top).toBeGreaterThan(0.001); expect(top).toBeLessThanOrEqual(1.01); }
    expect(made.length).toBeGreaterThan(LOOPS.length); expect(audio.load.mb).toBeLessThan(18); expect(audio.load.loops).toBeLessThanOrEqual(6 + 4); expect(live.size).toBeGreaterThan(0);
    audio.ambience({ ...still, sources: [] }); expect(audio.load.loops).toBe(0);
  }, 60000);
});

it('rotates seven records on the same clock in the car and at a nearby speaker', () => {
  vi.useFakeTimers();
  vi.stubGlobal('document', { hidden: false, addEventListener() {} });
  try {
    const { ctx, live } = fakeContext(), audio = createAudio(() => ctx as unknown as AudioContext);
    audio.unlock();
    const speaker: Source = { id: 'radio', loop: 'radio0', level: 0.1, heard: { gain: 1, wet: 0, hz: 900, pan: 0, lag: 0 } };
    const tune = (now: number) => {
      ctx.currentTime = now;
      audio.ambience({ speed: 0, night: 0, drone: false, driving: true, radio: 1, sources: [speaker] });
      const records = [...live].map(node => (node as AudioBufferSourceNode).buffer).filter(b => b && b.duration > 30);
      expect(records).toHaveLength(2);
      expect(records[0]).toBe(records[1]);
      return records[0]!;
    };
    audio.ambience({ speed: 0, night: 0, drone: false, driving: true, radio: 1 });
    vi.advanceTimersByTime(10000);
    const first = tune(1), duration = first.duration, heard = new Set([first]);
    for (let i = 1; i <= 7; i++) {
      const outgoing = tune(i * duration - 4);
      vi.advanceTimersByTime(10000);
      expect(tune(i * duration - 1)).toBe(outgoing);
      const next = tune(i * duration + 0.1);
      expect(next).not.toBe(outgoing);
      if (i < 7) heard.add(next);
    }
    expect(heard.size).toBe(7);
  } finally {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  }
}, 60000);
