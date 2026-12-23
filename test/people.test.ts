import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { DETAIL, MAX, MIDDLE, NEAR, PeopleView, type Body } from '../src/render/people';
import { BONES, VERTS, bone, dress } from '../src/render/peopleBody';
import { lookFor } from '../src/render/peopleLooks';
import { length, solve, type Clip, type Pose } from '../src/render/peopleMotion';
import { HEAD } from '../src/render/peopleData';

const pose = (clip: Clip, t: number): Pose => ({ a: { clip, t }, b: { clip, t }, mix: 0, phone: 0, aim: 0, aimPitch: 0, fist: 0, look: 0, lookUp: 0, gaze: 0, hurt: 0, seed: 0, sit: 0, seat: 0, busy: 0, yield: 0, tend: 0, carry: 0, time: 0 });
const kinds = [['civ', ''], ['cop', ''], ['goon', ''], ['clerk', ''], ['resident', 'worker'], ['resident', 'staff'], ['resident', 'guest'], ['resident', 'dancer']];

describe('people', () => {
  it('stay inside the drawing budget', () => {
    expect(DETAIL[0]).toBeLessThanOrEqual(3000); expect(DETAIL[1]).toBeLessThanOrEqual(860); expect(DETAIL[2]).toBeLessThanOrEqual(400);
    expect(NEAR.most * DETAIL[0] + MIDDLE.most * DETAIL[1] + (MAX - NEAR.most - MIDDLE.most) * DETAIL[2]).toBeLessThan(150000);
    expect(new PeopleView().group.children.length).toBeLessThanOrEqual(8);
  });
  it('always come out human sized, whoever they are', () => {
    const v = new Float32Array(VERTS * 4);
    for (let i = 0; i < 240; i++) {
      const [kind, role] = kinds[i % kinds.length], k = lookFor({ seed: i * 7919, kind, role, gang: 1 + (i % 2) }), { points, tall } = dress(k, v); let lo = 9, hi = -9, wide = 0;
      for (let n = 0; n < VERTS; n++) { for (let j = 0; j < 4; j++) if (!Number.isFinite(v[n * 4 + j])) throw new Error(`vertex ${n} of look ${i}`); lo = Math.min(lo, v[n * 4 + 1]); hi = Math.max(hi, v[n * 4 + 1]); wide = Math.max(wide, Math.abs(v[n * 4])); }
      expect(Math.abs(lo)).toBeLessThan(0.02); expect(hi * tall, `look ${i}`).toBeGreaterThan(1.4); expect(hi * tall, `look ${i}`).toBeLessThan(2.12); expect(wide).toBeLessThan(0.75);
      expect(points[bone('head') * 3 + 1]).toBeGreaterThan(points[bone('hips') * 3 + 1]);
    }
  });
  it('dress for the part, and look the same every time', () => {
    expect(lookFor({ seed: 9, kind: 'cop' })).toMatchObject({ top: 'uniform', hat: 'police' });
    expect(lookFor({ seed: 9, kind: 'civ', first: 'Rosa' }).female).toBe(true); expect(lookFor({ seed: 9, kind: 'civ', first: 'Hector' }).female).toBe(false);
    expect(lookFor({ seed: 41, kind: 'civ' })).toEqual(lookFor({ seed: 41, kind: 'civ' }));
  });
  it('keep their feet on the ground and their heads up through every clip', () => {
    const v = new Float32Array(VERTS * 4), { points, tall } = dress(lookFor({ seed: 3, kind: 'civ' }), v), m = new Float32Array(BONES * 12);
    const at = (b: number, r: number) => m[b * 12 + r * 4] * points[b * 3] + m[b * 12 + r * 4 + 1] * points[b * 3 + 1] + m[b * 12 + r * 4 + 2] * points[b * 3 + 2] + m[b * 12 + r * 4 + 3];
    for (const c of Object.keys(HEAD.clips) as Clip[]) for (let i = 0; i < 12; i++) {
      solve(pose(c, (i / 12) * length(c)), points, tall, 0, 0, 0, 0, m, 0); expect(m.every(Number.isFinite)).toBe(true); if (c === 'fall') continue;
      const foot = Math.min(at(bone('toeL'), 1), at(bone('toeR'), 1), at(bone('footL'), 1), at(bone('footR'), 1)); expect(foot, `${c} foot`).toBeGreaterThan(0); expect(foot, `${c} foot`).toBeLessThan(c === 'run' ? 0.35 : 0.12);
      expect(at(bone('head'), 1), `${c} head`).toBeGreaterThan(1.1);
    }
  });
  it('sit on the seat they are given, and lie with their arms on the floor', () => {
    const v = new Float32Array(VERTS * 4), m = new Float32Array(BONES * 12);
    for (const seed of [3, 11, 19, 42]) {
      const { points, tall } = dress(lookFor({ seed, kind: 'civ' }), v), y = (n: string) => { const b = bone(n); return m[b * 12 + 4] * points[b * 3] + m[b * 12 + 5] * points[b * 3 + 1] + m[b * 12 + 6] * points[b * 3 + 2] + m[b * 12 + 7]; };
      for (const seat of [0.4, 0.45, 0.5, 0.7]) {
        solve({ ...pose('idle', 1), sit: 1, seat }, points, tall, 0, 0, 0, 0, m, 0);
        expect(y('hips') - seat, `hips over a ${seat} m seat`).toBeGreaterThan(0.06); expect(y('hips') - seat).toBeLessThan(0.16);
        for (const f of ['footL', 'footR']) { expect(y(f), `${f} at ${seat} m`).toBeGreaterThan(0); expect(y(f)).toBeLessThan(seat > 0.6 ? 0.4 : 0.16); }
      }
      const down = pose('fall', length('fall')); down.a.once = down.b.once = true; down.mix = 1; solve(down, points, tall, 0, 0, 0, 0, m, 0);
      for (const h of ['handL', 'handR']) { expect(y(h), `${h} of ${seed}`).toBeLessThan(0.16); expect(y(h), `${h} of ${seed}`).toBeGreaterThan(0); }
    }
  });
  it('drop their arms as they land when knocked down with a gun up', () => {
    const view = new PeopleView(), cam = new THREE.PerspectiveCamera(72, 1.7, 0.06, 400); cam.position.set(0, 1.6, 0); cam.updateMatrixWorld();
    const b: Body = { x: 0, y: 0, z: -4, yaw: Math.PI, look: 137, walk: 0, swing: 0, down: 0, kind: 'goon', gang: 1, mode: 'fight', hp: 75, armed: true }, inner = view as unknown as { slots: { points: Float32Array }[]; pose: THREE.DataTexture };
    const hand = (n: string) => { const i = bone(n), p = inner.slots[0].points, m = inner.pose.image.data as Float32Array; return m[i * 12 + 4] * p[i * 3] + m[i * 12 + 5] * p[i * 3 + 1] + m[i * 12 + 6] * p[i * 3 + 2] + m[i * 12 + 7]; };
    for (let f = 0; f < 60; f++) view.update([b], cam, 1 / 60);
    expect(hand('handR')).toBeGreaterThan(1);
    Object.assign(b, { mode: 'down', hp: 0, armed: false }); for (let f = 0; f < 42; f++) { b.down = Math.min(1, b.down + 4 / 60); view.update([b], cam, 1 / 60); }
    for (const n of ['handL', 'handR']) expect(hand(n), n).toBeLessThan(0.16);
  });
  it('animate a full crowd quickly', () => {
    const view = new PeopleView(), cam = new THREE.PerspectiveCamera(72, 1.7, 0.06, 400); cam.position.set(0, 1.6, 0); cam.updateMatrixWorld();
    const crowd: Body[] = Array.from({ length: MAX }, (_, i) => ({ x: (i % 9) * 1.4 - 5.6, y: 0, z: -3 - Math.floor(i / 9) * 3, yaw: i, look: i * 31, walk: 0, swing: 0, down: 0, kind: kinds[i % 8][0], role: kinds[i % 8][1], mode: 'walk', hp: 50 }));
    for (let f = 0; f < 40; f++) view.update(crowd, cam, 1 / 60);
    const t: number[] = []; for (let f = 0; f < 60; f++) { crowd.forEach(b => { b.z += 0.02; }); const s = performance.now(); view.update(crowd, cam, 1 / 60); t.push(performance.now() - s); }
    t.sort((a, b) => a - b); console.log(`72 people: ${t[30].toFixed(2)} ms a frame, ${view.triangles} triangles`);
    expect(t[30]).toBeLessThan(3); expect(view.triangles).toBeLessThan(150000);
  });
});
