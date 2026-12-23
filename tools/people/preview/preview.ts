import * as THREE from 'three';
import { BONES, HIGH, LODS, FACE, FIXED, VERTS, WIDE, bone, dress, type Look } from '../../../src/render/peopleBody';
import { solve, type Clip, type Pose } from '../../../src/render/peopleMotion';
import { paint } from '../../../src/render/peoplePaint';
import { ROW, peopleMaterial } from '../../../src/render/peopleShader';
import { uniforms } from '../../../src/render/psx';
import * as looks from '../../../src/render/peopleLooks';
import * as wardrobe from '../../../src/render/wardrobe';

/** A sheet of people for looking at, driven from a script: `sheet([{ look, clip, t }], options)`. Start it with `npx vite` and open /tools/people/preview/. */
export interface Model { look: Look; clip?: Clip; t?: number; yaw?: number; seed?: number; pose?: Partial<Pose>; hand?: number }
const pose = (m: Model): Pose => ({ a: { clip: m.clip ?? 'idle', t: m.t ?? 0 }, b: { clip: m.clip ?? 'idle', t: m.t ?? 0 }, mix: 0, phone: 0, aim: 0, aimPitch: 0, fist: 0, look: 0, lookUp: 0, gaze: 0, hurt: 0, seed: 0.5, sit: 0, seat: 0, busy: 0, yield: 0, tend: 0, carry: 0, time: 0, ...m.pose });
let gl: THREE.WebGLRenderer | null = null;
function sheet(models: Model[], o: { w?: number; h?: number; cols?: number; gap?: number; high?: number; aim?: number; lod?: number; tall?: number; pitch?: number; /** Each person in a frame of their own, for faces. */ tiles?: boolean; /** With tiles, a joint to look at, such as `handR`. */ joint?: string; /** With a joint, the side to look from, in radians. */ from?: number } = {}) {
  const n = models.length, w = o.w ?? 1600, h = o.h ?? 900, cols = o.cols ?? n, rows = Math.ceil(n / cols), gap = o.gap ?? 0.9, high = o.high ?? 2.1;
  gl ??= new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true }); gl.setSize(w, h); document.body.append(gl.domElement); gl.setClearColor(0x8c9298);
  const shape = new THREE.DataArrayTexture(new Float32Array(WIDE * HIGH * 4 * n), WIDE, HIGH, n), bones = new THREE.DataTexture(new Float32Array(ROW * n * 4), ROW, n, THREE.RGBAFormat, THREE.FloatType); shape.type = THREE.FloatType;
  const face = new THREE.DataTexture(FACE.map(), FACE.size, FACE.size); face.magFilter = THREE.LinearFilter; face.minFilter = THREE.LinearMipmapLinearFilter; face.generateMipmaps = true; face.needsUpdate = true;
  const dressed: number[] = [], joints: Float32Array[] = [], d = bones.image.data as Float32Array, step = WIDE * HIGH * 4;
  models.forEach((m, i) => {
    const r = dress(m.look, (shape.image.data as unknown as Float32Array).subarray(i * step, i * step + VERTS * 4)); joints.push(r.points); dressed.push(r.tall * r.points[13] / 1.527); const c = i % cols, row = Math.floor(i / cols);
    solve(pose(m), r.points, r.tall, (c - (cols - 1) / 2) * gap, -row * high, 0, (m.yaw ?? 0) + Math.PI, d, i * ROW * 4); paint(m.look, m.seed ?? 0.5, d, (i * ROW + BONES * 3) * 4, r.points); d[(i * ROW + BONES * 3 + 9) * 4 + 2] = m.hand ?? 0; d[(i * ROW + BONES * 3 + 1) * 4 + 3] = 0.9;
  });
  shape.needsUpdate = bones.needsUpdate = true;
  const geo = new THREE.InstancedBufferGeometry(), at = (a: Float32Array | Uint8Array, k: number, unit = false) => new THREE.BufferAttribute(a, k, unit);
  geo.setAttribute('aRef', at(FIXED.ref, 3)); geo.setAttribute('aInfo', at(FIXED.info, 3)); geo.setAttribute('aBone', at(FIXED.bones, 4)); geo.setAttribute('aWeight', at(FIXED.weights, 4, true)); geo.setAttribute('aSlot', new THREE.InstancedBufferAttribute(Float32Array.from({ length: n }, (_, i) => i), 1)); geo.setIndex(new THREE.BufferAttribute(LODS[o.lod ?? 0], 1)); geo.instanceCount = n;
  const mesh = new THREE.Mesh(geo, peopleMaterial(shape, bones, face)), scene = new THREE.Scene(); mesh.frustumCulled = false; scene.add(mesh); uniforms.uFogFar.value = 900;
  const view = high * rows, mid = (o.aim ?? 0.95) - (rows - 1) * high / 2, cam = new THREE.PerspectiveCamera(12, w / h, 0.1, 200), far = view / 2 / Math.tan((6 * Math.PI) / 180); cam.position.set(0, mid + (o.pitch ?? 0) * far, far); cam.lookAt(0, mid, 0); cam.updateMatrixWorld();
  if (o.tiles) {
    const W = w / cols, H = h / rows, t = new THREE.PerspectiveCamera(12, W / H, 0.1, 200), back = high / 2 / Math.tan((6 * Math.PI) / 180), one = geo.getAttribute('aSlot') as THREE.InstancedBufferAttribute; gl.setScissorTest(true); geo.instanceCount = 1;
    models.forEach((_, i) => { const c = i % cols, r = Math.floor(i / cols), x = (c - (cols - 1) / 2) * gap, y = -r * high + (o.aim ?? 0.95) * (dressed[i] ?? 1); if (o.joint) { const b = bone(o.joint), q = joints[i], at = i * ROW * 4 + b * 12, c = [0, 1, 2].map(r => d[at + r * 4] * q[b * 3] + d[at + r * 4 + 1] * q[b * 3 + 1] + d[at + r * 4 + 2] * q[b * 3 + 2] + d[at + r * 4 + 3]), f = o.from ?? 0; t.position.set(c[0] + Math.sin(f) * back, c[1] + (o.pitch ?? 0) * back, c[2] + Math.cos(f) * back); t.lookAt(c[0], c[1], c[2]); } else { t.position.set(x, y + (o.pitch ?? 0) * back, back); t.lookAt(x, y, 0); } t.updateMatrixWorld(); one.setX(0, i); one.needsUpdate = true; gl!.setViewport(c * W, h - (r + 1) * H, W, H); gl!.setScissor(c * W, h - (r + 1) * H, W, H); gl!.render(scene, t); });
  } else gl.render(scene, cam); const e = gl.getContext().getError(); return { e, programs: gl.info.programs?.length, tris: LODS.map(l => l.length / 3) };
}
Object.assign(window, { sheet, looks, wardrobe, THREE });
