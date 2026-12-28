import * as THREE from 'three';
import { CURB, ROAD_HALF, type City } from '../world/city';
import { STOP, junctionsOf, lightAt, type Junction, type Light } from '../world/signals';
import type { Colliders } from '../game/physics';
import type { MeshBuilder, Paint } from './mesh';
import { glowMaterial, uniforms } from './psx';

/** One head on its post: where it hangs, which way it looks, and whose turn it shows. */
export interface Head { j: Junction; group: number; x: number; z: number; nx: number; nz: number }
const HEIGHT = 3.9, LAMPS: Light[] = ['red', 'amber', 'green'], ON = [0xff3224, 0xffb21c, 0x2cf07a], OFF = [0x3a1210, 0x362808, 0x0c3018];

/** A post on the near right pavement for each way in, clear of every road that meets there. */
export function headsOf(city: City): Head[] {
  const out: Head[] = [];
  for (const j of junctionsOf(city).values()) for (const a of j.arms) {
    const clear = (x: number, z: number) => j.arms.every(o => { const dx = x - j.x, dz = z - j.z, along = -(dx * o.ux + dz * o.uz); return along < 0 || Math.abs(dx * o.uz - dz * o.ux) > ROAD_HALF + 0.2; });
    for (let back = STOP - 0.2; back < STOP + 8; back += 1) {
      const x = j.x - a.ux * back - a.uz * (ROAD_HALF + 0.45), z = j.z - a.uz * back + a.ux * (ROAD_HALF + 0.45);
      if (clear(x, z)) { out.push({ j, group: a.group, x, z, nx: -a.ux, nz: -a.uz }); break; }
    }
  }
  return out;
}

/** The posts, their heads and the stop lines, which never change. */
export function signalPosts(city: City, m: MeshBuilder, lines: MeshBuilder, walls: Colliders) {
  const metal: Paint = { tex: 'panel', scale: 2, color: 0x3c4044 }, casing: Paint = { tex: 'panel', scale: 2, color: 0xc89a18 };
  for (const h of headsOf(city)) {
    const { x, z, nx, nz } = h, sx = Math.abs(nx) * 0.1 + Math.abs(nz) * 0.19, sz = Math.abs(nz) * 0.1 + Math.abs(nx) * 0.19; // shallow the way it faces
    m.box(x - 0.07, CURB, z - 0.07, x + 0.07, HEIGHT - 0.55, z + 0.07, metal);
    m.box(x - sx, HEIGHT - 0.6, z - sz, x + sx, HEIGHT + 0.6, z + sz, casing);
    walls.add(x - 0.1, z - 0.1, x + 0.1, z + 0.1, 0, 5);
  }
  for (const j of junctionsOf(city).values()) for (const a of j.arms) {
    // Across the driver's own half of the road.
    const x = j.x - a.ux * STOP, z = j.z - a.uz * STOP, rx = -a.uz, rz = a.ux;
    const p: [number, number, number] = [x + rx * 0.2, 0.021, z + rz * 0.2], across: [number, number, number] = [rx * 4.6, 0, rz * 4.6], back: [number, number, number] = [-a.ux * 0.35, 0, -a.uz * 0.35];
    lines.quad(p, back, across, 1, 1, { tex: 'line', color: 0xd0d8e8 });
  }
}

/** The lamps themselves, which change. */
export class Signals {
  readonly group = new THREE.Group();
  private heads: Head[]; private lamps: THREE.InstancedMesh; private halos: THREE.InstancedMesh; private shown: Light[] = [];
  constructor(city: City) {
    this.heads = headsOf(city);
    const n = this.heads.length, box = new THREE.BoxGeometry(0.22, 0.24, 0.22);
    const paint = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3, uniforms,
      vertexShader: /* glsl */ `uniform vec2 uGrid; out vec3 vCol; out float vDist;
        void main() { vec4 mv = modelViewMatrix * instanceMatrix * vec4(position, 1.0); vCol = instanceColor; vDist = length(mv.xyz); vec4 p = projectionMatrix * mv; if (p.w > 0.0) p.xy = floor(p.xy / p.w * uGrid + 0.5) / uGrid * p.w; gl_Position = p; }`,
      fragmentShader: /* glsl */ `uniform float uFogFar; uniform vec3 uFog; in vec3 vCol; in float vDist; out vec4 frag;
        void main() { float f = clamp(vDist / uFogFar, 0.0, 1.0); frag = vec4(mix(vCol, uFog, f * f), 1.0); }`,
    });
    this.lamps = new THREE.InstancedMesh(box, paint, n * 3);
    const flat = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2); flat.setAttribute('aKind', new THREE.InstancedBufferAttribute(new Float32Array(n), 1));
    this.halos = new THREE.InstancedMesh(flat, glowMaterial(), n); this.halos.renderOrder = 3;
    const M = new THREE.Matrix4(), C = new THREE.Color();
    this.heads.forEach((h, i) => LAMPS.forEach((_, k) => { this.lamps.setMatrixAt(i * 3 + k, M.makeTranslation(h.x + h.nx * 0.06, HEIGHT + (1 - k) * 0.36, h.z + h.nz * 0.06)); this.lamps.setColorAt(i * 3 + k, C.setHex(OFF[k])); this.halos.setColorAt(i, C.setHex(0)); }));
    for (const m of [this.lamps, this.halos]) { m.frustumCulled = false; if (n) this.group.add(m); }
  }
  update(t: number) {
    const M = new THREE.Matrix4(), C = new THREE.Color(); let changed = false;
    this.heads.forEach((h, i) => {
      const { light } = lightAt(h.j, h.group, t); if (this.shown[i] === light) return;
      this.shown[i] = light; changed = true;
      LAMPS.forEach((l, k) => this.lamps.setColorAt(i * 3 + k, C.setHex(l === light ? ON[k] : OFF[k])));
      const k = LAMPS.indexOf(light); this.halos.setColorAt(i, C.setHex(ON[k]).multiplyScalar(0.7)); this.halos.setMatrixAt(i, M.makeTranslation(h.x + h.nx * 0.2, HEIGHT + (1 - k) * 0.36, h.z + h.nz * 0.2));
    });
    if (changed) for (const m of [this.lamps, this.halos]) { m.instanceColor!.needsUpdate = true; m.instanceMatrix.needsUpdate = true; }
  }
}
