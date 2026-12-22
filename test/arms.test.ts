import { describe, expect, it } from 'vitest';
import { ArmsMesh, bend, blendArm, clipLength, curl, newArm, playClip, type Arm, type Clip } from '../src/render/arms';
import { CLIPS } from '../src/render/handsData';

const NAMES = Object.keys(CLIPS) as Clip[], sound = (a: Arm) => [...a.wrist.toArray(), ...a.elbow.toArray(), ...a.turn.toArray(), ...a.fingers.flatMap(q => q.toArray())].every(Number.isFinite);
describe('first-person arms', () => {
  it('plays every clip on both arms with hands a person could reach with', () => {
    for (const c of NAMES) for (const side of [0, 1]) for (let t = 0; t <= clipLength(c); t += 0.05) {
      const a = playClip(newArm(), c, side, t); expect(sound(a)).toBe(true); expect(a.wrist.length()).toBeLessThan(0.95);
      expect(a.wrist.distanceTo(a.elbow), `${c} ${side} at ${t}`).toBeGreaterThan(0.15); expect(a.wrist.distanceTo(a.elbow)).toBeLessThan(0.4);
    }
  });
  it('loops the idle clips without a jump', () => { for (const c of ['guard', 'relax'] as const) expect(playClip(newArm(), c, 0, 0, true).wrist.distanceTo(playClip(newArm(), c, 0, clipLength(c) - 0.001, true).wrist)).toBeLessThan(0.01); });
  it('punches with the right hand for one clip and the left for the other', () => {
    const far = (c: Clip, side: number) => Math.min(...Array.from({ length: 20 }, (_, i) => playClip(newArm(), c, side, (i / 20) * clipLength(c)).wrist.z));
    expect(far('jabR', 0)).toBeLessThan(far('jabR', 1) - 0.1); expect(far('jabL', 1)).toBeLessThan(far('jabL', 0) - 0.1);
  });
  it('keeps the skin in one piece wherever a hand is put, even out of reach', () => {
    const m = new ArmsMesh(0xffffff), arms = [0, 1].map(s => { const a = curl(newArm(), 'grip', s); a.wrist.set(s ? -0.1 : 0.1, 0.1, -0.9); return bend(a, s); });
    for (const mix of [0, 0.5, 1]) {
      m.pose(arms.map((a, s) => blendArm(blendArm(newArm(), a, 1), playClip(newArm(), 'guard', s), mix)));
      const p = m.mesh.geometry.getAttribute('position'), index = m.mesh.geometry.index!; let longest = 0;
      for (let i = 0; i < index.count; i += 3) for (let k = 0; k < 3; k++) { const a = index.getX(i + k), b = index.getX(i + ((k + 1) % 3)); longest = Math.max(longest, Math.hypot(p.getX(a) - p.getX(b), p.getY(a) - p.getY(b), p.getZ(a) - p.getZ(b))); }
      expect(longest).toBeLessThan(0.3); expect(index.count / 3).toBeLessThanOrEqual(3000);
    }
  });
});
