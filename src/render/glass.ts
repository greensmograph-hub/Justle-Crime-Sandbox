import * as THREE from 'three';
import { HAZE } from './light';
import { uniforms } from './psx';

const UNIT = new THREE.Matrix4().makeScale(0, 0, 0);
/** Every pane in the city as one instanced, see-through quad: shop windows first, then the panes in shop doors. */
export class Glass {
  readonly mesh: THREE.InstancedMesh; private n = 0; private alpha: THREE.InstancedBufferAttribute; private C = new THREE.Color(); private shop = new Map<number, [number, number, number][]>();
  constructor(max: number) {
    // One metre square, standing up, with its lower left corner at the origin.
    const g = new THREE.PlaneGeometry(1, 1).translate(0.5, 0.5, 0); this.alpha = new THREE.InstancedBufferAttribute(new Float32Array(max), 1); g.setAttribute('aAlpha', this.alpha);
    this.mesh = new THREE.InstancedMesh(g, glassMaterial(), max); this.mesh.count = 0; this.mesh.frustumCulled = false; this.mesh.renderOrder = 1; this.mesh.setColorAt(0, new THREE.Color());
  }
  /** Reserves a pane. */
  add(color: number, alpha: number, at: THREE.Matrix4 = UNIT, lot = -1): number {
    const i = this.n; if (i >= this.alpha.count) return -1;
    this.mesh.count = ++this.n; this.tint(i, color, alpha); this.mesh.setMatrixAt(i, at);
    if (lot >= 0) { const list = this.shop.get(lot); if (list) list.push([i, color, alpha]); else this.shop.set(lot, [[i, color, alpha]]); }
    return i;
  }
  tint(i: number, color: number, alpha: number) { if (i < 0) return; this.mesh.setColorAt(i, this.C.setHex(color)); this.alpha.setX(i, alpha); this.mesh.instanceColor!.needsUpdate = true; this.alpha.needsUpdate = true; }
  /** Told when a shop's windows are papered over or cleared. */
  onPaper: (lot: number, on: boolean) => void = () => {};
  /** Papers over the windows of a shop that went out of business, or clears them again. */
  paper(lot: number, on: boolean) { this.onPaper(lot, on); for (const [i, c, a] of this.shop.get(lot) ?? []) this.tint(i, on ? 0xb09a78 : c, on ? 1 : a); }
  move(i: number, at: THREE.Matrix4) { if (i < 0) return; this.mesh.setMatrixAt(i, at); this.mesh.instanceMatrix.needsUpdate = true; }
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
