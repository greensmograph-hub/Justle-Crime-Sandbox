import * as THREE from 'three';
import * as data from './handsData';
import { LIGHT } from './light';
import { uniforms } from './psx';

const bytes = (s: string) => Uint8Array.from(atob(s), c => c.charCodeAt(0)).buffer;
const FINGERS = data.BONES - 3, STRIDE = 10 + FINGERS * 4, FULL = 1 / 32767, METRE = 1 / 16384;
/** Which bone each palm and finger bone hangs from: palms from the hand, the thumb and forefinger from the first palm bone, the rest from their own. */
const PARENT = [2, 2, 2, 2, 3, 7, 8, 3, 10, 11, 4, 13, 14, 5, 16, 17, 6, 19, 20];
export type Clip = keyof typeof data.CLIPS;
/** One arm in front of the eyes, side 0 being the right. `turn` holds the hand with its knuckles at -z, its back up and x to the right. */
export interface Arm { wrist: THREE.Vector3; elbow: THREE.Vector3; turn: THREE.Quaternion; fingers: THREE.Quaternion[] }
export const newArm = (): Arm => ({ wrist: new THREE.Vector3(), elbow: new THREE.Vector3(0, -1, 0), turn: new THREE.Quaternion(), fingers: Array.from({ length: FINGERS }, () => new THREE.Quaternion()) });

let motion: Int16Array | null = null; const other = new THREE.Quaternion(), A = new THREE.Vector3(), B = new THREE.Vector3(), Q = new THREE.Quaternion(), ONE = new THREE.Vector3(1, 1, 1);
export const clipLength = (c: Clip) => data.CLIPS[c][2];
/** Puts an arm where a clip has it, `t` seconds in. */
export function playClip(out: Arm, clip: Clip, side: number, t = 0, loop = false): Arm {
  motion ??= new Int16Array(bytes(data.MOTION));
  const [start, count, length] = data.CLIPS[clip], f = count < 2 ? 0 : (loop ? (t / length) % 1 : Math.min(1, Math.max(0, t / length))) * (count - 1), i = Math.floor(f), k = f - i, a = start + (i * 2 + side) * STRIDE, b = start + (Math.min(count - 1, i + 1) * 2 + side) * STRIDE, m = motion;
  const spot = (v: THREE.Vector3, o: number) => v.set(m[a + o], m[a + o + 1], m[a + o + 2]).lerp(A.set(m[b + o], m[b + o + 1], m[b + o + 2]), k).multiplyScalar(METRE), turn = (q: THREE.Quaternion, o: number) => q.set(m[a + o] * FULL, m[a + o + 1] * FULL, m[a + o + 2] * FULL, m[a + o + 3] * FULL).slerp(other.set(m[b + o] * FULL, m[b + o + 1] * FULL, m[b + o + 2] * FULL, m[b + o + 3] * FULL), k).normalize();
  spot(out.wrist, 0); spot(out.elbow, 3); turn(out.turn, 6); out.fingers.forEach((q, n) => turn(q, 10 + n * 4)); return out;
}
/** Bends only the fingers the way a clip has them. */
const spare = newArm();
export function curl(out: Arm, clip: Clip, side: number, t = 0, only?: (finger: number) => boolean) { playClip(spare, clip, side, t); spare.fingers.forEach((q, i) => { if (!only || only(i)) out.fingers[i].copy(q); }); return out; }
export function blendArm(out: Arm, to: Arm, k: number) { out.wrist.lerp(to.wrist, k); out.elbow.lerp(to.elbow, k); out.turn.slerp(to.turn, k); out.fingers.forEach((q, i) => q.slerp(to.fingers[i], k)); return out; }

const rest = Array.from({ length: data.BONES * 2 }, (_, i) => { const r = data.REST.slice(i * 7, i * 7 + 7); return new THREE.Matrix4().compose(new THREE.Vector3(r[0], r[1], r[2]), new THREE.Quaternion(r[3], r[4], r[5], r[6]), ONE); });
const at = (m: THREE.Matrix4) => new THREE.Vector3().setFromMatrixPosition(m), UPPER = at(rest[0]).distanceTo(at(rest[1])), LOWER = at(rest[1]).distanceTo(at(rest[2]));
/** Bends the elbow for a hand that was put somewhere by hand: down and out from the shoulder. */
export function bend(arm: Arm, side: number) {
  const s = side ? -1 : 1, shoulder = A.set(0.2 * s, -0.16, 0.04), d = B.copy(arm.wrist).sub(shoulder), far = Math.min(d.length(), UPPER + LOWER - 0.005); d.normalize();
  // Beyond reach the whole shoulder leans in.
  shoulder.copy(arm.wrist).addScaledVector(d, -far);
  const along = (UPPER * UPPER - LOWER * LOWER + far * far) / (2 * far), out = Math.sqrt(Math.max(0, UPPER * UPPER - along * along)), pole = arm.elbow.set(0.55 * s, -1, 0.1); pole.addScaledVector(d, -pole.dot(d)).normalize().multiplyScalar(out).addScaledVector(d, along).add(shoulder); return arm;
}

/** Where a handle of a mop or broom lies in the right hand, across the palm from the thumb to the little finger. */
export const HANDLE_AT = [0.012, -0.041, -0.084] as const;
/** The joints of the thumb and then its tip, round the far side of the handle from the fingers. */
const THUMB = [[-0.04, -0.056, -0.06], [-0.032, -0.072, -0.089], [-0.012, -0.063, -0.11]] as const;
/** Fingers closed round a handle: every joint is laid on a circle about it, a finger's half thickness out. */
const wrapped: (THREE.Quaternion[] | null)[] = [null, null], ROUND = 0.027, TIP = 0.024;
export function wrap(out: Arm, side: number): Arm {
  let held = wrapped[side];
  if (!held) {
    const first = side * data.BONES, mirror = side ? -1 : 1, fingers = playClip(newArm(), 'relax', side).fingers;
    const local = Array.from({ length: FINGERS }, (_, i) => at(rest[first + 3 + i].clone().premultiply(rest[first + PARENT[i]].clone().invert())));
    const world: THREE.Matrix4[] = []; world[2] = new THREE.Matrix4().makeRotationFromQuaternion(new THREE.Quaternion().fromArray(data.BASIS, side * 4).invert());
    fingers.forEach((q, i) => {
      const bone = 3 + i, parent = world[PARENT[i]], here = local[i].clone().applyMatrix4(parent);
      if (bone >= 7) {
        const joint = bone < 10 ? bone - 7 : (bone - 10) % 3, long = joint < 2 ? local[i + 1].length() : TIP, to = new THREE.Vector3();
        if (bone < 10) to.set(THUMB[joint][0] * mirror, THUMB[joint][1], THUMB[joint][2]);
        else {
          // In the plane across the handle (ahead, up): the next point on the circle one bone's length on, going over the top and down.
          const f = HANDLE_AT[2] - here.z, u = here.y - HANDLE_AT[1], d = Math.hypot(f, u), a = Math.max(-ROUND, Math.min(ROUND, (d * d + ROUND * ROUND - long * long) / (2 * d))), h = Math.sqrt(ROUND * ROUND - a * a);
          to.set(here.x, HANDLE_AT[1] + (a * u - h * f) / d, HANDLE_AT[2] - (a * f + h * u) / d);
        }
        const above = new THREE.Quaternion().setFromRotationMatrix(parent), now = above.clone().multiply(q), swing = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0).applyQuaternion(now), to.sub(here).normalize());
        q.copy(above.invert().multiply(swing.multiply(now)));
      }
      world[bone] = new THREE.Matrix4().compose(local[i], q, ONE).premultiply(parent);
    });
    held = wrapped[side] = fingers;
  }
  held.forEach((q, i) => out.fingers[i].copy(q)); return out;
}
/** Puts the elbow straight back from the hand along `to`, so that the wrist doesn't bend. */
export function inLine(arm: Arm, to: THREE.Vector3) { arm.elbow.copy(arm.wrist).addScaledVector(to, LOWER); return arm; }

/** Both arms as one skinned mesh. There are so few points that moving them here costs less than a second shader path would. */
export class ArmsMesh {
  readonly mesh: THREE.Mesh; readonly shown = [true, true];
  private pos: THREE.BufferAttribute; private nor: THREE.BufferAttribute; private p = new Int16Array(bytes(data.POSITION)); private n = new Int8Array(bytes(data.NORMAL)); private bone = new Uint8Array(bytes(data.BONE)); private weight = new Uint8Array(bytes(data.WEIGHT));
  private bones = rest.map(() => new THREE.Matrix4()); private undo = rest.map(m => m.clone().invert()); private local = rest.map((m, i) => { const k = i % data.BONES; return k < 3 ? m : m.clone().premultiply(rest[i - k + PARENT[k - 3]].clone().invert()); }).map(m => at(m));
  private basis = [0, 1].map(s => new THREE.Quaternion().fromArray(data.BASIS, s * 4).invert());
  /** How a straight forearm sits against the hand, and which way each long bone points. */
  private straight = [0, 1].map(s => new THREE.Quaternion().setFromRotationMatrix(this.undo[s * data.BONES + 2].clone().multiply(rest[s * data.BONES + 1]))); private raise = [0, 1].map(s => new THREE.Quaternion().setFromRotationMatrix(this.undo[s * data.BONES + 1].clone().multiply(rest[s * data.BONES])));
  constructor(skin: number) {
    const g = new THREE.BufferGeometry(); this.pos = new THREE.BufferAttribute(new Float32Array(data.VERTICES * 3), 3).setUsage(THREE.DynamicDrawUsage); this.nor = new THREE.BufferAttribute(new Float32Array(data.VERTICES * 3), 3).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('position', this.pos); g.setAttribute('normal', this.nor); g.setAttribute('uv', new THREE.BufferAttribute(new Uint16Array(bytes(data.UV)), 2, true)); g.setIndex(new THREE.BufferAttribute(new Uint16Array(bytes(data.INDEX)), 1));
    // How far down the forearm each point sits, for sleeves: 0 at the elbow, 1 at the wrist.
    const along = new Float32Array(data.VERTICES); for (let v = 0; v < data.VERTICES; v++) { const s = this.bone[v * 4] < data.BONES ? 0 : data.BONES, a = at(rest[s + 1]), d = at(rest[s + 2]).sub(a), l = d.lengthSq(); along[v] = A.set(this.p[v * 3], this.p[v * 3 + 1], this.p[v * 3 + 2]).multiplyScalar(METRE).sub(a).dot(d) / l; }
    g.setAttribute('aAlong', new THREE.BufferAttribute(along, 1));
    const map = new THREE.Texture(); map.flipY = false; map.magFilter = THREE.NearestFilter; map.minFilter = THREE.LinearMipmapLinearFilter; map.colorSpace = THREE.NoColorSpace;
    this.mesh = new THREE.Mesh(g, skinMaterial(map, skin)); this.mesh.frustumCulled = false;
    if (typeof Image !== 'undefined') { const i = new Image(); i.onload = () => { map.image = i; map.needsUpdate = true; }; i.src = data.SKIN; }
  }
  /** Whose arms these are, by skin colour. */
  tint(skin: number) { const s = new THREE.Color().setHex(skin, THREE.LinearSRGBColorSpace); ((this.mesh.material as THREE.ShaderMaterial).uniforms.uTint.value as THREE.Vector3).set(s.r / 0.635, s.g / 0.451, s.b / 0.357); }
  /** Dresses the arms in a long sleeve of this colour, or leaves them bare. */
  sleeve(color: number | null) { const u = (this.mesh.material as THREE.ShaderMaterial).uniforms.uSleeve.value as THREE.Vector4, c = new THREE.Color().setHex(color ?? 0, THREE.LinearSRGBColorSpace); u.set(c.r, c.g, c.b, color === null ? -99 : 0.93); }
  pose(arms: Arm[]) {
    arms.forEach((a, s) => {
      const b = s * data.BONES, set = (i: number, p: THREE.Vector3, q: THREE.Quaternion) => { this.bones[b + i].compose(p, q, ONE); };
      const hand = new THREE.Quaternion().multiplyQuaternions(a.turn, this.basis[s]); set(2, a.wrist, hand);
      // The forearm turns with the hand and the upper arm with the forearm, each swung just enough to point the right way. Bones run along their own y.
      const swing = (q: THREE.Quaternion, dir: THREE.Vector3) => q.premultiply(Q.setFromUnitVectors(A.set(0, 1, 0).applyQuaternion(q), dir));
      const dir = new THREE.Vector3().subVectors(a.wrist, a.elbow).normalize(), low = swing(hand.clone().multiply(this.straight[s]), dir), elbow = a.wrist.clone().addScaledVector(dir, -LOWER); set(1, elbow, low);
      const up = B.set(s ? -0.2 : 0.2, -0.16, 0.06).sub(elbow).negate().normalize().clone(), high = swing(low.clone().multiply(this.raise[s]), up); set(0, elbow.addScaledVector(up, -UPPER), high);
      a.fingers.forEach((q, i) => { this.bones[b + 3 + i].compose(this.local[b + 3 + i], q, ONE).premultiply(this.bones[b + PARENT[i]]); });
    });
    this.bones.forEach((m, i) => m.multiply(this.undo[i]));
    const P = this.pos.array, N = this.nor.array, { p, n, bone, weight } = this;
    for (let v = 0; v < data.VERTICES; v++) {
      const i = v * 3, x = p[i] * METRE, y = p[i + 1] * METRE, z = p[i + 2] * METRE, nx = n[i] / 127, ny = n[i + 1] / 127, nz = n[i + 2] / 127; let a = 0, b = 0, c = 0, d = 0, e = 0, f = 0;
      if (this.shown[bone[v * 4] < data.BONES ? 0 : 1]) for (let k = v * 4; k < v * 4 + 4; k++) {
        const w = weight[k] / 255; if (!w) continue; const m = this.bones[bone[k]].elements;
        a += w * (m[0] * x + m[4] * y + m[8] * z + m[12]); b += w * (m[1] * x + m[5] * y + m[9] * z + m[13]); c += w * (m[2] * x + m[6] * y + m[10] * z + m[14]);
        d += w * (m[0] * nx + m[4] * ny + m[8] * nz); e += w * (m[1] * nx + m[5] * ny + m[9] * nz); f += w * (m[2] * nx + m[6] * ny + m[10] * nz);
      }
      P[i] = a; P[i + 1] = b; P[i + 2] = c; N[i] = d; N[i + 1] = e; N[i + 2] = f;
    }
    this.pos.needsUpdate = this.nor.needsUpdate = true;
  }
}

/** The painted skin under the same sun, sky and lamps as everybody else's, tinted to the player's own. */
function skinMaterial(map: THREE.Texture, skin: number) {
  const s = new THREE.Color().setHex(skin, THREE.LinearSRGBColorSpace);
  return new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3, uniforms: { ...uniforms, uSleeve: { value: new THREE.Vector4(0, 0, 0, -99) }, uSkin: { value: map }, uTint: { value: new THREE.Vector3(s.r / 0.635, s.g / 0.451, s.b / 0.357) } },
    vertexShader: /* glsl */ `uniform vec4 uSleeve; in float aAlong; out float vAlong; out vec2 vUv; out vec3 vN; out vec3 vView;
      void main() { vUv = uv; vN = mat3(modelMatrix) * normal; vAlong = aAlong; vec4 w = modelMatrix * vec4(position + normal * 0.009 * smoothstep(uSleeve.a + 0.12, uSleeve.a, aAlong), 1.0); vView = cameraPosition - w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: /* glsl */ `${LIGHT} uniform sampler2D uSkin; uniform vec3 uTint; uniform vec4 uSleeve; in float vAlong; in vec2 vUv; in vec3 vN; in vec3 vView; out vec4 frag;
      void main() {
        vec3 n = normalize(vN), sun = normalize(vec3(0.42, 0.78, 0.46)), fill = normalize(vec3(-0.5, 0.35, -0.7)), view = normalize(vView);
        float k = dot(n, sun), wrap = max(0.0, k * 0.72 + 0.28); vec3 lit = vec3(0.40 + 0.20 * (0.5 + 0.5 * n.y) + 0.62 * wrap + 0.14 * max(0.0, dot(n, fill)));
        lit += vec3(0.055, 0.008, 0.0) * smoothstep(-0.5, 0.15, k) * smoothstep(0.75, 0.1, k); float gloss = 0.07 * pow(max(0.0, dot(n, normalize(sun + view))), 24.0);
        vec3 base = texture(uSkin, vUv).rgb * uTint;
        if (vAlong < uSleeve.a) { base = uSleeve.rgb * (vAlong > uSleeve.a - 0.13 ? 0.72 : 0.94 + 0.06 * sin(vAlong * 46.0)); gloss *= 0.3; }
        frag = vec4((base * lit + gloss) * max(lightAt(cameraPosition, vec3(0.0, 1.0, 0.0), 0.0), vec3(0.3, 0.28, 0.25)), 1.0);
      }`,
  });
}
