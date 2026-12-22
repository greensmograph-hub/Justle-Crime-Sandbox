// Turns the arms pack into src/render/handsData.ts. See README.md.
import { readFileSync, writeFileSync } from 'node:fs';
import { Matrix4, Quaternion, Vector3 } from 'three';

const [glb, skin] = process.argv.slice(2), file = readFileSync(glb), size = file.readUInt32LE(12), gltf = JSON.parse(file.toString('utf8', 20, 20 + size)), body = 28 + size;
const TYPES = { 5121: [Uint8Array, 1], 5123: [Uint16Array, 2], 5125: [Uint32Array, 4], 5126: [Float32Array, 4] }, WIDTH = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 };
const read = i => { const a = gltf.accessors[i], v = gltf.bufferViews[a.bufferView], [T, n] = TYPES[a.componentType], at = body + (v.byteOffset ?? 0) + (a.byteOffset ?? 0); return new T(file.buffer.slice(file.byteOffset + at, file.byteOffset + at + a.count * WIDTH[a.type] * n)); };
const { nodes } = gltf, id = n => nodes.findIndex(k => k.name === n), parent = nodes.map((_, i) => nodes.findIndex(k => k.children?.includes(i)));

/** Our order of bones for one arm. Shoulders hardly show, so their share of the skin goes to the upper arm. */
const FINGERS = ['palm.01', 'palm.02', 'palm.03', 'palm.04', ...['thumb', 'f_index', 'f_middle', 'f_ring', 'f_pinky'].flatMap(f => [1, 2, 3].map(k => `${f}.0${k}`))], BONES = ['upper_arm', 'forearm', 'hand', ...FINGERS], SIDES = ['R', 'L'];
/** Clips the game plays, how many frames a second to keep, and the seconds to keep. */
const CLIPS = { guard: ['guard_idle', 8], relax: ['relax', 8], draw: ['guard_draw', 15], jabR: ['jab.R', 20], jabL: ['jab.L', 20], grab: ['grab.L', 15], push: ['push.L', 15], grip: ['knife_idle', 0], point: ['finger_gun_idle', 0], open: ['push.R', 0, 0.4] };

const local = nodes.map(n => ({ t: new Vector3(...(n.translation ?? [0, 0, 0])), r: new Quaternion(...(n.rotation ?? [0, 0, 0, 1])), s: new Vector3(...(n.scale ?? [1, 1, 1])) }));
function world(pose) { const done = []; const go = i => (done[i] ??= (parent[i] < 0 ? new Matrix4() : go(parent[i]).clone()).multiply(new Matrix4().compose(pose[i].t, pose[i].r, pose[i].s))); nodes.forEach((_, i) => go(i)); return done; }
function sample(clip, time) {
  const pose = local.map(l => ({ t: l.t.clone(), r: l.r.clone(), s: l.s.clone() }));
  for (const c of clip.channels) {
    const s = clip.samplers[c.sampler], times = read(s.input), v = read(s.output), p = pose[c.target.node]; let i = 0; while (i < times.length - 2 && times[i + 1] < time) i++;
    const j = Math.min(i + 1, times.length - 1), k = s.interpolation === 'STEP' || j === i ? 0 : Math.min(1, Math.max(0, (time - times[i]) / (times[j] - times[i])));
    if (c.target.path === 'rotation') p.r.fromArray(v, i * 4).slerp(new Quaternion().fromArray(v, j * 4), k); else p[c.target.path[0]].fromArray(v, i * 3).lerp(new Vector3().fromArray(v, j * 3), k);
  }
  return pose;
}
const place = m => new Vector3().setFromMatrixPosition(m), turned = m => { const q = new Quaternion(); m.decompose(new Vector3(), q, new Vector3()); return q; };

// The pack looks along +z. We look along -z.
const about = new Quaternion(0, 1, 0, 0), joints = gltf.skins[0].joints, inverse = read(gltf.skins[0].inverseBindMatrices), bind = n => new Matrix4().fromArray(inverse, joints.indexOf(id(n)) * 16).invert().premultiply(new Matrix4().makeRotationFromQuaternion(about));
const eye = place(world(local)[id('camera')]).applyQuaternion(about), rest = [], basis = [];
for (const s of SIDES) {
  const at = BONES.map(b => bind(`${b}.${s}`)); for (const m of at) { const p = place(m).sub(eye); m.setPosition(p); }
  // Our own way of holding a hand: the knuckles are at -z, the back is up, and x goes from left to right.
  const k = n => place(at[BONES.indexOf(n)]), z = k('hand').sub(k('f_middle.01')).normalize(), x = k('f_pinky.01').sub(k('f_index.01')).multiplyScalar(s === 'R' ? 1 : -1); x.addScaledVector(z, -x.dot(z)).normalize();
  const frame = new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(x, new Vector3().crossVectors(z, x), z));
  basis.push(turned(at[2]).invert().multiply(frame)); rest.push(at);
}

const shorts = [], put = (v, k) => shorts.push(Math.max(-32767, Math.min(32767, Math.round(v * k)))), index = {};
for (const [name, [from, rate, start = 0]] of Object.entries(CLIPS)) {
  const clip = gltf.animations.find(a => a.name === from), length = Math.max(...clip.samplers.map(s => gltf.accessors[s.input].max[0])), count = rate ? Math.round(length * rate) + 1 : 1; index[name] = [shorts.length, count, +length.toFixed(3)];
  for (let f = 0; f < count; f++) {
    const w = world(sample(clip, rate ? (f / (count - 1)) * length : start)), pose = sample(clip, rate ? (f / (count - 1)) * length : start), cam = place(w[id('camera')]);
    SIDES.forEach((s, side) => {
      const hand = w[id(`hand.${s}`)], see = m => place(m).sub(cam).applyQuaternion(about);
      for (const v of [see(hand), see(w[id(`forearm.${s}`)])]) for (const c of v.toArray()) put(c, 16384);
      const q = about.clone().multiply(turned(hand)).multiply(basis[side]); if (q.w < 0) q.set(-q.x, -q.y, -q.z, -q.w); for (const c of q.toArray()) put(c, 32767);
      for (const b of FINGERS) { const r = pose[id(`${b}.${s}`)].r; if (r.w < 0) r.set(-r.x, -r.y, -r.z, -r.w); for (const c of r.toArray()) put(c, 32767); }
    });
  }
}

// One mesh for both arms: position, normal, uv, two sets of four for the bones.
const prim = gltf.meshes[0].primitives[0], P = read(prim.attributes.POSITION), N = read(prim.attributes.NORMAL), UV = read(prim.attributes.TEXCOORD_0), J = read(prim.attributes.JOINTS_0), W = read(prim.attributes.WEIGHTS_0), n = P.length / 3;
const slot = joints.map(j => { const [, b, s] = nodes[j].name.match(/^(.*)\.([RL])$/) ?? []; const k = b === 'shoulder' ? 0 : BONES.indexOf(b); return s && k >= 0 ? SIDES.indexOf(s) * BONES.length + k : 0; });
const v = new Vector3(), pos = new Int16Array(n * 3), nor = new Int8Array(n * 3), uv = new Uint16Array(n * 2), bone = new Uint8Array(n * 4), weight = new Uint8Array(n * 4), full = W instanceof Uint8Array ? 255 : W instanceof Uint16Array ? 65535 : 1;
for (let i = 0; i < n; i++) {
  v.fromArray(P, i * 3).applyQuaternion(about).sub(eye); pos.set(v.toArray().map(c => Math.round(c * 16384)), i * 3); v.fromArray(N, i * 3).applyQuaternion(about); nor.set(v.toArray().map(c => Math.round(c * 127)), i * 3);
  for (let k = 0; k < 2; k++) uv[i * 2 + k] = Math.round(Math.min(1, Math.max(0, UV[i * 2 + k])) * 65535);
  for (let k = 0; k < 4; k++) { bone[i * 4 + k] = slot[J[i * 4 + k]]; weight[i * 4 + k] = Math.round((W[i * 4 + k] / full) * 255); }
}
const b64 = a => Buffer.from(a.buffer, a.byteOffset, a.byteLength).toString('base64'), num = a => `[${a.map(c => +c.toFixed(5)).join(', ')}]`;
const binds = rest.map(at => at.map(m => [...place(m).toArray(), ...turned(m).toArray()])).flat(2);
writeFileSync(new URL('../../src/render/handsData.ts', import.meta.url), `// Generated by tools/hands/pack.mjs. Do not edit.
// "PSX First Person Arms" by Drillimpact, CC0: https://drillimpact.itch.io/psx-first-person-arms-free
/** Bones of one arm: upper arm, forearm, hand, four palm bones, then three each for the thumb and fingers. The right arm comes first. */
export const BONES = ${BONES.length}, VERTICES = ${n};
/** Where each bone rests, seen from the eyes: x, y, z, then its turn. */
export const REST = ${num(binds)};
/** From the hand bone to a hand with its knuckles at -z and its back up, right then left. */
export const BASIS = ${num(basis.flatMap(q => q.toArray()))};
/** Each clip: where it starts in MOTION, its frames, and its length in seconds. */
export const CLIPS = ${JSON.stringify(index).replace(/"/g, '')};
export const MOTION = '${b64(new Int16Array(shorts))}';
export const POSITION = '${b64(pos)}', NORMAL = '${b64(nor)}', UV = '${b64(uv)}', BONE = '${b64(bone)}', WEIGHT = '${b64(weight)}', INDEX = '${b64(new Uint16Array(read(prim.indices)))}';
export const SKIN = 'data:image/webp;base64,${readFileSync(skin).toString('base64')}';
`);
console.log(n, 'vertices', shorts.length * 2, 'bytes of motion', index);
