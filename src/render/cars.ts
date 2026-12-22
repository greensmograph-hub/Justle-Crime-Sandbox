import * as THREE from 'three';
import { SPECS, type CarKind } from '../game/carPhysics';
import type { Car, Traffic } from '../game/traffic';
import { META, type Part } from './carData';
import { SKIN, UNIT, wheelSpots, type CarModels } from './carModels';
import { LIGHT } from './light';
import { uniforms } from './psx';

/** Closer than this a car has turning wheels and working doors. */
const NEAR = 55, PIECES = 900, SPRITES = 900;
type Ids = { whole: number; open: number; inside: number; far: number; wheel: number; parts: number[] };

/** Every car on screen. One call draws all bodies, wheels, doors, seats and cargo of every kind, and one their lamps, shadows, smoke and tyre marks. */
export class CarView {
  readonly group = new THREE.Group();
  private batch: THREE.BatchedMesh; private ids = {} as Record<CarKind, Ids>; private crate: number; private used = 0; private shown = 0; private sprites = new Sprites(); private shape: number[] = [];
  constructor(models: CarModels) {
    const all = new Set<THREE.BufferGeometry>([models.crate]); for (const k of Object.values(models.kinds)) for (const g of [k.whole, k.open, k.inside, k.far, k.wheel, ...k.parts]) if (g) all.add(g);
    let corners = 0, indices = 0; for (const g of all) { corners += g.attributes.position.count; indices += g.index!.count; }
    this.batch = new THREE.BatchedMesh(PIECES, corners, indices, carMaterial(models));
    this.batch.frustumCulled = this.batch.perObjectFrustumCulled = this.batch.sortObjects = false;
    const at = new Map([...all].map(g => [g, this.batch.addGeometry(g)])), id = (g: THREE.BufferGeometry | null) => (g ? at.get(g)! : -1);
    for (const [k, s] of Object.entries(models.kinds)) this.ids[k as CarKind] = { whole: id(s.whole), open: id(s.open), inside: id(s.inside), far: id(s.far), wheel: id(s.wheel), parts: s.parts.map(id) };
    this.crate = id(models.crate);
    for (let i = 0; i < PIECES; i++) { this.batch.addInstance(this.crate); this.batch.setVisibleAt(i, false); this.shape.push(this.crate); }
    this.group.add(this.batch, this.sprites.mesh);
  }
  private M = new THREE.Matrix4(); private B = new THREE.Matrix4(); private G = new THREE.Matrix4(); private T = new THREE.Matrix4(); private S = new THREE.Matrix4().makeScale(UNIT, UNIT, UNIT); private E = new THREE.Euler(0, 0, 0, 'YXZ'); private C = new THREE.Color(); private V = new THREE.Vector3(); private Q = new THREE.Matrix4();
  /** Adds one piece at matrix `m`, wearing a skin. */
  private put(shape: number, m: THREE.Matrix4, skin: number) {
    if (this.used >= PIECES || shape < 0) return;
    const i = this.used++; if (this.shape[i] !== shape) this.batch.setGeometryIdAt(i, this.shape[i] = shape);
    this.batch.setMatrixAt(i, this.Q.multiplyMatrices(m, this.S)); this.batch.setColorAt(i, this.C.setRGB(skin, 0, 0));
  }
  /** `cargo` is how many crates are in the car the player last drove. `alert` sets police lights flashing. */
  update(t: Traffic, camera: THREE.Camera, far: number, night: number, loaded: Car | null = null, cargo = 0, alert = false) {
    const eye = camera.position, look = camera.getWorldDirection(this.V), { M, B, G, T, E, sprites } = this; this.used = 0; sprites.begin();
    for (const c of t.cars) {
      const dx = c.x - eye.x, dz = c.z - eye.z, d = Math.hypot(dx, dz); if (d > far || dx * look.x + dz * look.z < -7) continue; // behind the camera
      const s = SPECS[c.kind], k = META.kinds[c.kind], id = this.ids[c.kind], skin = k.skins[c.color % k.skins.length];
      G.makeRotationY(c.yaw).setPosition(c.x, c.y, c.z);
      if (d > NEAR && c.mode !== 'player') { this.put(id.far, G, skin); this.lamps(c, G, night, t.clock, false, alert); continue; }
      // The body leans about a point near the road while the wheels stay down.
      B.makeRotationFromEuler(E.set(c.pitch, c.yaw, c.roll)).setPosition(c.x, c.y, c.z);
      if (c.hinges) { this.put(id.open, B, skin); this.put(id.inside, B, 0); k.parts.forEach((p, i) => this.put(id.parts[i], hinge(M.copy(B), T, p, c.hinges![i].at), skin)); } else this.put(id.whole, B, skin);
      const boxes = c === loaded ? cargo : c.boxes; if (boxes && k.cargo && (c.hinges || k.bed)) this.crates(k.cargo, s.wide, boxes);
      for (const w of wheelSpots(c.kind)) {
        // Right wheels are the same mesh turned round, so they roll the other way.
        const right = w.x > 0, a = w.front ? c.turnF : c.turnR; M.copy(G).multiply(T.makeTranslation(w.x, s.wheel, w.z));
        this.put(id.wheel, M.multiply(T.makeRotationY((w.front ? -c.steer : 0) + (right ? Math.PI : 0))).multiply(T.makeRotationX((right ? a : -a) % (Math.PI * 2))).multiply(T.makeScale(s.wheel, s.wheel, s.wheel)), skin);
      }
      sprites.add(M.copy(G).multiply(T.makeTranslation(0, 0.035, 0)).multiply(T.makeRotationX(-Math.PI / 2)).multiply(T.makeScale(s.wide * 1.32, s.len * 1.14, 1)), 0x000000, 0.62, 2);
      this.lamps(c, B, night, t.clock, true, alert);
    }
    for (const q of t.marks) { if (!q || (q.x - eye.x) ** 2 + (q.z - eye.z) ** 2 > 4900) continue; const a = 0.5 * Math.min(1, (40 - (t.clock - q.t)) / 15); if (a > 0) sprites.add(M.makeRotationY(q.yaw).setPosition(q.x, q.y, q.z).multiply(T.makeRotationX(-Math.PI / 2)).multiply(T.makeScale(0.19, q.len, 1)), 0x080808, a, 0); }
    for (const q of t.puffs) { const k = q.age / q.life, r = (0.35 + k * 1.5) * (q.size ?? 1); sprites.add(M.copy(T.extractRotation(camera.matrixWorld)).setPosition(q.x, q.y + r * 0.3, q.z).multiply(T.makeScale(r, r, 1)), q.dark ? 0x4a4a4c : 0xdedede, 0.42 * (1 - k) * Math.min(1, k * 8), 1, true); }
    sprites.end();
    for (let i = Math.min(this.used, this.shown); i < Math.max(this.used, this.shown); i++) this.batch.setVisibleAt(i, i < this.used);
    this.shown = this.used; this.batch.visible = this.used > 0;
  }
  /** Boxes stacked two wide from the back of the trunk forwards. */
  private crates([y, z0, z1]: [number, number, number], wide: number, n: number) {
    const size = Math.min(0.62, (wide - 0.55) / 2 / 0.44, (z1 - z0) / 2 / 0.44), step = 0.44 * size + 0.02;
    for (let i = 0; i < Math.min(8, n); i++) this.put(this.crate, this.M.copy(this.B).multiply(this.T.makeTranslation((i % 2 ? 1 : -1) * step * 0.52, y + (i >> 2) * 0.365 * size, z1 - 0.12 - step * (0.5 + ((i >> 1) % 2)))).multiply(this.T.makeScale(size, size, size)), 0);
  }
  /** Lit glass on the nose and tail, and the pool of light ahead at night. */
  private lamps(c: Car, B: THREE.Matrix4, night: number, clock: number, near: boolean, alert: boolean) {
    const { M, T, sprites } = this, l = META.kinds[c.kind], flash = c.alarm > 0 && clock % 0.8 < 0.4, on = (c.mode !== 'parked' && (c.mode === 'traffic' || c.stolen) && night > 0.15) || flash, stop = c.braking && c.mode !== 'parked';
    if (l.bar && alert && c.mode !== 'parked') { // red on one side, blue on the other, turn about
      const red = clock % 0.5 < 0.25, [x, y, z] = l.bar, color = red ? 0xff2418 : 0x2850ff; sprites.add(M.copy(B).multiply(T.makeTranslation(red ? -x : x, y, z)).multiply(T.makeScale(0.5, 0.22, 1)), color, 1, 0); sprites.add(M.multiply(T.makeScale(4, 7, 1)), color, 0.5, 1);
    }
    if (!on && !stop && !c.reversing) return;
    const put = ([x, y, z, w, h]: number[], end: number, color: number, grow = 1, out = 0.03) => { for (const k of [-1, 1]) { M.copy(B).multiply(T.makeTranslation(k * x, y, z + end * out)); if (end < 0) M.multiply(T.makeRotationY(Math.PI)); sprites.add(M.multiply(T.makeScale(w * grow, h * grow, 1)), color, grow > 1 ? 0.45 : 1, grow > 1 ? 1 : 0); } };
    const tail = !c.hinges; // a raised lid takes its lamps with it
    if (on) { put(l.head, -1, 0xfff3cf); if (near) put(l.head, -1, 0xffe9b0, 3.2, 0.06); }
    if ((on || stop) && tail) { put(l.tail, 1, stop ? 0xff2a1c : 0xb01810); if (near && stop) put(l.tail, 1, 0xff2010, 3, 0.06); }
    if (c.reversing && tail) { const t = l.tail; put([t[0] - t[3] * 0.32, t[1], t[2], 0.08, t[4]], 1, 0xffffff, 1, 0.04); }
    if (on && near && !flash) sprites.add(M.makeRotationY(c.yaw).setPosition(c.x, 0.05, c.z).multiply(T.makeTranslation(0, 0, -SPECS[c.kind].len / 2 - 6.6)).multiply(T.makeRotationX(-Math.PI / 2)).multiply(T.makeScale(7, 15, 1)), 0xffdf9c, 0.4 * night, 1);
  }
}
/** Turns `m` from the body's place into the place of one of its doors. */
function hinge(m: THREE.Matrix4, T: THREE.Matrix4, p: Part, at: number) {
  const [x, y, z] = p.at;
  if (p.kind === 'slide') { const out = Math.min(1, at * 5) * 0.07; return m.multiply(T.makeTranslation(x + p.side * out, y, z + Math.max(0, at - 0.1) * 1.11 * p.travel!)); }
  m.multiply(T.makeTranslation(x, y, z));
  if (p.kind === 'door') return m.multiply(T.makeRotationY(p.side * at * 1.15));
  if (p.kind === 'leaf') return m.multiply(T.makeRotationY(p.side * at * 1.75));
  return m.multiply(T.makeRotationX(p.kind === 'up' ? -at * 1.2 : at * 1.5));
}
/** The world's look, with its own small skins. The colour slot of each piece carries the number of its skin. */
function carMaterial(models: CarModels) {
  const tex = new THREE.DataArrayTexture(models.skins, SKIN, SKIN, models.layers); tex.magFilter = THREE.NearestFilter; tex.minFilter = THREE.LinearMipmapLinearFilter; tex.generateMipmaps = true; tex.needsUpdate = true;
  return new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3, side: THREE.DoubleSide, uniforms: { ...uniforms, uSkins: { value: tex } },
    vertexShader: /* glsl */ `
      #include <batching_pars_vertex>
      in float shade; uniform vec2 uGrid; out vec3 vWorld; out vec2 vUv; out float vLight; out float vDist; flat out float vSkin;
      void main() {
        float id = getIndirectIndex(gl_DrawID); vec4 w = modelMatrix * getBatchingMatrix(id) * vec4(position.xyz, 1.0), mv = viewMatrix * w; vWorld = w.xyz;
        vSkin = getBatchingColor(id).r; vUv = uv; vLight = shade; vDist = length(mv.xyz);
        vec4 p = projectionMatrix * mv; if (p.w > 0.0) p.xy = floor(p.xy / p.w * uGrid + 0.5) / uGrid * p.w; gl_Position = p;
      }`,
    fragmentShader: /* glsl */ `
      precision highp sampler2DArray;
      uniform sampler2DArray uSkins; uniform float uFogFar; ${LIGHT} in vec3 vWorld; in vec2 vUv; in float vLight; in float vDist; flat in float vSkin; out vec4 frag;
      void main() {
        vec3 c = texture(uSkins, vec3(vUv, vSkin)).rgb * vLight * lightAt(vWorld, facing(vWorld), 0.0); if (!gl_FrontFacing) c = c * 0.3; // the inside of a door or the shell
        float f = clamp(vDist / uFogFar, 0.0, 1.0); frag = vec4(mix(c, haze((vWorld - cameraPosition) / vDist), f * f), 1.0);
      }`,
  });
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
      fragmentShader: /* glsl */ `uniform vec3 uDay; uniform float uFogFar; in vec2 vUv; in vec3 vCol; in vec3 vLook; in float vDist; out vec4 frag;
        void main() {
          float a = vLook.x;
          if (vLook.y > 1.5) { vec2 e = smoothstep(1.0, 0.62, abs(vUv)); a *= e.x * e.y; } else if (vLook.y > 0.5) { float d = max(0.0, 1.0 - dot(vUv, vUv)); a *= d * d; }
          float f = clamp(vDist / uFogFar, 0.0, 1.0); frag = vec4(vLook.z > 0.5 ? vCol * uDay : vCol, a * (1.0 - f * f));
        }`,
    }), SPRITES);
    this.mesh.setColorAt(0, new THREE.Color()); this.mesh.frustumCulled = false; this.mesh.renderOrder = 5; this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  }
  begin() { this.n = 0; }
  add(m: THREE.Matrix4, color: number, alpha: number, shape: 0 | 1 | 2, lit = false) { if (this.n >= SPRITES) return; this.mesh.setMatrixAt(this.n, m); this.mesh.setColorAt(this.n, this.C.setHex(color)); this.look.setXYZ(this.n++, alpha, shape, lit ? 1 : 0); }
  end() { this.mesh.count = this.n; this.mesh.visible = this.n > 0; this.mesh.instanceMatrix.needsUpdate = true; this.mesh.instanceColor!.needsUpdate = true; this.look.needsUpdate = true; }
}
