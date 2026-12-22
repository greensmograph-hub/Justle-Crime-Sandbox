import * as THREE from 'three';
import { KINDS, SPECS, type CarKind } from '../game/carPhysics';
import type { Car, Traffic } from '../game/traffic';
import { LAMPS, TYRE, carBody, farCar, wheel, wheelSpots } from './carModels';
import { uniforms } from './psx';

export const CAR_COLORS = [0x9c2f26, 0x2a4c74, 0xd6d2c4, 0x2e2e32, 0x4c7354, 0xc09440, 0x90949a, 0x66365a, 0x3c7f88, 0xe4e4e0];
/** Closer than this a car has its full shape and turning wheels. */
const NEAR = 48, MAX = 130, CLOSE = 48, SPRITES = 900;

/** Every car on screen: one draw call for each shape nearby, one for all wheels, one for far cars, and one for their lamps, shadows, smoke and tyre marks. */
export class CarView {
  readonly group = new THREE.Group();
  private bodies = {} as Record<CarKind, THREE.InstancedMesh>; private wheels: THREE.InstancedMesh; private far: THREE.InstancedMesh; private sprites = new Sprites();
  constructor(mat: THREE.Material) {
    const add = (g: THREE.BufferGeometry, n: number) => { const m = new THREE.InstancedMesh(g, mat, n); m.setColorAt(0, new THREE.Color()); m.count = 0; m.frustumCulled = false; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.group.add(m); return m; };
    for (const k of KINDS) this.bodies[k] = add(carBody(k).build(), CLOSE);
    this.wheels = add(wheel().build(), CLOSE * 4); this.far = add(farCar().build(), MAX); this.group.add(this.sprites.mesh);
  }
  private M = new THREE.Matrix4(); private B = new THREE.Matrix4(); private G = new THREE.Matrix4(); private T = new THREE.Matrix4(); private E = new THREE.Euler(0, 0, 0, 'YXZ'); private C = new THREE.Color(); private V = new THREE.Vector3(); private near: { c: Car; d: number }[] = [];
  update(t: Traffic, camera: THREE.Camera, far: number, night: number) {
    const eye = camera.position, look = camera.getWorldDirection(this.V), { M, B, G, T, E, C, sprites } = this, n = {} as Record<CarKind, number>; for (const k of KINDS) n[k] = 0;
    let wheels = 0, distant = 0; this.near.length = 0; sprites.begin();
    const place = (m: THREE.InstancedMesh, i: number, color: number) => { m.setMatrixAt(i, M); m.setColorAt(i, C.setHex(color)); };
    for (const c of t.cars) {
      const dx = c.x - eye.x, dz = c.z - eye.z, d = Math.hypot(dx, dz); if (d > far || dx * look.x + dz * look.z < -7) continue; // behind the camera
      if (d < NEAR) this.near.push({ c, d }); else if (distant < MAX) { const s = SPECS[c.kind]; M.makeRotationY(c.yaw).setPosition(c.x, c.y, c.z).multiply(T.makeScale(s.wide, s.tall, s.len)); place(this.far, distant++, c.color); this.lamps(c, M.makeRotationY(c.yaw).setPosition(c.x, c.y, c.z), night, t.clock, false); }
    }
    if (this.near.length > CLOSE) { this.near.sort((a, b) => a.d - b.d); this.near.length = CLOSE; }
    for (const { c } of this.near) {
      const s = SPECS[c.kind]; G.makeRotationY(c.yaw).setPosition(c.x, c.y, c.z);
      // The body leans about a point near the road while the wheels stay down.
      B.makeRotationFromEuler(E.set(c.pitch, c.yaw, c.roll)).setPosition(c.x, c.y, c.z); M.copy(B); place(this.bodies[c.kind], n[c.kind]++, c.color);
      for (const w of wheelSpots(s)) {
        // Left wheels are the same mesh turned round, so they roll the other way.
        const left = w.x < 0, a = w.front ? c.turnF : c.turnR; M.copy(G).multiply(T.makeTranslation(w.x, s.wheel, w.z));
        M.multiply(T.makeRotationY((w.front ? -c.steer : 0) + (left ? Math.PI : 0))).multiply(T.makeRotationX((left ? a : -a) % (Math.PI * 2))).multiply(T.makeScale(TYRE, s.wheel, s.wheel)); place(this.wheels, wheels++, 0xffffff);
      }
      sprites.add(M.copy(G).multiply(T.makeTranslation(0, 0.035, 0)).multiply(T.makeRotationX(-Math.PI / 2)).multiply(T.makeScale(s.wide * 1.32, s.len * 1.14, 1)), 0x000000, 0.62, 2);
      this.lamps(c, B, night, t.clock, true);
    }
    for (const q of t.marks) { if (!q || (q.x - eye.x) ** 2 + (q.z - eye.z) ** 2 > 4900) continue; const a = 0.5 * Math.min(1, (40 - (t.clock - q.t)) / 15); if (a > 0) sprites.add(M.makeRotationY(q.yaw).setPosition(q.x, q.y, q.z).multiply(T.makeRotationX(-Math.PI / 2)).multiply(T.makeScale(0.19, q.len, 1)), 0x080808, a, 0); }
    for (const q of t.puffs) { const k = q.age / q.life, r = 0.35 + k * 1.5; sprites.add(M.copy(T.extractRotation(camera.matrixWorld)).setPosition(q.x, q.y + r * 0.3, q.z).multiply(T.makeScale(r, r, 1)), q.dark ? 0x4a4a4c : 0xdedede, 0.42 * (1 - k) * Math.min(1, k * 8), 1, true); }
    sprites.end();
    for (const [m, count] of [...KINDS.map(k => [this.bodies[k], n[k]] as const), [this.wheels, wheels], [this.far, distant]] as const) { m.count = count; m.visible = count > 0; if (count) { m.instanceMatrix.needsUpdate = true; m.instanceColor!.needsUpdate = true; } }
  }
  /** Lit glass on the nose and tail, and the pool of light ahead at night. */
  private lamps(c: Car, B: THREE.Matrix4, night: number, clock: number, near: boolean) {
    const flash = c.alarm > 0 && clock % 0.8 < 0.4, on = (c.mode !== 'parked' && (c.mode === 'traffic' || c.stolen) && night > 0.15) || flash, stop = c.braking && c.mode !== 'parked';
    if (!on && !stop && !c.reversing) return;
    const { M, T, sprites } = this, l = LAMPS[c.kind];
    const put = ([x, y, z, w, h]: number[], end: number, color: number, grow = 1, out = 0.03) => { for (const k of [-1, 1]) { M.copy(B).multiply(T.makeTranslation(k * x, y, z + end * out)); if (end < 0) M.multiply(T.makeRotationY(Math.PI)); sprites.add(M.multiply(T.makeScale(w * grow, h * grow, 1)), color, grow > 1 ? 0.45 : 1, grow > 1 ? 1 : 0); } };
    if (on) { put(l.head, -1, 0xfff3cf); if (near) put(l.head, -1, 0xffe9b0, 3.2, 0.06); }
    if (on || stop) { put(l.tail, 1, stop ? 0xff2a1c : 0xb01810); if (near && stop) put(l.tail, 1, 0xff2010, 3, 0.06); }
    if (c.reversing) { const t = l.tail; put([t[0] - t[3] * 0.32, t[1], t[2], 0.08, t[4]], 1, 0xffffff, 1, 0.04); }
    if (on && near && !flash) sprites.add(M.makeRotationY(c.yaw).setPosition(c.x, 0.05, c.z).multiply(T.makeTranslation(0, 0, -SPECS[c.kind].len / 2 - 6.6)).multiply(T.makeRotationX(-Math.PI / 2)).multiply(T.makeScale(7, 15, 1)), 0xffdf9c, 0.4 * night, 1);
  }
}

/** Flat, see-through squares drawn in one call. Shape 0 is square, 1 a soft round spot, 2 a soft-edged block. */
class Sprites {
  readonly mesh: THREE.InstancedMesh; private look = new THREE.InstancedBufferAttribute(new Float32Array(SPRITES * 3), 3); private n = 0; private C = new THREE.Color();
  constructor() {
    const g = new THREE.PlaneGeometry(1, 1); g.setAttribute('aLook', this.look); this.look.setUsage(THREE.DynamicDrawUsage);
    this.mesh = new THREE.InstancedMesh(g, new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3, uniforms, transparent: true, depthWrite: false, side: THREE.DoubleSide,
      vertexShader: /* glsl */ `in vec3 aLook; out vec2 vUv; out vec3 vCol; out vec3 vLook; out float vDist;
        void main() { vec4 mv = modelViewMatrix * instanceMatrix * vec4(position, 1.0); vUv = uv * 2.0 - 1.0; vCol = instanceColor; vLook = aLook; vDist = length(mv.xyz); gl_Position = projectionMatrix * mv; }`,
      fragmentShader: /* glsl */ `uniform vec3 uAmbient; uniform float uFogFar; in vec2 vUv; in vec3 vCol; in vec3 vLook; in float vDist; out vec4 frag;
        void main() {
          float a = vLook.x;
          if (vLook.y > 1.5) { vec2 e = smoothstep(1.0, 0.62, abs(vUv)); a *= e.x * e.y; } else if (vLook.y > 0.5) { float d = max(0.0, 1.0 - dot(vUv, vUv)); a *= d * d; }
          float f = clamp(vDist / uFogFar, 0.0, 1.0); frag = vec4(vLook.z > 0.5 ? vCol * uAmbient : vCol, a * (1.0 - f * f));
        }`,
    }), SPRITES);
    this.mesh.setColorAt(0, new THREE.Color()); this.mesh.frustumCulled = false; this.mesh.renderOrder = 5; this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  }
  begin() { this.n = 0; }
  add(m: THREE.Matrix4, color: number, alpha: number, shape: 0 | 1 | 2, lit = false) { if (this.n >= SPRITES) return; this.mesh.setMatrixAt(this.n, m); this.mesh.setColorAt(this.n, this.C.setHex(color)); this.look.setXYZ(this.n++, alpha, shape, lit ? 1 : 0); }
  end() { this.mesh.count = this.n; this.mesh.visible = this.n > 0; this.mesh.instanceMatrix.needsUpdate = true; this.mesh.instanceColor!.needsUpdate = true; this.look.needsUpdate = true; }
}
