import * as THREE from 'three';
import { HAZE } from './light';
import { uniforms } from './psx';

const UNIT = new THREE.Matrix4().makeScale(0, 0, 0);
/** Every pane in the city as one instanced, see-through quad: shop windows first, then the panes in shop doors. */
export class Glass {
  readonly mesh: THREE.InstancedMesh; private n = 0; private alpha: THREE.InstancedBufferAttribute; private C = new THREE.Color(); private shop = new Map<number, [number, number, number][]>();
  private mats: Float32Array; private cols: Float32Array; private alphas: Float32Array; private pos: Float32Array; private dirty = true;
  private cx = Infinity; private cz = Infinity; private fx = 0; private fz = 0; private lastFar = 0;
  constructor(max: number) {
    // One metre square, standing up, with its lower left corner at the origin.
    const g = new THREE.PlaneGeometry(1, 1).translate(0.5, 0.5, 0); this.alpha = new THREE.InstancedBufferAttribute(new Float32Array(max), 1); g.setAttribute('aAlpha', this.alpha);
    this.mats = new Float32Array(max * 16); this.cols = new Float32Array(max * 3); this.alphas = new Float32Array(max); this.pos = new Float32Array(max * 2);
    this.mesh = new THREE.InstancedMesh(g, glassMaterial(), max); this.mesh.count = 0; this.mesh.frustumCulled = false; this.mesh.renderOrder = 1; this.mesh.setColorAt(0, new THREE.Color());
  }
  /** Reserves a pane. */
  add(color: number, alpha: number, at: THREE.Matrix4 = UNIT, lot = -1): number {
    const i = this.n; if (i >= this.alphas.length) return -1;
    this.n++; this.tint(i, color, alpha); this.move(i, at);
    if (lot >= 0) { const list = this.shop.get(lot); if (list) list.push([i, color, alpha]); else this.shop.set(lot, [[i, color, alpha]]); }
    return i;
  }
  /** Takes out the panes of a building that is about to be drawn again. */
  drop(lot: number) { for (const [i] of this.shop.get(lot) ?? []) this.move(i, UNIT); this.shop.delete(lot); }
  tint(i: number, color: number, alpha: number) {
    if (i < 0) return; this.C.setHex(color);
    this.cols[i * 3] = this.C.r; this.cols[i * 3 + 1] = this.C.g; this.cols[i * 3 + 2] = this.C.b; this.alphas[i] = alpha; this.dirty = true;
  }
  /** Told when a shop's windows are papered over or cleared. */
  onPaper: (lot: number, on: boolean) => void = () => {};
  /** Papers over the windows of a shop that went out of business, or clears them again. */
  paper(lot: number, on: boolean) { this.onPaper(lot, on); for (const [i, c, a] of this.shop.get(lot) ?? []) this.tint(i, on ? 0xb09a78 : c, on ? 1 : a); }
  move(i: number, at: THREE.Matrix4) {
    if (i < 0) return; this.mats.set(at.elements, i * 16); this.pos[i * 2] = at.elements[12]; this.pos[i * 2 + 1] = at.elements[14]; this.dirty = true;
  }
  /** Compacts only panes within fog distance and ahead of the camera into the GPU buffers. */
  cull(ex: number, ez: number, fx: number, fz: number, far: number, behind: number) {
    if (!this.dirty && (ex - this.cx) ** 2 + (ez - this.cz) ** 2 < 36 && fx * this.fx + fz * this.fz > 0.985 && Math.abs(far - this.lastFar) < 5) return;
    this.cx = ex; this.cz = ez; this.fx = fx; this.fz = fz; this.lastFar = far; this.dirty = false;
    const dstM = this.mesh.instanceMatrix.array as Float32Array, dstC = this.mesh.instanceColor!.array as Float32Array, dstA = this.alpha.array as Float32Array, r2 = (far + 14) ** 2; let count = 0;
    for (let i = 0; i < this.n; i++) {
      const m = i * 16; if (this.mats[m] === 0 && this.mats[m + 5] === 0 && this.mats[m + 10] === 0) continue;
      const dx = this.pos[i * 2] - ex, dz = this.pos[i * 2 + 1] - ez;
      if (dx * dx + dz * dz >= r2 || dx * fx + dz * fz <= -behind) continue;
      dstM.set(this.mats.subarray(m, m + 16), count * 16);
      dstC[count * 3] = this.cols[i * 3]; dstC[count * 3 + 1] = this.cols[i * 3 + 1]; dstC[count * 3 + 2] = this.cols[i * 3 + 2]; dstA[count] = this.alphas[i]; count++;
    }
    this.mesh.count = count; this.mesh.visible = count > 0;
    if (count > 0) { this.mesh.instanceMatrix.needsUpdate = true; this.mesh.instanceColor!.needsUpdate = true; this.alpha.needsUpdate = true; }
  }
}

/** Tinted glass with a hard streak of sky in it. Clearer face on, more mirror from the side, and never quite see-through by day. */
function glassMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3, uniforms, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    vertexShader: /* glsl */ `
      in float aAlpha; uniform vec2 uGrid; out vec3 vCol; out float vA; out vec3 vPos; out vec3 vWorld; flat out vec3 vN;
      void main() {
        vec4 w = instanceMatrix * vec4(position, 1.0), mv = modelViewMatrix * w; vPos = mv.xyz; vWorld = w.xyz; vCol = instanceColor; vA = aAlpha;
        vN = normalize(mat3(modelViewMatrix) * cross(instanceMatrix[0].xyz, instanceMatrix[1].xyz));
        vec4 p = projectionMatrix * mv; if (p.w > 0.0) p.xy = floor(p.xy / p.w * uGrid + 0.5) / uGrid * p.w; gl_Position = p;
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uDay; uniform float uFogFar; ${HAZE}
      in vec3 vCol; in float vA; in vec3 vPos; in vec3 vWorld; flat in vec3 vN; out vec4 frag;
      void main() {
        float d = length(vPos), edge = 1.0 - abs(dot(vPos / d, vN)), f = clamp(d / uFogFar, 0.0, 1.0);
        float s = fract((vWorld.x + vWorld.z) * 0.35 + vWorld.y * 0.3), streak = step(0.62, s) * step(s, 0.74) + step(0.79, s) * step(s, 0.82);
        vec3 c = vCol * uDay + uFog * 0.35 * edge;
        float a = vA > 0.95 ? 1.0 : clamp(vA + edge * edge * 0.35 + streak * 0.1 * dot(uDay, vec3(0.33)), 0.0, 0.92);
        frag = vec4(mix(c, haze(normalize(vWorld - cameraPosition)), f * f), a);
      }`,
  });
}
