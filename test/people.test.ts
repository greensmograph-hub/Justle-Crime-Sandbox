import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { DETAIL, MAX, MIDDLE, NEAR, PeopleView, type Body } from '../src/render/people';
import { BODY, BONES, FIXED, LEGR, LODS, PARTS, PROP0, VERTS, bone, dress, point } from '../src/render/peopleBody';
import { lookFor, riderLook, settle, wear } from '../src/render/peopleLooks';
import { FEMALE_FIRST, MALE_FIRST } from '../src/world/names';
import { BOTTOMS, HAIRS, HATS, SHOES, TOPS, type Look } from '../src/render/peopleWear';
import { STREETWEAR, STREETWEAR_WOMEN } from '../src/render/streetwear';
import { GANGWEAR, RACKS, nameGangs, racksFor, type District } from '../src/render/wardrobe';
import { UPPER_W, length, solve, type Clip, type Pose } from '../src/render/peopleMotion';
import { HEAD } from '../src/render/peopleData';

const pose = (clip: Clip, t: number): Pose => ({ a: { clip, t }, b: { clip, t }, mix: 0, phone: 0, aim: 0, aimPitch: 0, fist: 0, look: 0, lookUp: 0, gaze: 0, hurt: 0, seed: 0, sit: 0, seat: 0, busy: 0, yield: 0, tend: 0, carry: 0, time: 0 });
const kinds = [['civ', ''], ['cop', ''], ['goon', ''], ['clerk', ''], ['resident', 'worker'], ['resident', 'staff'], ['resident', 'guest'], ['resident', 'dancer']];

describe('people', () => {
  it('mixes all the street outfits and colour sets into everyday clothing and respects other assignments', () => {
    const key = (k: Partial<Look>) => [k.top, k.bottom, k.topColor, k.bottomColor].join('/');
    for (const [first, outfits] of [['Leon', STREETWEAR], ['Rosa', STREETWEAR_WOMEN]] as const) {
      expect(outfits.length).toBe(16);
      for (const sets of outfits) expect(new Set(sets.map(k => JSON.stringify(k))).size).toBe(4);
      const approved = new Map<string, number>(outfits.flatMap((sets, i) => sets.map(k => [key(k), i] as const))), seen = new Set<number>();
      let other = 0;
      for (let seed = 0; seed < 900; seed++) {
        const who = { seed, kind: 'civ', at: { district: 'projects' as const, hour: seed % 24 } };
        const k = lookFor({ ...who, first }), at = approved.get(key(k));
        if (at !== undefined) {
          seen.add(at);
          expect(k.prop).toBe('phone');
          expect(riderLook(k, 0).hat).toBe('helmet');
          expect(wear(k, { top: 'uniform', hat: 'police' })).toMatchObject({ top: 'uniform', hat: 'police', print: 'plain' });
        } else other++;
        expect(approved.has(key(lookFor({ ...who, first, at: { dress: ['street'] } })))).toBe(false);
      }
      expect(seen.size).toBe(16);
      expect(other).toBeGreaterThan(0);
    }
  });

  it('never put a passer-by in a street outfit that carries a gang\'s sign', () => {
    const signs: ((k: Partial<Look>) => boolean)[] = [k => k.hat === 'watchcap' && k.hatColor === 0x232f4a, k => k.neckwear === 'rope', k => k.hat === 'bucket' && k.turn === 1, k => k.neckwear === 'bandana', k => k.hat === 'flatcap', k => k.shades === 3, k => k.hatColor === 0xd8641e || k.hatColor === 0xe07020, k => k.hat === 'cowboy'];
    for (const k of [...STREETWEAR, ...STREETWEAR_WOMEN].flat() as Partial<Look>[]) for (const sign of signs) expect(sign(k), JSON.stringify(k)).toBe(false);
  });

  it('fit a helmet only on motorcycles and leave the saved outfit alone', () => {
    const original = wear(lookFor({ seed: 27, kind: 'civ' }), { hat: 'cap', top: 'jacket' });
    const saved = structuredClone(original);
    expect(riderLook(original)).toBe(original);
    expect(riderLook(original, 0, 0)).toBe(original);
    expect(riderLook(original, -0.2, 1)).toBe(original);
    for (const lean of [0, -0.25, 0.3]) {
      const rider = riderLook(original, lean);
      expect(rider.hat).toBe('helmet');
      expect(rider.topColor).toBe(original.topColor);
      expect(rider.print).toBe(original.print);
    }
    expect(original).toEqual(saved);
  });
  it('join both edges of gathered hair in position and lighting', () => {
    const v = new Float32Array(VERTS * 4), [start, end] = PARTS.drape;
    for (const hairKind of ['tail', 'bun'] as const) {
      dress({ ...lookFor({ seed: 11, kind: 'civ' }), hat: 'none', hairKind }, v);
      const cols = (end - start) / 6;
      for (let i = start; i < end; i += cols) {
        const j = i + cols - 1;
        expect(v.slice(i * 4, i * 4 + 4)).toEqual(v.slice(j * 4, j * 4 + 4));
      }
    }
  });
  it('are drawn when they turn up nearby after the places for drawing people are all taken', () => {
    const view = new PeopleView(), camera = new THREE.PerspectiveCamera(72, 1, 0.06, 400); camera.position.set(0, 1.6, 0); camera.updateMatrixWorld();
    const inner = view as unknown as { slots: { body: Body; used: number }[]; frame: number }, drawn = () => new Set(inner.slots.filter(q => q.used === inner.frame).map(q => q.body));
    const person = (look: number, x: number, z: number): Body => ({ x, y: 0, z, yaw: 0, look, walk: 0, swing: 0, down: 0, kind: 'civ' });
    const street = Array.from({ length: MAX + 8 }, (_, i) => person(i, (i % 10) - 5, -20 - i));
    for (let i = 0; i < 20; i++) view.update(street, camera, 0.016);
    expect(drawn().size).toBe(MAX);
    // A floor loads: its people come last in the list.
    const staff = person(500, 0, -3), guest = person(501, 1, -3);
    view.update([...street, staff, guest], camera, 0.016);
    expect(drawn().size).toBe(MAX); expect(drawn().has(staff)).toBe(true); expect(drawn().has(guest)).toBe(true);
    expect(drawn().has(street[MAX + 7])).toBe(false);
  });
  it('stay inside the drawing budget', () => {
    expect(DETAIL[0]).toBeLessThanOrEqual(3600); expect(DETAIL[1]).toBeLessThanOrEqual(910); expect(DETAIL[2]).toBeLessThanOrEqual(400);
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
    for (let seed = 0; seed < 60; seed++) {
      const cop = lookFor({ seed, kind: 'cop' }), guard = lookFor({ seed, kind: 'security' }); expect(['uniform', 'bomber', 'windbreaker']).toContain(cop.top); expect(['police', 'cap']).toContain(cop.hat); expect(cop.bag).toBe('duty'); expect(cop.topColor & 255, 'police are in blue').toBeGreaterThan((cop.topColor >> 16) + 24);
      expect(guard.word).toBe('SECURITY'); expect(cop.top === 'uniform' || cop.word === 'POLICE').toBe(true);
    }
    expect(lookFor({ seed: 9, kind: 'civ', first: 'Rosa' }).female).toBe(true); expect(lookFor({ seed: 9, kind: 'civ', first: 'Hector' }).female).toBe(false);
    expect(lookFor({ seed: 41, kind: 'civ' })).toEqual(lookFor({ seed: 41, kind: 'civ' }));
  });
  it('are all grown adults, short of old age, in many sizes', () => {
    const all = Array.from({ length: 600 }, (_, i) => lookFor({ seed: i * 131, kind: i % 5 ? 'civ' : 'goon', gang: i % 5 ? 0 : 1 + (i % 4), role: i % 25 ? '' : 'boss' })), heights = all.map(k => k.tall).sort((a, b) => a - b);
    for (const k of all) { expect(k.shape.old ?? 0).toBeLessThan(0.45); expect(k.tall).toBeGreaterThan(0.94); expect((k.hair >> 16) + ((k.hair >> 8) & 255) + (k.hair & 255), 'nobody is white haired').toBeLessThan(0x90 * 3 + 60); }
    expect(heights[570] - heights[30]).toBeGreaterThan(0.09); expect(new Set(all.map(k => k.hairKind)).size).toBeGreaterThan(20); expect(new Set(all.map(k => k.top)).size).toBeGreaterThan(20);
  });
  it('wear what suits the district and the hour', () => {
    const tops = (district: District, hour: number) => { const n: Record<string, number> = {}; for (let i = 0; i < 300; i++) { const k = lookFor({ seed: i * 77, kind: 'civ', at: { district, hour } }); n[k.top] = (n[k.top] ?? 0) + 1; } return n; }, sum = (n: Record<string, number>, ...k: string[]) => k.reduce((t, q) => t + (n[q] ?? 0), 0);
    expect(sum(tops('downtown', 12), 'suit', 'blazer', 'coat', 'shirt')).toBeGreaterThan(3 * sum(tops('projects', 12), 'suit', 'blazer', 'coat', 'shirt')); expect(sum(tops('industrial', 12), 'vest', 'coverall')).toBeGreaterThan(30); expect(sum(tops('downtown', 12), 'suit')).toBeGreaterThan(sum(tops('downtown', 23), 'suit'));
    expect(racksFor('clerk', '', { trade: 'garage' })[0][0]).toBe('mechanic'); expect(racksFor('resident', 'worker', { trade: 'bar', room: 'office' })).toEqual([['office', 2], ['shirtsleeves', 4]]);
    for (const r of Object.keys(RACKS)) expect(r.length).toBeGreaterThan(2);
  });
  it('dress for what they are doing in the street, each in their own way', () => {
    const at = (dress: (keyof typeof RACKS)[]) => Array.from({ length: 40 }, (_, i) => lookFor({ seed: i * 131, kind: 'civ', at: { district: 'suburb', hour: 22, dress } }));
    const builders = at(['hivis']); expect(builders.every(k => k.top === 'vest' && k.hat === 'hardhat')).toBe(true); expect(new Set(builders.map(k => `${k.topColor},${k.under},${k.hatColor},${k.bottom}`)).size).toBeGreaterThan(20);
    expect(at(['hooper']).every(k => k.bottom === 'shorts')).toBe(true);
  });
  it('show which gang they are in by what they wear, without all looking the same', () => {
    const names = Object.keys(GANGWEAR).slice(0, 8); nameGangs(names); const marks: ((k: Look) => boolean)[] = [k => k.hat === 'watchcap', k => k.neckwear === 'rope', k => k.hat === 'bucket' && k.turn === 1, k => k.neckwear === 'bandana', k => k.hat === 'flatcap', k => k.shades === 3, k => ['trucker', 'beanie', 'watchcap', 'hardhat'].includes(k.hat) && k.hatColor >> 16 > 0xc0, k => k.hat === 'cowboy'];
    names.forEach((n, g) => { const all = Array.from({ length: 40 }, (_, i) => lookFor({ seed: i * 991, kind: 'goon', gang: g + 1 })); for (const k of all) expect(marks[g](k), `${n}: ${JSON.stringify(k)}`).toBe(true); expect(new Set(all.map(k => `${k.top}${k.topColor}${k.bottom}${k.bottomColor}`)).size, n).toBeGreaterThan(12); });
    nameGangs([]);
  });
  it('can wear every piece there is, and pieces that would clash are taken back', () => {
    const v = new Float32Array(VERTS * 4), base = lookFor({ seed: 5, kind: 'civ' }), fine = (k: Look, name: string) => { dress(settle({ ...k }), v); for (let n = 0; n < VERTS * 4; n++) if (!Number.isFinite(v[n])) throw new Error(`${name}, vertex ${n >> 2}`); };
    for (const top of TOPS) fine(wear(base, { top }), top); for (const bottom of BOTTOMS) fine({ ...base, bottom }, bottom); for (const shoe of SHOES) fine({ ...base, shoe }, shoe); for (const hat of HATS) for (const hairKind of HAIRS) fine({ ...base, hat, hairKind }, `${hat} on ${hairKind}`);
    expect(settle({ ...base, hat: 'cap', hairKind: 'afro' }).hairKind).toBe('buzz'); expect(settle({ ...base, top: 'puffer', bag: 'backpack' }).bag).toBe('none');
  });
  it('keep their hands and forearms out of their bodies and coats', () => {
    // Counts points of the hands and forearms that end up inside the trunk, by looking along a line and counting the skin it crosses.
    const v = new Float32Array(VERTS * 4), m = new Float32Array(BONES * 12), Q = new Float32Array(BODY * 3), arm = (n: number) => FIXED.info[n * 3 + 1], tris: number[] = [], hands: number[] = [], tri = LODS[1];
    for (let i = 0; i < tri.length; i += 3) if ([0, 1, 2].every(j => tri[i + j] < BODY && arm(tri[i + j]) < 0)) tris.push(i); for (const n of new Set(tri)) if (n < BODY && arm(n) > 0.6) hands.push(n);
    let deep = 0, all = 0; const by: Record<string, number> = {}, poses: [Clip, Partial<Pose>][] = [['walk', {}], ['run', {}], ['swagger', {}], ['punch', {}], ['box', {}], ['idle', { sit: 1, seat: 0.45 }], ['idle', { sit: 1, seat: 0.4, busy: 1 }], ['walk', { carry: 1 }], ['idleTough', {}]];
    for (let i = 0; i < 24; i++) {
      const k = lookFor({ seed: i * 313, kind: i % 3 ? 'civ' : 'goon', gang: i % 3 ? 0 : 1 + (i % 8), at: { district: 'downtown', hour: 12 } }), { points, tall } = dress(k, v);
      for (const [c, p] of poses) for (const t of [0.2, 0.7]) {
        solve({ ...pose(c, t * length(c)), ...p }, points, tall, 0, 0, 0, 0, m, 0);
        for (let n = 0; n < BODY; n++) for (let r = 0; r < 3; r++) { let q = 0; for (let j = 0; j < 4; j++) { const b = FIXED.bones[n * 4 + j] * 12 + r * 4, w = FIXED.weights[n * 4 + j] / 255; if (w) q += w * (m[b] * v[n * 4] + m[b + 1] * v[n * 4 + 1] + m[b + 2] * v[n * 4 + 2] + m[b + 3]); } Q[n * 3 + r] = q; }
        for (const h of hands) {
          const x = Q[h * 3], y = Q[h * 3 + 1], z = Q[h * 3 + 2]; let cross = 0, ahead = 0; all++;
          for (const i2 of tris) { const a = tri[i2] * 3, b = tri[i2 + 1] * 3, d = tri[i2 + 2] * 3, D = (Q[b + 1] - Q[d + 1]) * (Q[a] - Q[d]) + (Q[d] - Q[b]) * (Q[a + 1] - Q[d + 1]); if (Math.abs(D) < 1e-12) continue; const s = ((Q[b + 1] - Q[d + 1]) * (x - Q[d]) + (Q[d] - Q[b]) * (y - Q[d + 1])) / D, u = ((Q[d + 1] - Q[a + 1]) * (x - Q[d]) + (Q[a] - Q[d]) * (y - Q[d + 1])) / D; if (s >= 0 && u >= 0 && s + u <= 1) { if (s * Q[a + 2] + u * Q[b + 2] + (1 - s - u) * Q[d + 2] > z) cross++; else ahead++; } }
          if (cross & ahead & 1) { deep++; const name = `${c}${p.sit ? ' sitting' : p.carry ? ' carrying' : ''}`; by[name] = (by[name] ?? 0) + 1; }
        }
      }
    }
    console.log(`${((deep / all) * 100).toFixed(2)}% of hand and forearm points inside the body`, by); expect(deep / all).toBeLessThan(0.002);
  });
  it('bend their fingers toward the palm, further in a fist', () => {
    const v = new Float32Array(VERTS * 4), m = new Float32Array(BONES * 12), { points, tall } = dress(lookFor({ seed: 3, kind: 'civ' }), v);
    const at = (b: number, n: number) => [0, 1, 2].map(r => m[b * 12 + r * 4] * points[n * 3] + m[b * 12 + r * 4 + 1] * points[n * 3 + 1] + m[b * 12 + r * 4 + 2] * points[n * 3 + 2] + m[b * 12 + r * 4 + 3]), sub = (a: number[], b: number[]) => a.map((x, i) => x - b[i]), dot = (a: number[], b: number[]) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross = (a: number[], b: number[]) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
    for (const s of ['L', 'R']) {
      const hand = bone(`hand${s}`), fing = bone(`fing${s}`), tip = bone(`tip${s}`), end = point(`finger3-3.${s}____tail`);
      // How far the knuckles and then the middle joints are bent toward the palm, in radians.
      const bent = (fist: number) => {
        solve({ ...pose('idle', 0.3), fist }, points, tall, 0, 0, 0, 0, m, 0); const back = sub(at(hand, fing), at(hand, hand)), across = sub(at(hand, point(`finger5-1.${s}____head`)), at(hand, point(`finger2-1.${s}____head`))), palm = cross(back, across).map(x => x * (s === 'L' ? -1 : 1)), first = sub(at(fing, tip), at(fing, fing)), last = sub(at(tip, end), at(tip, tip));
        const angle = (f: number[]) => Math.atan2(dot(f, palm) / Math.hypot(...palm), dot(f, back) / Math.hypot(...back)); return [angle(first), angle(last) - angle(first)];
      };
      const [open, openTip] = bent(0), [shut, shutTip] = bent(1); expect(open).toBeGreaterThan(0.05); expect(shut).toBeGreaterThan(open + 0.8); expect(Math.abs(shutTip - openTip)).toBeGreaterThan(0.8);
    }
  });
  it('stand on straight legs with their feet flat', () => {
    const v = new Float32Array(VERTS * 4), m = new Float32Array(BONES * 12), { points, tall } = dress(lookFor({ seed: 3, kind: 'civ' }), v);
    for (const c of ['idle', 'talk', 'phone'] as Clip[]) for (const t of [0.1, 0.5, 0.9]) for (const s of ['L', 'R']) {
      solve(pose(c, t * length(c)), points, tall, 0, 0, 0, 0, m, 0); const at = (n: string) => { const b = bone(n); return [0, 1, 2].map(r => m[b * 12 + r * 4] * points[b * 3] + m[b * 12 + r * 4 + 1] * points[b * 3 + 1] + m[b * 12 + r * 4 + 2] * points[b * 3 + 2] + m[b * 12 + r * 4 + 3]); };
      const h = at(`thigh${s}`), k = at(`shin${s}`), f = at(`foot${s}`), a = k.map((x, i) => x - h[i]), b = f.map((x, i) => x - k[i]); expect(a.reduce((n, x, i) => n + x * b[i], 0) / Math.hypot(...a) / Math.hypot(...b)).toBeGreaterThan(0.93);
      expect(m[bone(`foot${s}`) * 12 + 5] / tall).toBeGreaterThan(0.99);
    }
  });
  it('wear trousers with room at the ankle, unless they are leggings', () => {
    const v = new Float32Array(VERTS * 4), base = lookFor({ seed: 4, kind: 'civ', first: 'Marcus' }), ankle = (bottom: Look['bottom']) => dress(settle({ ...base, female: false, shoe: 'sneaker', bottom }), v).points[LEGR + 2];
    expect(ankle('jeans')).toBeGreaterThan(ankle('leggings') + 0.015); expect(ankle('baggy')).toBeGreaterThan(ankle('jeans') + 0.01);
  });
  it('wear long sleeves that run on to the wrist in one line, with no turned up end', () => {
    const v = new Float32Array(VERTS * 4), cols = (PARTS.cuff[1] - PARTS.cuff[0]) / 8, wide = (from: number) => { const c = [0, 1, 2].map(j => { let n = 0; for (let q = 0; q < cols; q++) n += v[(from + q) * 4 + j]; return n / cols; }); let r = 0; for (let q = 0; q < cols; q++) r += Math.hypot(...c.map((x, j) => v[(from + q) * 4 + j] - x)) / cols; return r; };
    for (const female of [false, true]) for (const top of ['shirt', 'long', 'sweater', 'leather', 'suit', 'coat'] as const) for (let seed = 0; seed < 6; seed++) {
      dress(settle({ ...lookFor({ seed: seed * 37, kind: 'civ', first: female ? 'Maria' : 'Marcus' }), female, top }), v);
      for (const arm of [1, 3]) { const at = PARTS.cuff[0] + arm * 2 * cols, start = wide(at), end = wide(at + cols); expect(start, top).toBeGreaterThan(0.02); expect(end, top).toBeLessThan(start * 1.12); }
    }
  });
  it('keep their feet on the ground and their heads up through every clip', () => {
    const v = new Float32Array(VERTS * 4), { points, tall } = dress(lookFor({ seed: 3, kind: 'civ' }), v), m = new Float32Array(BONES * 12);
    const at = (b: number, r: number) => m[b * 12 + r * 4] * points[b * 3] + m[b * 12 + r * 4 + 1] * points[b * 3 + 1] + m[b * 12 + r * 4 + 2] * points[b * 3 + 2] + m[b * 12 + r * 4 + 3];
    for (const c of Object.keys(HEAD.clips) as Clip[]) for (let i = 0; i < 12; i++) {
      solve(pose(c, (i / 12) * length(c)), points, tall, 0, 0, 0, 0, m, 0); expect(m.every(Number.isFinite)).toBe(true); if (c === 'fall') continue;
      const foot = Math.min(at(bone('toeL'), 1), at(bone('toeR'), 1), at(bone('footL'), 1), at(bone('footR'), 1)); expect(foot, `${c} foot`).toBeGreaterThan(0); expect(foot, `${c} foot`).toBeLessThan(c === 'run' ? 0.35 : 0.12);
      expect(at(bone('head'), 1), `${c} head`).toBeGreaterThan(c === 'crouchTend' ? 0.65 : 1.1);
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
  it('walk with a box standing on their upturned hands', () => {
    const view = new PeopleView(), cam = new THREE.PerspectiveCamera(72, 1.7, 0.06, 400); cam.position.set(0, 1.6, 0); cam.updateMatrixWorld();
    const b: Body = { x: 0, y: 0, z: -4, yaw: 0, look: 137, walk: 0, swing: 0, down: 0, kind: 'civ', carries: 'carton' }, inner = view as unknown as { slots: { points: Float32Array }[]; pose: THREE.DataTexture };
    const hand = (n: string) => { const i = bone(n), p = inner.slots[0].points, m = inner.pose.image.data as Float32Array; return m[i * 12 + 4] * p[i * 3] + m[i * 12 + 5] * p[i * 3 + 1] + m[i * 12 + 6] * p[i * 3 + 2] + m[i * 12 + 7]; };
    for (let f = 0; f < 90; f++) { b.z -= 1.25 / 60; view.update([b], cam, 1 / 60); if (f < 45) continue; const [box] = view.carried; for (const n of ['handL', 'handR']) { expect(box.y - hand(n), n).toBeGreaterThan(-0.02); expect(box.y - hand(n), n).toBeLessThan(0.06); } }
    expect(view.carried[0].item).toBe('carton');
  });
  it('layers upper-body clips across the spine without disturbing legs, and keeps overlays working', () => {
    const v = new Float32Array(VERTS * 4), { points, tall } = dress(lookFor({ seed: 7, kind: 'civ' }), v);
    const mBase = new Float32Array(BONES * 12), mSplit = new Float32Array(BONES * 12);
    const lowerBones = ['thighL', 'shinL', 'footL', 'toeL', 'thighR', 'shinR', 'footR', 'toeR'];
    const posOf = (m: Float32Array, name: string) => { const b = bone(name); return [0, 1, 2].map(r => m[b * 12 + r * 4] * points[b * 3] + m[b * 12 + r * 4 + 1] * points[b * 3 + 1] + m[b * 12 + r * 4 + 2] * points[b * 3 + 2] + m[b * 12 + r * 4 + 3]); };
    const dist = (a: number[], b: number[]) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

    // Check smooth mask weights across spine
    expect(UPPER_W[bone('hips')]).toBe(0);
    expect(UPPER_W[bone('spine')]).toBeGreaterThan(0);
    expect(UPPER_W[bone('spine')]).toBeLessThan(UPPER_W[bone('chest')]);
    expect(UPPER_W[bone('chest')]).toBeLessThan(UPPER_W[bone('armR')]);
    expect(UPPER_W[bone('armR')]).toBe(1);

    // Works standing, walking, and seated: lower legs stay identical, arms move to the upper clip
    for (const [baseClip, extra] of [['idle', {}], ['walk', {}], ['idle', { sit: 1, seat: 0.45, busy: 0 }]] as [Clip, Partial<Pose>][]) {
      const base: Pose = { ...pose(baseClip, 0.35), ...extra };
      const split: Pose = { ...base, upper: { a: { clip: 'argue', t: 0.5 }, b: { clip: 'argue', t: 0.5 }, mix: 1, weight: 1 } };
      solve(base, points, tall, 0, 0, 0, 0, mBase, 0);
      solve(split, points, tall, 0, 0, 0, 0, mSplit, 0);
      for (const n of lowerBones) expect(dist(posOf(mBase, n), posOf(mSplit, n)), `${baseClip} ${n}`).toBeLessThan(1e-4);
      expect(Math.max(dist(posOf(mBase, 'handL'), posOf(mSplit, 'handL')), dist(posOf(mBase, 'handR'), posOf(mSplit, 'handR'))), `${baseClip} hands`).toBeGreaterThan(0.05);
    }

    // Overlays (phone, aim, carry, tend, sit, astride) remain finite and functional on top
    for (const ov of [{ phone: 1 }, { aim: 1 }, { carry: 1 }, { tend: 1, time: 0.5 }, { sit: 1, seat: 0.45 }, { sit: 1, seat: 0.55, astride: 1 }] as Partial<Pose>[]) {
      const p: Pose = { ...pose('walk', 0.3), ...ov, upper: { a: { clip: 'talk', t: 0.4 }, b: { clip: 'talk', t: 0.4 }, mix: 1, weight: 0.5 } };
      solve(p, points, tall, 0, 0, 0, 0, mSplit, 0);
      expect(mSplit.every(Number.isFinite)).toBe(true);
    }
  });
  it('has all 16 new clips within the 300 KB peopleData.ts growth budget', () => {
    const added: Clip[] = ['talk2', 'talk3', 'point', 'shrug', 'wave', 'crossArms', 'drink', 'handOver', 'walkBrisk', 'walkCasual', 'turnSpot', 'stepBack', 'crouchTend', 'leanTable', 'leanWall', 'stagger'];
    for (const c of added) expect(HEAD.clips[c], c).toBeDefined();
    // Nine for the apartment trades, and three dances for a block on vapes.
    expect(Object.keys(HEAD.clips).length).toBe(33 + 9 + 3);
  });
  it('picks varied walks, stances and talk styles by seed, consistently per person', () => {
    const view = new PeopleView(), cam = new THREE.PerspectiveCamera(72, 1.7, 0.06, 400); cam.position.set(0, 1.6, 5); cam.updateMatrixWorld();
    const list: Body[] = Array.from({ length: 24 }, (_, i) => ({ x: i * 1.2 - 12, y: 0, z: -4, yaw: 0, look: 100 + i * 73, walk: 0, swing: 0, down: 0, kind: 'civ' }));
    for (let f = 0; f < 6; f++) view.update(list, cam, 1 / 60);
    const slots = (view as unknown as { slots: { stride: Clip; stand: Clip; talkClip: Clip }[] }).slots.slice(0, 24);
    expect(new Set(slots.map(s => s.stride)).size).toBeGreaterThanOrEqual(4);
    expect(new Set(slots.map(s => s.stand)).size).toBeGreaterThanOrEqual(3);
    expect(new Set(slots.map(s => s.talkClip)).size).toBe(3);
  });
  it('keeps the feet still under gestures taken from somebody walking about', () => {
    const view = new PeopleView(), cam = new THREE.PerspectiveCamera(72, 1.7, 0.06, 400); cam.position.set(0, 1.6, 5); cam.updateMatrixWorld();
    for (const clip of ['talk3', 'argue'] as const) {
      const list: Body[] = [{ x: 0, y: 0, z: 0, yaw: 0, look: 7, walk: 0, swing: 0, down: 0, kind: 'civ', pose: { clip } }];
      for (let f = 0; f < 30; f++) view.update(list, cam, 1 / 60);
      const { pose } = (view as unknown as { at: Map<Body, { pose: Pose }> }).at.get(list[0])!;
      expect(pose.b.clip, clip).toBe('idle');
      expect(pose.upper!.b.clip, clip).toBe(clip);
      expect(pose.upper!.weight, clip).toBeGreaterThan(0.5);
    }
  });
  it('grounds planted feet with low slide during walk, stop, and run', () => {
    const DT = 1 / 60, FOOTL = bone('footL'), TOEL = bone('toeL'), FOOTR = bone('footR'), TOER = bone('toeR');
    const markers = [FOOTL, TOEL, FOOTR, TOER];
    const measure = (stride: Clip, steps: number, warmup: number, fn: (f: number, b: Body) => void) => {
      const view = new PeopleView(), cam = new THREE.PerspectiveCamera(72, 1.7, 0.06, 400);
      const b: Body = { x: 0, y: 0, z: 0, yaw: 0, look: 137, walk: 0, swing: 0, down: 0, kind: 'civ', mode: 'walk' };
      const inner = view as unknown as { slots: { points: Float32Array; tall: number; stride: Clip }[]; pose: THREE.DataTexture };
      view.update([b], cam, DT); view.update([b], cam, DT); inner.slots[0].stride = stride;
      const px = [0, 0, 0, 0], pz = [0, 0, 0, 0], wd = [false, false, false, false];
      let slip = 0, dur = 0;
      for (let f = 0; f < warmup + steps; f++) {
        fn(f, b); cam.position.set(b.x, 1.6, b.z + 5); cam.lookAt(b.x, 1, b.z); cam.updateMatrixWorld();
        view.update([b], cam, DT);
        const s = inner.slots[0], m = inner.pose.image.data as Float32Array, p = s.points;
        const jw = (bi: number) => { const o = bi * 12, jx = p[bi * 3], jy = p[bi * 3 + 1], jz = p[bi * 3 + 2]; return [m[o] * jx + m[o + 1] * jy + m[o + 2] * jz + m[o + 3], m[o + 4] * jx + m[o + 5] * jy + m[o + 6] * jz + m[o + 7], m[o + 8] * jx + m[o + 9] * jy + m[o + 10] * jz + m[o + 11]]; };
        const minH = Math.min(...markers.map(bi => jw(bi)[1] - b.y - p[bi * 3 + 1] * s.tall));
        for (let k = 0; k < 4; k++) {
          const w = jw(markers[k]), h = w[1] - b.y - p[markers[k] * 3 + 1] * s.tall, down = h < 0.035 && h - minH < 0.015;
          if (f >= warmup && down && wd[k]) { slip += Math.hypot(w[0] - px[k], w[2] - pz[k]); dur += DT; }
          px[k] = w[0]; pz[k] = w[2]; wd[k] = down;
        }
      }
      return dur > 0 ? slip / dur : 0;
    };
    expect(measure('walk', 180, 30, (_, b) => { b.z -= 1.35 * DT; })).toBeLessThan(0.2);
    expect(measure('run', 180, 30, (_, b) => { b.z -= 3.6 * DT; })).toBeLessThan(0.15);
    expect(measure('walk', 120, 60, (f, b) => { if (f < 80) b.z -= 1.35 * DT; else if (f < 100) b.z -= 1.35 * (1 - (f - 80) / 20) * DT; })).toBeLessThan(0.2);
  });
  it('never snaps a knee from one frame to the next, plays a one-off gesture again, steps back and keeps dancers dancing', () => {
    const DT = 1 / 60, view = new PeopleView(), cam = new THREE.PerspectiveCamera(72, 1.7, 0.06, 400);
    type Slot = { points: Float32Array; pose: Pose };
    const inner = view as unknown as { slots: Slot[]; pose: THREE.DataTexture };
    const b: Body = { x: 0, y: 0, z: 0, yaw: 0, look: 1078, walk: 0, swing: 0, down: 0, kind: 'civ' };
    const step = () => { cam.position.set(0, 1.6, b.z + 5); cam.lookAt(0, 1, b.z); cam.updateMatrixWorld(); view.update([b], cam, DT); };
    const knee = () => { const s = inner.slots[0], m = inner.pose.image.data as Float32Array, i = bone('shinL'), p = s.points; return [0, 1, 2].map(r => m[i * 12 + r * 4] * p[i * 3] + m[i * 12 + r * 4 + 1] * p[i * 3 + 1] + m[i * 12 + r * 4 + 2] * p[i * 3 + 2] + m[i * 12 + r * 4 + 3] - (r === 2 ? b.z : 0)); };
    let was: number[] = [];
    for (let f = 0; f < 300; f++) { b.z -= 1.25 * DT; step(); const now = knee(); if (f > 30) expect(Math.hypot(...now.map((v, k) => v - was[k])), `frame ${f}`).toBeLessThan(0.12); was = now; }
    for (let f = 0; f < 60; f++) { b.z += 0.8 * DT; step(); }
    expect(inner.slots[0].pose.b.clip).toBe('stepBack');
    for (let f = 0; f < 60; f++) step();
    for (let turn = 0; turn < 2; turn++) {
      b.pose = { upper: 'drink' }; for (let f = 0; f < 30; f++) step(); expect(inner.slots[0].pose.upper!.b.t).toBeLessThan(1);
      for (let f = 0; f < 300; f++) step(); expect(inner.slots[0].pose.upper!.weight).toBeLessThan(0.05);
      b.pose = undefined; for (let f = 0; f < 30; f++) step();
    }
    const dancer: Body = { x: 0, y: 0, z: -4, yaw: 0, look: 5, walk: 0, swing: 0.7, down: 0, kind: 'civ', role: 'dancer' }, floor = new PeopleView();
    for (let f = 0; f < 120; f++) { dancer.yaw = Math.sin(f * DT * 5) * 0.9; floor.update([dancer], cam, DT); expect((floor as unknown as { slots: Slot[] }).slots[0].pose.b.clip).toBe('dance'); }
  });
  it('animate a full crowd quickly', () => {
    const view = new PeopleView(), cam = new THREE.PerspectiveCamera(72, 1.7, 0.06, 400); cam.position.set(0, 1.6, 0); cam.updateMatrixWorld();
    const crowd: Body[] = Array.from({ length: MAX }, (_, i) => ({ x: (i % 9) * 1.4 - 5.6, y: 0, z: -3 - Math.floor(i / 9) * 3, yaw: i, look: i * 31, walk: 0, swing: 0, down: 0, kind: kinds[i % 8][0], role: kinds[i % 8][1], mode: 'walk', hp: 50 }));
    for (let f = 0; f < 40; f++) view.update(crowd, cam, 1 / 60);
    const t: number[] = []; for (let f = 0; f < 60; f++) { crowd.forEach(b => { b.z += 0.02; }); const s = performance.now(); view.update(crowd, cam, 1 / 60); t.push(performance.now() - s); }
    t.sort((a, b) => a - b); console.log(`72 people: ${t[30].toFixed(2)} ms a frame, ${view.triangles} triangles`);
    expect(t[30]).toBeLessThan(3); expect(view.triangles).toBeLessThan(150000);
  });
  it('holds the cellphone squarely in the palm and angled along the face', () => {
    const k = lookFor({ seed: 10, kind: 'civ' });
    expect(k.prop).toBe('phone');
    const out = new Float32Array(VERTS * 4);
    const { points } = dress(k, out);
    const p = pose('idle', 0);
    p.phone = 1;
    const M = new Float32Array(BONES * 12);
    solve(p, points, k.tall, 0, 0, 0, 0, M, 0);
    const xform = (b: number, v: [number, number, number]): [number, number, number] => [
      M[b * 12] * v[0] + M[b * 12 + 1] * v[1] + M[b * 12 + 2] * v[2] + M[b * 12 + 3],
      M[b * 12 + 4] * v[0] + M[b * 12 + 5] * v[1] + M[b * 12 + 6] * v[2] + M[b * 12 + 7],
      M[b * 12 + 8] * v[0] + M[b * 12 + 9] * v[1] + M[b * 12 + 10] * v[2] + M[b * 12 + 11],
    ];
    const hB = bone('handR');
    const J = (n: number): [number, number, number] => [points[n * 3], points[n * 3 + 1], points[n * 3 + 2]];
    const h0 = J(bone('handR')), f0 = J(bone('fingR'));
    const palmW = xform(hB, [(h0[0] + f0[0]) / 2, (h0[1] + f0[1]) / 2, (h0[2] + f0[2]) / 2]);
    const vAt = (idx: number): [number, number, number] => xform(hB, [out[idx * 4], out[idx * 4 + 1], out[idx * 4 + 2]]);
    const avg = (from: number, count: number): [number, number, number] => {
      const s: [number, number, number] = [0, 0, 0];
      for (let i = 0; i < count; i++) { const v = vAt(from + i); s[0] += v[0]; s[1] += v[1]; s[2] += v[2]; }
      return [s[0] / count, s[1] / count, s[2] / count];
    };
    const phoneW = avg(PROP0, 8), antW = avg(PROP0 + 8, 8);
    // Phone sits squarely in the palm (< 3.5 cm from palm center) and antenna extends upward above handset.
    expect(Math.hypot(phoneW[0] - palmW[0], phoneW[1] - palmW[1], phoneW[2] - palmW[2])).toBeLessThan(0.035);
    expect(antW[1]).toBeGreaterThan(phoneW[1] + 0.04);
    expect(antW[2]).toBeGreaterThan(phoneW[2] + 0.04);
  });
  it('matches every first name to the right gender', () => {
    for (const first of MALE_FIRST) expect(lookFor({ seed: 7, kind: 'civ', first }).female, first).toBe(false);
    for (const first of FEMALE_FIRST) expect(lookFor({ seed: 7, kind: 'civ', first }).female, first).toBe(true);
  });
});
