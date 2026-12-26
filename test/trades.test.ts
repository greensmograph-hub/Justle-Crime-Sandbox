import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import type { Game } from '../src/game/game';
import { HANDLE, OFF, SPELL, TRADES, busy, ply, toWorld } from '../src/game/trades';
import { PeopleView, type Body } from '../src/render/people';
import { FIXED, VERTS, bone } from '../src/render/peopleBody';
import { HAND_VERTS, fingersOf } from '../src/render/peopleGrip';
import { HEAD } from '../src/render/peopleData';
import { FAULTS } from '../src/sim/repairs';

const DT = 1 / 30;
const stand = (x: number, z: number) => ({ puffs: [] as { kind: string }[], sfx: vi.fn(), player: { x, y: 0, z } }) as unknown as Game;
/** One worker at a trade, watched for `seconds`. Returns how far the palms were from their marks, and how far the feet and knees went. */
function watch(trade: keyof typeof TRADES, stage: number, seconds = 4) {
  const g = stand(0, 2), view = new PeopleView(), cam = new THREE.PerspectiveCamera(72, 1.7, 0.06, 400); cam.position.set(2, 1.6, 2); cam.lookAt(0, 1, 0); cam.updateMatrixWorld();
  const work = busy(), b: Body = { x: 0, y: 0, z: 0, yaw: 0.7, look: 11, walk: 0, swing: 0, down: 0, kind: 'civ', mode: 'stand', trade: work.job };
  work.t = stage * (SPELL + 1.6);
  const miss: number[] = [], off: number[] = [], joints: Record<string, THREE.Vector3[]> = {};
  for (let f = 0; f * DT < seconds; f++) {
    ply(g, b, work, trade, 0.5, DT); view.update([b], cam, DT);
    if (f * DT < 2) continue;
    const [grip] = view.grips;
    for (const [side, r] of work.job.reach.entries()) {
      if (!r?.d || r.w < 0.999) continue; // only a hand that is on a handle
      const at = toWorld(b, [r.x, r.y, r.z]), on = side ? grip.left : grip.right, axis = side ? grip.leftAxis : grip.rightAxis, c = Math.cos(b.yaw), s = Math.sin(b.yaw), d = new THREE.Vector3(c * r.d[0] + s * r.d[2], r.d[1], c * r.d[2] - s * r.d[0]).normalize();
      miss.push(Math.hypot(on[0] - at.x, on[1] - at.y, on[2] - at.z)); off.push(new THREE.Vector3(...axis).angleTo(d));
    }
    const inner = view as unknown as { pose: THREE.DataTexture; slots: { points: Float32Array }[] }, d = inner.pose.image.data as unknown as Float32Array, points = inner.slots[0].points;
    for (const n of ['footL', 'footR', 'shinL', 'shinR']) {
      const i = bone(n), o = i * 12, [x, y, z] = points.subarray(i * 3, i * 3 + 3);
      (joints[n] ??= []).push(new THREE.Vector3(d[o] * x + d[o + 1] * y + d[o + 2] * z + d[o + 3], d[o + 4] * x + d[o + 5] * y + d[o + 6] * z + d[o + 7], d[o + 8] * x + d[o + 9] * y + d[o + 10] * z + d[o + 11]));
    }
  }
  const moved = Object.values(joints).map(list => Math.max(...list.map(p => p.distanceTo(list[0]))));
  return { miss: Math.max(...miss), off: Math.max(...off), moved: Math.max(...moved) };
}

/**
 * Each finger of each hand that is on a handle, at one stage of a trade, skinned as the graphics card does it: how near it
 * comes to the surface of the handle and how far any of it gets from that, in metres.
 */
function fingers(trade: keyof typeof TRADES, stage: number) {
  const g = stand(0, 2), view = new PeopleView(), cam = new THREE.PerspectiveCamera(72, 1.7, 0.06, 400); cam.position.set(2, 1.6, 2); cam.lookAt(0, 1, 0); cam.updateMatrixWorld();
  const work = busy(), b: Body = { x: 0, y: 0, z: 0, yaw: 0.7, look: 11, walk: 0, swing: 0, down: 0, kind: 'civ', mode: 'stand', trade: work.job };
  work.t = stage * (SPELL + 1.6);
  const inner = view as unknown as { shape: THREE.DataArrayTexture; pose: THREE.DataTexture; slots: { points: Float32Array; open: Float32Array }[] }, out: [string, number, number][] = [];
  for (let f = 0; f * DT < 6; f++) {
    ply(g, b, work, trade, 0.5, DT); view.update([b], cam, DT);
    if (f * DT < 2 || f % 6) continue;
    const [grip] = view.grips, shape = inner.shape.image.data as unknown as Float32Array, pose = inner.pose.image.data as unknown as Float32Array, { points, open } = inner.slots[0];
    for (const [side, r] of work.job.reach.entries()) {
      if (!r?.d || r.w < 0.999) continue;
      const on = new THREE.Vector3(...(side ? grip.left : grip.right)), along = new THREE.Vector3(...(side ? grip.leftAxis : grip.rightAxis)).normalize(), which = fingersOf(open, points, side as 0 | 1);
      for (let n = 0; n < 4; n++) {
        const far = HAND_VERTS[side].filter((_, i) => which[i] === n).map(v => {
          const at = new THREE.Vector3();
          for (let q = 0; q < 4; q++) { const w = FIXED.weights[v * 4 + q] / 255, m = FIXED.bones[v * 4 + q] * 12, row = (a: number) => pose[m + a * 4] * shape[v * 4] + pose[m + a * 4 + 1] * shape[v * 4 + 1] + pose[m + a * 4 + 2] * shape[v * 4 + 2] + pose[m + a * 4 + 3]; if (w) at.add(new THREE.Vector3(row(0), row(1), row(2)).multiplyScalar(w)); }
          at.sub(on); return at.addScaledVector(along, -at.dot(along)).length() - HANDLE[work.job.tool];
        });
        expect(far.length).toBeGreaterThan(2);
        out.push([`${side ? 'left' : 'right'} ${n}`, Math.min(...far), Math.max(...far)]);
      }
    }
  }
  return out;
}

describe('workers at a repair', () => {
  it('has a trade for everything that can be broken, with captured movements for it', () => {
    for (const k of [...Object.keys(FAULTS), 'walls', 'floor', 'clean'] as (keyof typeof TRADES)[]) {
      expect(TRADES[k].length, k).toBeGreaterThan(0);
      for (const q of TRADES[k]) expect(HEAD.clips[q.clip], `${k} ${q.stage}`).toBeDefined();
    }
  });
  it('keeps each hand closed round its handle all the way through, the feet planted and the knees still', () => {
    for (const k of Object.keys(TRADES) as (keyof typeof TRADES)[]) for (let i = 0; i < TRADES[k].length; i++) {
      const { miss, off, moved } = watch(k, i, SPELL + 1.5);
      expect(miss, `${k} ${TRADES[k][i].stage} hand off the handle`).toBeLessThan(0.03);
      expect(off, `${k} ${TRADES[k][i].stage} handle across the hand`).toBeLessThan(0.3);
      expect(moved, `${k} ${TRADES[k][i].stage} feet and knees`).toBeLessThan(0.03);
    }
  }, 60000);
  it('closes every finger round whatever tool is held, none through it and none standing off', () => {
    for (const k of Object.keys(TRADES) as (keyof typeof TRADES)[]) for (let i = 0; i < TRADES[k].length; i++) {
      for (const [finger, near, far] of fingers(k, i)) {
        const what = `${k} ${TRADES[k][i].stage} finger ${finger}`;
        expect(near, what).toBeGreaterThan(0); expect(near, what).toBeLessThan(0.008); expect(far, what).toBeLessThan(0.03);
      }
    }
  }, 60000);
  it('leaves hands as they were once the tool is put away', () => {
    const g = stand(0, 2), view = new PeopleView(), cam = new THREE.PerspectiveCamera(72, 1.7, 0.06, 400); cam.position.set(2, 1.6, 2); cam.lookAt(0, 1, 0); cam.updateMatrixWorld();
    const work = busy(), b: Body = { x: 0, y: 0, z: 0, yaw: 0, look: 11, walk: 0, swing: 0, down: 0, kind: 'civ', mode: 'stand' };
    view.update([b], cam, DT);
    const shape = () => ((view as unknown as { shape: THREE.DataArrayTexture }).shape.image.data as unknown as Float32Array).slice(0, VERTS * 4), open = shape();
    ply(g, b, work, 'door', 0, DT); b.trade = work.job; for (let f = 0; f < 90; f++) { ply(g, b, work, 'door', 0, DT); view.update([b], cam, DT); }
    expect(shape()).not.toEqual(open);
    b.trade = undefined; for (let f = 0; f < 90; f++) view.update([b], cam, DT);
    expect(shape()).toEqual(open);
  });
  it('is heard and throws things up at each stroke, only by somebody near', () => {
    for (const [far, x] of [[false, 2], [true, 80]] as const) {
      const g = stand(x, 0), work = busy(), at = { x: 0, y: 0, z: 0, yaw: 0 };
      for (let f = 0; f * DT < SPELL + 1; f++) ply(g, at, work, 'windows', 0, DT);
      const heard = vi.mocked(g.sfx).mock.calls.map(c => c[0]);
      if (far) { expect(heard).toEqual([]); expect(g.puffs).toEqual([]); continue; }
      // About a stroke every couple of seconds at the pry bar, then the sound for getting the stage right.
      expect(heard.filter(n => n === 'crackle').length).toBeGreaterThanOrEqual(4);
      expect(heard.filter(n => n === 'snap').length).toBeGreaterThanOrEqual(1);
      expect(g.puffs.length).toBeGreaterThan(4);
    }
  });
  it('goes through the stages one after another', () => {
    const g = stand(0, 0), work = busy(), at = { x: 0, y: 0, z: -OFF, yaw: 0 }, tools: string[] = [];
    for (let f = 0; f * DT < (SPELL + 1.6) * 3; f++) { ply(g, at, work, 'windows', 0, DT); if (tools.at(-1) !== work.job.tool) tools.push(work.job.tool); }
    expect(tools.slice(0, 3)).toEqual(['crowbar', 'hammer', 'cloth']);
  });
});
